import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { acquireGateLock, distStale, sourceHash, GATE_LOCK } from "../tests/e2e/harness.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOGS = process.env.E2E_LOGS || join(ROOT, ".e2e-out/gate");
const SCRIPTS = process.env.E2E_DIR || join(ROOT, "tests/e2e");
const LOCK = process.env.E2E_GATE_LOCK || GATE_LOCK;
const TIMEOUT_MS = Number(process.env.E2E_SCRIPT_TIMEOUT_MS || 15 * 60 * 1000);

const SUITES = {
  fast: [
    ["smoke", { nt: /autoplay|^end:|shorts: link opens/ }],
    ["v02-strict-exit"],
    ["qa-v02-health-recover"],
    ["qa-v02-health-settings"],
    ["v03-notes"],
    ["v02-update", { nt: /plain browser restart/ }],
    ["qa-v03-search-shelves", { nt: /precondition|shelf was present|shelf visible with/ }],
    ["v03-locale-shorts", { nt: /precondition/ }],
    ["v03-watch-layout", { env: { MODES: "baseline,grid,forced,side-rail" }, nt: /precondition/, timeoutMs: 45 * 60 * 1000 }],
    ["qa-v02-pages", { nt: /precondition/ }],
    ["v04-home-errand", { nt: /precondition/ }],
    ["v04-shown-page", { nt: /precondition/ }],
    ["v04-fixtures", { nt: /precondition|manual/ }],
    ["v04-host-health", { nt: /precondition/ }],
    ["v02-health", { nt: /precondition/ }],
    ["v05-replies", { nt: /no thread with replies|no \/post\/ link/ }],
    ["v05-shorts-bounce", { nt: /precondition/ }],
    ["v05-pill-fit", { nt: /precondition/ }],
  ],
  release: [
    ["v02-locales"],
    ["qa-v02-popup-locales"],
    ["qa-v02-welcome-locales"],
    ["polish-popup-fold"],
    ["qa-v02-popup", { nt: /precondition/ }],
    ["qa-v02-release", { nt: /precondition|playback|manual/i }],
    ["v02-pause"],
    ["v02-stats", { nt: /incognito/ }],
    ["v02-welcome", { nt: /^A1 / }],
    ["qa-v02-strict-title"],
    ["qa-v02-subs-leak"],
    ["v02-regress"],
    ["v03-mix-list", { nt: /precondition|^playback:|did not force autonav off|autonav Errand turned off/ }],
  ],
};

const names = process.argv.slice(2);
const unknown = names.filter((n) => !SUITES[n]);
if (!names.length || unknown.length) {
  console.error(`usage: node scripts/run-e2e.mjs <${Object.keys(SUITES).join("|")}>...${unknown.length ? ` (unknown: ${unknown.join(", ")})` : ""}`);
  process.exit(2);
}
const only = new Set((process.env.E2E_ONLY || "").split(",").filter(Boolean));
const skip = new Set((process.env.E2E_SKIP || "").split(",").filter(Boolean));
const plan = names.flatMap((n) => SUITES[n]).filter(([name]) => !only.size || only.has(name));

const EXT = process.env.EXT || undefined;
const stale = distStale(EXT);
const commit = (() => {
  try {
    const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT }).toString().trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: ROOT }).toString().trim();
    return `${head}${dirty ? "+dirty" : ""}`;
  } catch {
    return "unknown";
  }
})();
const SOURCES = sourceHash();
console.log(`e2e gate: ${names.join(" + ")} · ${plan.length} scripts · commit ${commit} · sources ${SOURCES}`);
if (stale.length) {
  console.log(`FAIL ${EXT || "dist/chrome"} is older than the sources (${stale.join(", ")}): run npm run build`);
  process.exit(1);
}

try {
  await acquireGateLock({ path: LOCK });
} catch (e) {
  console.log(`FAIL ${e.message}`);
  process.exit(1);
}
console.log(`e2e gate: holding ${LOCK} (pid ${process.pid})`);

mkdirSync(LOGS, { recursive: true });
let current = null;
let stopping = null;
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    if (stopping) {
      current?.kill("SIGKILL");
      return;
    }
    stopping = sig;
    console.log(`e2e gate: ${sig}, ${current ? "waiting for the running script to close (send it again to kill it)" : "stopping"}; no further scripts start`);
    current?.kill(sig);
  });
}

function run(name, env, timeoutMs = TIMEOUT_MS) {
  return new Promise((resolve) => {
    const started = Date.now();
    let out = "";
    const child = spawn(process.execPath, [join(SCRIPTS, `${name}.mjs`)], { cwd: ROOT, env: { ...process.env, ...env, E2E_GATE: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    current = child;
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const timer = setTimeout(() => {
      out += `\ngate: killed after ${timeoutMs} ms\n`;
      child.kill("SIGTERM");
    }, timeoutMs);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      current = null;
      resolve({ code: code ?? (signal ? 1 : 0), out, seconds: Math.round((Date.now() - started) / 1000) });
    });
  });
}

const rows = [];
for (const [name, opts = {}] of plan) {
  if (stopping) break;
  if (skip.has(name)) {
    rows.push({ name, status: "SKIP", note: "E2E_SKIP" });
    console.log(`SKIP ${name}`);
    continue;
  }
  const { code, out, seconds } = await run(name, opts.env || {}, opts.timeoutMs);
  writeFileSync(join(LOGS, `${name}.log`), out);
  if (stopping) {
    rows.push({ name, status: "STOP", note: `stopped by ${stopping} after ${seconds} s` });
    console.log(`STOP ${name} — stopped by ${stopping} after ${seconds} s`);
    break;
  }
  const lines = out.split("\n");
  const result = /RESULT pass=(\d+) fail=(\d+) nt=(\d+)/.exec(out);
  const failed = lines.filter((l) => l.startsWith("FAIL "));
  const nt = lines.filter((l) => l.startsWith("NOT TESTABLE ")).map((l) => l.slice(13));
  const badNT = nt.filter((l) => !(opts.nt && opts.nt.test(l)));
  const [pass, fail, ntCount] = result ? result.slice(1).map(Number) : [0, 0, 0];
  let status = "PASS";
  let note = `${pass} pass, ${ntCount} not testable, ${seconds} s`;
  if (!result) [status, note] = ["FAIL", `crashed before reporting (exit ${code}, ${seconds} s): ${lines.filter(Boolean).slice(-3).join(" | ").slice(0, 300)}`];
  else if (fail || code !== 0) [status, note] = ["FAIL", `${fail} fail, ${pass} pass, ${ntCount} not testable${code !== 0 && !fail ? `, exit ${code}` : ""}, ${seconds} s`];
  else if (badNT.length) [status, note] = ["FAIL", `${badNT.length} check(s) NOT TESTABLE where a real result is required, ${seconds} s`];
  rows.push({ name, status, note, failed, badNT });
  console.log(`${status} ${name} — ${note}`);
  for (const l of failed) console.log(`    ${l.slice(0, 240)}`);
  for (const l of badNT) console.log(`    NOT TESTABLE (required) ${l.slice(0, 220)}`);
}

const count = (s) => rows.filter((r) => r.status === s).length;
console.log(`\n${"script".padEnd(26)} result`);
for (const r of rows) console.log(`${r.name.padEnd(26)} ${r.status.padEnd(5)} ${r.note}`);
console.log(`\ne2e gate: ${count("PASS")} PASS, ${count("FAIL")} FAIL, ${count("SKIP")} SKIP · commit ${commit} · sources ${SOURCES} · logs in .e2e-out/gate/`);
const after = distStale(EXT);
if (after.length) console.log(`WARN sources changed while the gate ran (${after.join(", ")}); results are for the build checked at the start`);
if (stopping) {
  console.log(`e2e gate stopped by ${stopping}: ${rows.length} of ${plan.length} scripts started; not a result`);
  process.exit(130);
}
const executed = count("PASS") + count("FAIL");
if (executed === 0) {
  console.log("FAIL e2e gate: 0 scripts executed (check E2E_ONLY / E2E_SKIP filters)");
  process.exitCode = 2;
} else {
  process.exitCode = count("FAIL") ? 1 : 0;
}
