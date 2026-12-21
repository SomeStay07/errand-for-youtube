import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { e2eBusy, gateRunnerFailures, withGateLock } from "../tests/e2e/gate-lock.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOO = resolve(process.env.SHOO_DIR || join(ROOT, "../shoo-for-youtube"));
const BRANCH = process.env.WEEKLY_BRANCH || "main";
const WORK = resolve(process.env.WEEKLY_WORK || join(tmpdir(), "errand-weekly"));
const OUT_DIR = resolve(process.env.WEEKLY_OUT || join(ROOT, "notes/health"));
const NOTIFY = process.env.NOTIFY || "always";
const WAIT_MS = Number(process.env.WEEKLY_WAIT_MS || 2 * 60 * 60 * 1000);
const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const BOT = /unusual traffic|confirm (that )?you.{0,3}re not a bot|google\.com\/sorry|consent\.youtube\.com/i;

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const DAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const LOG_DIR = join(WORK, `logs-${DAY}`);
mkdirSync(LOG_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitIdle() {
  const t0 = Date.now();
  while (e2eBusy()) {
    if (Date.now() - t0 > WAIT_MS) return false;
    await sleep(30000);
  }
  return true;
}

function worktree(repo, dir) {
  if (existsSync(dir)) {
    try {
      git(repo, "worktree", "remove", "--force", dir);
    } catch {}
    rmSync(dir, { recursive: true, force: true });
  }
  git(repo, "worktree", "prune");
  git(repo, "worktree", "add", "--detach", dir, BRANCH);
  if (existsSync(join(repo, "node_modules"))) symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  return { commit: git(dir, "rev-parse", "--short", "HEAD"), tree: git(dir, "rev-parse", "--short=12", "HEAD^{tree}"), subject: git(dir, "log", "-1", "--format=%s") };
}

function dropWorktree(repo, dir) {
  try {
    git(repo, "worktree", "remove", "--force", dir);
  } catch {
    rmSync(dir, { recursive: true, force: true });
    try {
      git(repo, "worktree", "prune");
    } catch {}
  }
}

function run(cmd, args, { cwd, env = {}, log }) {
  return new Promise((done) => {
    const file = createWriteStream(log);
    let out = "";
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [child.stdout, child.stderr]) {
      s.on("data", (d) => {
        out += d;
        file.write(d);
      });
    }
    child.on("close", (code) => {
      file.end();
      done({ code: code ?? 1, out });
    });
  });
}

function parseGate(out, gateLogs) {
  const rows = [];
  for (const line of out.split("\n")) {
    const m = /^(PASS|FAIL|SKIP) (\S+)(?: \(criterion [^)]*\))? — (.*)$/.exec(line);
    if (m) {
      rows.push({ name: m[2], status: m[1], note: m[3], lines: [] });
      continue;
    }
    if (line.startsWith("    ") && rows.length) rows.at(-1).lines.push(line.trim());
  }
  for (const row of rows) {
    if (row.status !== "FAIL") continue;
    const path = join(gateLogs, `${row.name}.log`);
    const text = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (BOT.test(text)) {
      row.status = "NOT TESTABLE";
      row.note = `YouTube served a bot or consent page (seen in the log); was: ${row.note}`;
    }
  }
  return rows;
}

async function preflight() {
  try {
    return await withGateLock(preflightChrome, { waitMs: WAIT_MS });
  } catch (e) {
    return { ok: false, why: String(e.message || e).slice(0, 300) };
  }
}

async function preflightChrome() {
  const { launch, consent, OUT } = await import("../tests/e2e/harness.mjs");
  const name = "weekly-preflight";
  let ctx;
  try {
    ctx = await launch({ name, extension: false, ext: WORK });
    const page = ctx.context.pages()[0] || (await ctx.context.newPage());
    await page.goto("https://www.youtube.com/results?search_query=swiftui+tutorial", { waitUntil: "domcontentloaded", timeout: 45000 });
    await consent(page);
    await page.waitForTimeout(4000);
    const url = page.url();
    const text = await page.evaluate(() => document.body?.innerText.slice(0, 4000) || "").catch(() => "");
    const videos = await page.locator('a[href^="/watch"]').count().catch(() => 0);
    if (BOT.test(url) || BOT.test(text)) return { ok: false, why: `bot or consent page at ${url.split("?")[0]}` };
    if (!videos) return { ok: false, why: `no watch links on the search page (${url.split("?")[0]})` };
    return { ok: true, why: `${videos} watch links on a search page` };
  } catch (e) {
    return { ok: false, why: `YouTube did not load: ${String(e.message || e).slice(0, 160)}` };
  } finally {
    await ctx?.context.close().catch(() => {});
    rmSync(join(OUT, "profile-" + name), { recursive: true, force: true, maxRetries: 3 });
  }
}

let errandBuilt = false;

const PROJECTS = [
  {
    id: "errand",
    title: "Errand for YouTube",
    repo: ROOT,
    async go(dir, distDir) {
      const build = await run(process.execPath, ["scripts/build.mjs", "chrome"], { cwd: dir, env: { DIST: distDir }, log: join(LOG_DIR, "errand-build.log") });
      if (build.code !== 0) return { error: `build failed (exit ${build.code}), see ${join(LOG_DIR, "errand-build.log")}` };
      errandBuilt = true;
      const gate = await run(process.execPath, ["scripts/run-e2e.mjs", "fast"], { cwd: dir, env: { EXT: join(distDir, "chrome") }, log: join(LOG_DIR, "errand-e2e.log") });
      return { gate, sources: /sources (\w+)/.exec(gate.out)?.[1] || null };
    },
  },
  {
    id: "shoo",
    title: "Shoo for YouTube",
    repo: SHOO,
    async go(dir, distDir, errandExt) {
      const build = await run(process.execPath, ["scripts/build.mjs"], { cwd: dir, log: join(LOG_DIR, "shoo-build.log") });
      if (build.code !== 0) return { error: `build failed (exit ${build.code}), see ${join(LOG_DIR, "shoo-build.log")}` };
      const fresh = errandBuilt && existsSync(join(errandExt, "manifest.json"));
      const env = fresh ? { ERRAND: errandExt } : {};
      const gate = await run(process.execPath, ["scripts/run-e2e.mjs", "fast"], { cwd: dir, env, log: join(LOG_DIR, "shoo-e2e.log") });
      return { gate, sources: null, note: fresh ? null : "with-errand checks ran without a fresh Errand build (Errand was not built in this run), so no ERRAND was passed" };
    },
  },
].filter((p) => !onlyArg || p.id === onlyArg);

const started = new Date();
const results = [];
const idle = await waitIdle();
const pre = idle ? await preflight() : { ok: false, why: `another e2e run was still going after ${Math.round(WAIT_MS / 60000)} min` };
const errandExt = join(WORK, "errand-dist", "chrome");

for (const p of PROJECTS) {
  const res = { ...p, rows: [], error: null, note: null, commit: null, tree: null, subject: null, sources: null, seconds: 0 };
  results.push(res);
  if (!existsSync(join(p.repo, ".git"))) {
    res.error = `no git repository at ${p.repo}`;
    continue;
  }
  if (!pre.ok) continue;
  const dir = join(WORK, `${p.id}-${BRANCH}`);
  const t0 = Date.now();
  try {
    Object.assign(res, worktree(p.repo, dir));
    const distDir = join(WORK, `${p.id}-dist`);
    rmSync(distDir, { recursive: true, force: true });
    const out = await p.go(dir, distDir, errandExt);
    res.note = out.note ?? null;
    if (out.error) res.error = out.error;
    else {
      res.sources = out.sources;
      res.rows = parseGate(out.gate.out, join(dir, ".e2e-out/gate"));
      const runner = gateRunnerFailures(out.gate.out);
      if (runner.length) res.error = `run-e2e: ${runner.join("; ").slice(0, 400)}`;
      else if (!res.rows.length) res.error = `the e2e gate printed no results (exit ${out.gate.code}), see ${join(LOG_DIR, `${p.id}-e2e.log`)}`;
      else if (out.gate.code !== 0 && !res.rows.some((r) => r.status === "FAIL")) res.error = `run-e2e exited with code ${out.gate.code} despite parsed rows, see ${join(LOG_DIR, `${p.id}-e2e.log`)}`;
    }
  } catch (e) {
    res.error = String(e.message || e).slice(0, 300);
  } finally {
    res.seconds = Math.round((Date.now() - t0) / 1000);
    if (existsSync(join(dir, ".e2e-out/gate"))) execFileSync("cp", ["-R", join(dir, ".e2e-out/gate"), join(LOG_DIR, `${p.id}-gate`)]);
    if (existsSync(dir)) dropWorktree(p.repo, dir);
  }
}

const all = results.flatMap((r) => r.rows);
const count = (s) => all.filter((r) => r.status === s).length;
const failed = count("FAIL") + results.filter((r) => r.error).length;
const notTestable = count("NOT TESTABLE") + (pre.ok ? 0 : results.length);
const passed = count("PASS");

const md = [];
md.push(`# Weekly live check ${DAY}`, "");
md.push(`Started ${started.toISOString()}, finished ${new Date().toISOString()}. Branch \`${BRANCH}\`, Chrome for Testing, signed out, fast set only. Script: \`scripts/weekly-live.mjs\`.`, "");
md.push(`**Total: ${passed} pass, ${failed} fail, ${notTestable} not testable.**`, "");
if (!pre.ok) md.push(`**NOT TESTABLE this week:** ${pre.why}. No suite ran. Not bypassed.`, "");
else md.push(`Preflight: ${pre.why}.`, "");
for (const r of results) {
  md.push(`## ${r.title}`, "");
  md.push(`- Commit: ${r.commit ? `\`${r.commit}\` ${r.subject}` : "n/a"}`);
  md.push(`- Sources hash: ${r.sources ? `\`${r.sources}\` (run-e2e)` : r.tree ? `tree \`${r.tree}\`` : "n/a"}`);
  md.push(`- Time: ${r.seconds} s`);
  if (r.error) md.push(`- **FAIL (runner): ${r.error}**`);
  if (r.note) md.push(`- Note: ${r.note}`);
  md.push("");
  if (r.rows.length) {
    md.push("| Script | Result | Note |", "|---|---|---|");
    for (const row of r.rows) md.push(`| ${row.name} | ${row.status} | ${row.note.replace(/\|/g, "\\|")} |`);
    md.push("");
    const bad = r.rows.filter((row) => row.status !== "PASS" && row.lines.length);
    if (bad.length) {
      md.push("Failed lines:", "");
      for (const row of bad) for (const l of row.lines) md.push(`- ${row.name}: \`${l.slice(0, 300).replace(/`/g, "'")}\``);
      md.push("");
    }
  }
}
md.push(`Logs: \`${LOG_DIR}\` (not kept after a reboot).`, "");
const report = join(OUT_DIR, `weekly-${DAY}.md`);
writeFileSync(report, md.join("\n"));
console.log(md.join("\n"));
console.log(`report: ${report}`);

const summary = `${passed} pass, ${failed} fail, ${notTestable} not testable`;
if (process.platform === "darwin" && (NOTIFY === "always" || (NOTIFY === "fail" && failed + notTestable > 0))) {
  try {
    execFileSync("osascript", ["-e", `display notification "${summary}" with title "Errand weekly check"`]);
  } catch {}
}
process.exitCode = failed ? 1 : (passed === 0 || !pre.ok) ? 2 : 0;
