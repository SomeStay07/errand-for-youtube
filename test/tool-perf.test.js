const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.join(__dirname, "..");
process.env.OUT ||= fs.mkdtempSync(path.join(os.tmpdir(), "errand-perf-test-"));
process.env.CHROME ||= "/not-launched";
const load = () => import(pathToFileURL(path.join(root, "tests/e2e/tool-perf.mjs")).href);

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const NOW = Date.parse("2026-12-07T12:00:00Z");
const run = (over = {}) => ({
  at: new Date(NOW - 3600e3).toISOString(),
  chrome: UA,
  churn: { validity: { valid: true, rounds: 60, steps: 180, errors: 0 }, memory: { slopeMBperMin: 0.3 } },
  ...over,
});

test("run validity: fewer than 20 rounds or more than 10% failed steps is NOT TESTABLE", async () => {
  const { runValidity, MIN_ROUNDS, MAX_ERROR_SHARE } = await load();
  assert.equal(MIN_ROUNDS, 20);
  assert.equal(MAX_ERROR_SHARE, 0.1);
  assert.equal(runValidity({ rounds: 1, steps: 3, errors: 0 }).valid, false);
  assert.equal(runValidity({ rounds: 19, steps: 60, errors: 0 }).valid, false);
  assert.equal(runValidity({ rounds: 20, steps: 60, errors: 6 }).valid, true);
  assert.equal(runValidity({ rounds: 20, steps: 60, errors: 7 }).valid, false);
  assert.equal(runValidity({ rounds: 60, steps: 0, errors: 0 }).valid, false);
});

test("Theil-Sen heap slope ignores one heavy page that fools least squares, and reads steady growth exactly", async () => {
  const { theilSen } = await load();
  const flat = Array.from({ length: 30 }, (_, i) => ({ s: i * 10, heapMB: 40 + (i % 3) * 0.2 }));
  flat[29] = { s: 290, heapMB: 61.6 };
  const p = flat.map((x) => [x.s / 60, x.heapMB]);
  const mx = p.reduce((a, [x]) => a + x, 0) / p.length;
  const my = p.reduce((a, [, y]) => a + y, 0) / p.length;
  const ols = p.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / p.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  assert.ok(ols > 0.5, `least squares ${ols}`);
  assert.ok(Math.abs(theilSen(flat)) < 0.1, `Theil-Sen ${theilSen(flat)}`);
  const grow = Array.from({ length: 10 }, (_, i) => ({ s: i * 60, heapMB: 50 + i }));
  assert.equal(theilSen(grow), 1);
  assert.equal(theilSen(grow.slice(0, 2)), null);
});

test("memory is sampled only on the fixed search URL", async () => {
  const { onMemoryUrl } = await load();
  assert.equal(onMemoryUrl("https://www.youtube.com/results?search_query=a+b", "a b"), true);
  assert.equal(onMemoryUrl("https://www.youtube.com/results?search_query=a%20b&sp=x", "a b"), true);
  assert.equal(onMemoryUrl("https://www.youtube.com/results?search_query=other", "a b"), false);
  assert.equal(onMemoryUrl("https://www.youtube.com/watch?v=x", "a b"), false);
});

test("verdict: invalid runs are NOT TESTABLE, the ext slope is held to baseline + 0.1 MB/min", async () => {
  const { verdict, runValidity } = await load();
  const rows = [];
  const check = (name, ok) => rows.push(ok);
  const mk = (rounds, steps, errors, slope) => ({ validity: runValidity({ rounds, steps, errors }), memory: { url: "https://www.youtube.com/results?search_query=x", samples: rounds, slopeMBperMin: slope } });
  const none = { used: false, why: "test" };
  verdict(check, mk(1, 3, 0, 0), "ext", none);
  verdict(check, mk(60, 180, 30, 0), "ext", none);
  verdict(check, mk(60, 180, 0, 0.05), "ext", none);
  verdict(check, mk(60, 180, 0, 0.5), "ext", none);
  verdict(check, mk(60, 180, 0, 0.35), "ext", { used: true, slope: 0.3 });
  verdict(check, mk(60, 180, 0, null), "ext", none);
  verdict(check, mk(5, 15, 0, 0), "none");
  verdict(check, mk(60, 180, 0, 0.02), "none");
  assert.deepEqual(rows, [null, null, true, false, true, false, null, true]);
});

test("baseline: used only when valid, under 24 h old and from the same Chrome", async () => {
  const { baselineFrom } = await load();
  const ctx = { ua: UA, now: NOW };
  assert.deepEqual(baselineFrom(run(), ctx), { used: true, slope: 0.3 });
  assert.equal(baselineFrom(run({ at: new Date(NOW - 23.9 * 3600e3).toISOString() }), ctx).used, true);
  const old = baselineFrom(run({ at: new Date(NOW - 25 * 3600e3).toISOString() }), ctx);
  assert.equal(old.used, false);
  assert.match(old.why, /older than 24 h/);
  assert.equal(baselineFrom(run({ at: undefined }), ctx).used, false);
  const other = baselineFrom(run({ chrome: UA.replace("141.0.0.0", "140.0.0.0") }), ctx);
  assert.equal(other.used, false);
  assert.match(other.why, /different Chrome/);
  assert.equal(baselineFrom(run({ churn: { validity: { valid: false }, memory: { slopeMBperMin: 0 } } }), ctx).used, false);
  assert.equal(baselineFrom(run({ churn: undefined }), ctx).used, false);
});
