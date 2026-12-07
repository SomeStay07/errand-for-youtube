const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const { spawn, execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");

const root = path.join(__dirname, "..");
const harnessUrl = pathToFileURL(path.join(root, "tests/e2e/harness.mjs")).href;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "errand-e2e-lock-"));
const env = { ...process.env, CHROME: process.env.CHROME || "/nonexistent/chrome-for-testing", OUT: path.join(scratch, "out") };
Object.assign(process.env, { CHROME: env.CHROME, OUT: env.OUT });

let H;
test.before(async () => {
  H = await import(harnessUrl);
});
test.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

const lockPath = (name) => path.join(scratch, `${name}.lock`);

function holder(file, holdMs, extraEnv = {}) {
  const code = `import { acquireGateLock } from ${JSON.stringify(harnessUrl)};
await acquireGateLock({ path: ${JSON.stringify(file)}, waitMs: 0, log: () => {} });
console.log("held");
setTimeout(() => process.exit(0), ${holdMs});`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], { env: { ...env, ...extraEnv }, stdio: ["ignore", "pipe", "pipe"] });
  const exited = new Promise((r) => child.on("exit", r));
  const held = new Promise((resolve, reject) => {
    let out = "";
    child.stdout.on("data", (d) => {
      out += d;
      if (out.includes("held")) resolve();
    });
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", () => reject(new Error(`holder exited before taking the lock: ${out}`)));
  });
  return { child, held, exited };
}

test("both machine-wide locks live in the Playwright cache, one path for every worktree and repo", () => {
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  assert.equal(H.GATE_LOCK, path.join(cache, ".e2e-gate.lock"));
  assert.equal(H.LANG_LOCK, path.join(cache, ".lang.lock"));
});

const waitFor = async (pred, ms, what) => {
  const t0 = Date.now();
  while (!pred()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

test("a second gate cannot take the lock while the holder lives, names the holder, and gets it once the holder is killed", async (t) => {
  const file = lockPath("killed");
  const h = holder(file, 60000);
  t.after(() => h.child.kill("SIGKILL"));
  await h.held;
  const seen = H.readGateLock(file);
  assert.equal(seen.pid, h.child.pid);
  const logs = [];
  await assert.rejects(H.acquireGateLock({ path: file, waitMs: 300, pollMs: 50, log: (s) => logs.push(s) }), new RegExp(`pid ${h.child.pid}`));
  assert.ok(logs.some((l) => l.includes(`pid ${h.child.pid}`)), logs.join("\n"));
  h.child.kill("SIGKILL");
  await h.exited;
  assert.equal(H.readGateLock(file).pid, h.child.pid, "SIGKILL leaves a stale lock behind");
  const release = await H.acquireGateLock({ path: file, waitMs: 2000, pollMs: 50, log: () => {} });
  assert.equal(H.readGateLock(file).pid, process.pid);
  release();
  assert.equal(fs.existsSync(file), false);
});

test("a second gate waits, prints who holds the lock, and runs after the holder exits", async () => {
  const file = lockPath("waits");
  const h = holder(file, 700);
  await h.held;
  const logs = [];
  const t0 = Date.now();
  const release = await H.acquireGateLock({ path: file, waitMs: 15000, pollMs: 50, log: (s) => logs.push(s) });
  assert.ok(Date.now() - t0 >= 300, "acquired without waiting for the holder");
  assert.ok(logs.some((l) => l.includes(`pid ${h.child.pid}`)), logs.join("\n"));
  assert.equal(H.readGateLock(file).pid, process.pid);
  release();
});

test("a holder started under another locale still counts as alive (ps start time read in one locale)", async (t) => {
  const file = lockPath("locale");
  const h = holder(file, 60000, { LANG: "ru_RU.UTF-8", LC_ALL: "ru_RU.UTF-8" });
  t.after(() => h.child.kill("SIGKILL"));
  await h.held;
  const saved = process.env.LC_ALL;
  process.env.LC_ALL = "en_US.UTF-8";
  try {
    await assert.rejects(H.acquireGateLock({ path: file, waitMs: 0, log: () => {} }), new RegExp(`pid ${h.child.pid}`));
  } finally {
    if (saved === undefined) delete process.env.LC_ALL;
    else process.env.LC_ALL = saved;
    h.child.kill("SIGKILL");
    await h.exited;
  }
});

test("a lock whose pid now belongs to a different process (reused after a reboot) is stale", async () => {
  const file = lockPath("reused");
  fs.writeFileSync(file, JSON.stringify({ pid: 1, start: "Thu Jan  1 00:00:00 1970", cmd: "scripts/run-e2e.mjs fast" }));
  const release = await H.acquireGateLock({ path: file, waitMs: 0, log: () => {} });
  assert.equal(H.readGateLock(file).pid, process.pid);
  release();
});

test("gates racing for the same stale lock: exactly one wins every round", async (t) => {
  const ROUNDS = 30;
  const STEP = 150;
  const base = path.join(scratch, "race");
  for (let r = 0; r < ROUNDS; r++) fs.writeFileSync(`${base}-${r}.lock`, JSON.stringify({ pid: 1, start: "Thu Jan  1 00:00:00 1970", cmd: "scripts/run-e2e.mjs fast" }));
  const t0 = Date.now() + 2000;
  const code = `import { acquireGateLock } from ${JSON.stringify(harnessUrl)};
process.setMaxListeners(0);
const won = [];
for (let r = 0; r < ${ROUNDS}; r++) {
  const at = ${t0} + r * ${STEP};
  while (Date.now() < at - 20) await new Promise((res) => setTimeout(res, 5));
  while (Date.now() < at) {}
  try {
    await acquireGateLock({ path: ${JSON.stringify(base)} + "-" + r + ".lock", waitMs: 0, log: () => {} });
    won.push(1);
  } catch {
    won.push(0);
  }
}
console.log(JSON.stringify(won));
process.stdin.on("data", () => {});
process.stdin.on("end", () => process.exit(0));`;
  const children = Array.from({ length: 6 }, () => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], { env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    const exited = new Promise((r) => child.on("exit", r));
    const result = new Promise((resolve) => {
      const done = () => resolve(out);
      child.stdout.on("data", (d) => {
        out += d;
        if (out.split("\n").some((l) => l.startsWith("["))) done();
      });
      child.stderr.on("data", (d) => (out += d));
      child.on("exit", done);
    });
    return { child, exited, result };
  });
  t.after(() => children.forEach((c) => c.child.kill("SIGKILL")));
  const outs = await Promise.all(children.map((c) => c.result));
  for (const c of children) c.child.stdin.end();
  await Promise.all(children.map((c) => c.exited));
  const won = outs.map((o) => JSON.parse(o.trim().split("\n").find((l) => l.startsWith("[")) || "null"));
  assert.ok(won.every(Array.isArray), outs.join("\n"));
  const perRound = Array.from({ length: ROUNDS }, (_, r) => won.reduce((n, w) => n + w[r], 0));
  const bad = perRound.map((n, r) => [r, n]).filter(([, n]) => n !== 1);
  assert.deepEqual(bad, [], `rounds with a winner count other than 1: ${JSON.stringify(bad)}`);
});

test("run-e2e on SIGINT starts no further script and frees the lock only after the running script closed", async (t) => {
  const fake = path.join(scratch, "fake-e2e");
  const dist = path.join(scratch, "dist");
  const mark = path.join(scratch, "mark");
  const lock = lockPath("gate-signal");
  fs.mkdirSync(fake, { recursive: true });
  fs.writeFileSync(path.join(fake, "smoke.mjs"), `import { writeFileSync } from "node:fs";
writeFileSync(process.env.MARK + ".first", String(process.pid));
process.on("SIGINT", () => setTimeout(() => { writeFileSync(process.env.MARK + ".first-done", ""); process.exit(1); }, 4000));
setTimeout(() => {}, 60000);`);
  fs.writeFileSync(path.join(fake, "v02-strict-exit.mjs"), `import { writeFileSync } from "node:fs";
writeFileSync(process.env.MARK + ".second", String(process.pid));
setTimeout(() => {}, 5000);`);
  execFileSync(process.execPath, [path.join(root, "scripts/build.mjs"), "chrome"], { cwd: root, env: { ...process.env, DIST: dist }, stdio: "ignore" });
  const gate = spawn(process.execPath, [path.join(root, "scripts/run-e2e.mjs"), "fast"], {
    cwd: root,
    env: { ...env, EXT: path.join(dist, "chrome"), E2E_DIR: fake, E2E_GATE_LOCK: lock, E2E_LOGS: path.join(scratch, "logs"), E2E_ONLY: "smoke,v02-strict-exit", MARK: mark },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  gate.stdout.on("data", (d) => (out += d));
  gate.stderr.on("data", (d) => (out += d));
  const exited = new Promise((r) => gate.on("exit", (code) => r(code)));
  t.after(() => {
    gate.kill("SIGKILL");
    for (const f of [".first", ".second"]) {
      try {
        process.kill(Number(fs.readFileSync(mark + f, "utf8")), "SIGKILL");
      } catch {}
    }
  });
  await waitFor(() => fs.existsSync(mark + ".first"), 20000, `the first fake script to start: ${out}`);
  assert.equal(H.readGateLock(lock)?.pid, gate.pid);
  gate.kill("SIGINT");
  const code = await exited;
  assert.ok(fs.existsSync(mark + ".first-done"), `run-e2e exited while the running script was still closing:\n${out}`);
  assert.equal(fs.existsSync(mark + ".second"), false, `run-e2e started the next script after SIGINT:\n${out}`);
  assert.equal(code, 130, out);
  assert.equal(fs.existsSync(lock), false, "lock left behind");
});

test("withGateLock holds the lock for the callback and frees it after, even on a throw", async () => {
  const file = lockPath("with");
  let inside = null;
  const value = await H.withGateLock(async () => {
    inside = H.readGateLock(file)?.pid;
    return 7;
  }, { path: file, waitMs: 0, log: () => {} });
  assert.equal(value, 7);
  assert.equal(inside, process.pid);
  assert.equal(fs.existsSync(file), false);
  await assert.rejects(H.withGateLock(async () => {
    throw new Error("boom");
  }, { path: file, waitMs: 0, log: () => {} }), /boom/);
  assert.equal(fs.existsSync(file), false);
});

test("gateRunnerFailures surfaces run-e2e's own FAIL lines (gate lock, stale build), not script rows", () => {
  const out = [
    "e2e gate: fast · 18 scripts · commit abc · sources def",
    "e2e gate: waiting for the gate lock /x/.e2e-gate.lock, held by pid 42 (scripts/run-e2e.mjs fast)",
    "FAIL the e2e gate lock /x/.e2e-gate.lock is held by pid 42 (scripts/run-e2e.mjs fast); gave up after 14400 s. One e2e gate runs at a time: wait for it or stop it",
    "FAIL smoke — 1 fail, 3 pass, 0 not testable, 40 s",
  ].join("\n");
  assert.deepEqual(H.gateRunnerFailures(out), ["the e2e gate lock /x/.e2e-gate.lock is held by pid 42 (scripts/run-e2e.mjs fast); gave up after 14400 s. One e2e gate runs at a time: wait for it or stop it"]);
  assert.deepEqual(H.gateRunnerFailures("FAIL /tmp/w/chrome is older than the sources (lib.js): run npm run build"), ["/tmp/w/chrome is older than the sources (lib.js): run npm run build"]);
  assert.deepEqual(H.gateRunnerFailures("PASS smoke — 3 pass, 0 not testable, 40 s"), []);
});

test("weekly-live's static imports load without Chrome for Testing (so the launchd job can still write its report)", () => {
  const src = fs.readFileSync(path.join(root, "scripts/weekly-live.mjs"), "utf8");
  const local = [...src.matchAll(/^import\s[^;]*?from\s+"(\.{1,2}\/[^"]+)";/gm)].map((m) => pathToFileURL(path.join(root, "scripts", m[1])).href);
  assert.ok(local.length > 0, "no local static imports found");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "errand-nohome-"));
  const childEnv = { ...process.env, HOME: home };
  delete childEnv.CHROME;
  try {
    execFileSync(process.execPath, ["--input-type=module", "-e", local.map((u) => `await import(${JSON.stringify(u)});`).join("\n")], { env: childEnv, cwd: home, stdio: "pipe" });
  } catch (e) {
    assert.fail(`importing ${local.join(", ")} without Chrome threw: ${String(e.stderr).split("\n").find((l) => /Error/.test(l)) || e.message}`);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("e2eBusy counts only node processes running e2e scripts, not shells waiting on them", () => {
  const ps = (lines) => lines.join("\n");
  assert.equal(H.e2eBusy(ps(["/bin/zsh /bin/zsh -c until ! pgrep -f node tests/e2e/smoke.mjs; do sleep 30; done", "/opt/homebrew/bin/node node scripts/weekly-live.mjs"])), false);
  assert.equal(H.e2eBusy(ps(["/opt/homebrew/bin/node node scripts/run-e2e.mjs fast"])), true);
  assert.equal(H.e2eBusy(ps(["node /Users/x/errand/tests/e2e/v02-update.mjs"])), true);
});

test("prefCookie keeps the theme: f6=400 for dark (default), f6=80000 for light", async () => {
  const jar = [];
  const context = { addCookies: async (c) => jar.push(...c) };
  await H.prefCookie(context, "ru");
  await H.prefCookie(context, "de", "US", "light");
  assert.match(jar[0].value, /(^|&)hl=ru(&|$)/);
  assert.match(jar[0].value, /(^|&)f6=400(&|$)/);
  assert.match(jar[1].value, /(^|&)f6=80000(&|$)/);
  assert.equal(H.themeOfPref(jar[0].value), "dark");
  assert.equal(H.themeOfPref(jar[1].value), "light");
  assert.equal(H.themeOfPref("hl=en&gl=US"), null);
});

test("assertTheme throws when YouTube's html[dark] differs from the asked theme, skips pages without ytd-app", async () => {
  const page = (state) => ({ url: () => "https://www.youtube.com/", evaluate: async () => state });
  await assert.rejects(H.assertTheme(page({ app: true, dark: false }), "dark", { timeout: 200 }), /dark/);
  await assert.rejects(H.assertTheme(page({ app: true, dark: true }), "light", { timeout: 200 }), /light/);
  assert.equal(await H.assertTheme(page({ app: true, dark: true }), "dark", { timeout: 200 }), "dark");
  assert.equal(await H.assertTheme(page({ app: false, dark: false }), "dark", { timeout: 200 }), null);
});

test("the theme is checked once per context, but only after a real check (a page without ytd-app does not use it up)", async () => {
  const context = { cookies: async () => [{ name: "PREF", value: "f6=400&hl=en" }] };
  const page = (state) => ({ url: () => "https://www.youtube.com/results", evaluate: async () => state, context: () => context });
  await H.assertThemeOnce(page({ app: false, dark: false }), { timeout: 200 });
  await assert.rejects(H.assertThemeOnce(page({ app: true, dark: false }), { timeout: 200 }), /asked for dark/);
});

test("loadUnpacked is exported for install and update states", () => {
  assert.equal(typeof H.loadUnpacked, "function");
  assert.equal(H.loadUnpacked.length, 2);
});

function fakeCdp(onFrame) {
  const server = http.createServer((req, res) => {
    const { port } = server.address();
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/fake` }));
  });
  const sockets = new Set();
  server.on("upgrade", (req, socket) => {
    sockets.add(socket);
    const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.once("data", () => onFrame(socket));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, close: () => { for (const s of sockets) s.destroy(); server.close(); } })));
}

const settle = (p, ms) => Promise.race([p.then(() => "resolved", (e) => `rejected: ${e.message}`), new Promise((r) => setTimeout(() => r("hung"), ms))]);

test("loadUnpacked rejects when the browser socket closes before the reply", async (t) => {
  const cdp = await fakeCdp((socket) => socket.destroy());
  t.after(cdp.close);
  const result = await settle(H.loadUnpacked(cdp.port, "/tmp/ext"), 3000);
  assert.match(result, /^rejected: .*closed/, result);
});

test("loadUnpacked gives up after its timeout when the browser never replies", async (t) => {
  const cdp = await fakeCdp(() => {});
  t.after(cdp.close);
  const result = await settle(H.loadUnpacked(cdp.port, "/tmp/ext", { timeoutMs: 300 }), 3000);
  assert.match(result, /^rejected: .*no reply in 300 ms/, result);
});
