import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, consent, sleep, OUT, QUERY, closeWelcome, reporter } from "./harness.mjs";

export const MIN_ROUNDS = 20;
export const MAX_ERROR_SHARE = 0.1;

export function runValidity({ rounds, steps, errors }) {
  const valid = rounds >= MIN_ROUNDS && steps > 0 && errors <= MAX_ERROR_SHARE * steps;
  return { valid, rounds, steps, errors, errorPct: steps ? +((errors / steps) * 100).toFixed(1) : null };
}

export function theilSen(samples) {
  const pts = samples.map((x) => [x.s / 60, x.heapMB]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const ks = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (pts[j][0] !== pts[i][0]) ks.push((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]));
  if (ks.length < 3) return null;
  ks.sort((a, b) => a - b);
  return ks[Math.floor(ks.length / 2)];
}

export const onMemoryUrl = (url, query = QUERY) => {
  const u = new URL(url);
  return u.pathname === "/results" && u.searchParams.get("search_query") === query;
};

const ARM = process.env.ARM || "ext";
const IDLE_S = Number(process.env.IDLE_S || 300);
const CHURN = Number(process.env.CHURN || 60);
const PAGES = (process.env.PAGES || "home,search,subs,watch").split(",");
let ctx, context, page, cdp;

async function metrics(gc = false) {
  if (gc) await cdp.send("HeapProfiler.collectGarbage");
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  const m = Object.fromEntries(list.map((x) => [x.name, x.value]));
  return {
    t: Date.now(),
    task: m.TaskDuration,
    script: m.ScriptDuration,
    style: m.RecalcStyleDuration,
    styleCount: m.RecalcStyleCount,
    layout: m.LayoutDuration,
    heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2),
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
  };
}

const cpu = (a, b) => +(((b.task - a.task) / ((b.t - a.t) / 1000)) * 100).toFixed(3);

async function trace(run) {
  const events = [];
  const onData = (e) => events.push(...e.value);
  cdp.on("Tracing.dataCollected", onData);
  await cdp.send("Tracing.start", {
    traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "toplevel", "v8.execute"] },
    transferMode: "ReportEvents",
  });
  await run();
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.end");
  await done;
  cdp.off("Tracing.dataCollected", onData);
  const started = events.find((e) => e.name === "TracingStartedInBrowser");
  const framePid = started?.args?.data?.frames?.find((f) => !f.parent)?.processId;
  const mains = events.filter((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
  const busy = (m) => events.filter((x) => x.pid === m.pid && x.tid === m.tid && x.name === "RunTask").length;
  const main = mains.find((m) => m.pid === framePid) || mains.sort((a, b) => busy(b) - busy(a))[0];
  const onMain = main ? events.filter((e) => e.pid === main.pid && e.tid === main.tid) : [];
  const tasks = onMain.filter((e) => e.name === "RunTask" && e.ph === "X");
  const long = tasks.filter((e) => e.dur > 50000);
  const ext = onMain.filter((e) => ["FunctionCall", "EvaluateScript", "TimerFire", "EventDispatch"].includes(e.name) && JSON.stringify(e.args || {}).includes("chrome-extension://"));
  const longExt = long.filter((lt) => ext.some((x) => x.ts >= lt.ts && x.ts <= lt.ts + lt.dur && x.dur > 5000));
  const styles = onMain.filter((e) => (e.name === "UpdateLayoutTree" || e.name === "RecalculateStyles") && e.ph === "X");
  return {
    events: events.length,
    longTasks: long.length,
    longTaskMaxMs: +(Math.max(0, ...long.map((e) => e.dur)) / 1000).toFixed(1),
    longTasksWithExtensionJs: longExt.length,
    extensionJsMs: +(ext.reduce((s, e) => s + (e.dur || 0), 0) / 1000).toFixed(1),
    extensionJsCalls: ext.length,
    styleMs: +(styles.reduce((s, e) => s + (e.dur || 0), 0) / 1000).toFixed(1),
    styleOver50: styles.filter((e) => e.dur > 50000).length,
    styleMaxMs: +(Math.max(0, ...styles.map((e) => e.dur)) / 1000).toFixed(1),
  };
}

const URLS = {
  home: "https://www.youtube.com/",
  search: `https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}`,
  subs: "https://www.youtube.com/feed/subscriptions",
};

async function watchUrl() {
  await page.goto(URLS.search, { waitUntil: "domcontentloaded" });
  await consent(page);
  await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 });
  return page.evaluate(() => document.querySelector('ytd-video-renderer a#thumbnail[href^="/watch"]').href.split("&")[0]);
}

async function churn(n) {
  await page.goto(URLS.search, { waitUntil: "domcontentloaded" });
  await sleep(4000);
  await consent(page);
  const base = await metrics(true);
  const marks = [];
  const samples = [];
  const problems = [];
  const t0 = Date.now();
  let navs = 0;
  let steps = 0;
  const step = async (run, label) => {
    steps++;
    await run().catch((e) => problems.push(`${label}: ${String(e).slice(0, 60)}`));
  };
  for (let i = 0; i < n; i++) {
    const links = page.locator('ytd-video-renderer a#thumbnail[href^="/watch"]');
    const count = await links.count();
    if (!count) {
      steps++;
      problems.push(`round ${i}: no results`);
      await page.goto(URLS.search, { waitUntil: "domcontentloaded" });
      await sleep(4000);
      continue;
    }
    const link = links.nth(i % Math.min(count, 12));
    await link.scrollIntoViewIfNeeded().catch(() => {});
    await step(() => link.click({ timeout: 8000 }), `round ${i}`);
    await step(() => page.waitForURL(/watch/, { timeout: 15000 }), `round ${i}: no watch`);
    navs++;
    await sleep(1500);
    if (i % 5 === 4) {
      await step(() => page.locator("a#logo, ytd-topbar-logo-renderer a").first().click({ timeout: 8000 }), `round ${i}: logo`);
      await page.waitForURL((u) => ["/", "/feed/subscriptions"].includes(new URL(u).pathname), { timeout: 10000 }).catch(() => {});
      navs++;
      await sleep(1500);
      const sub = page.locator('ytd-mini-guide-entry-renderer a[href="/feed/subscriptions"], ytd-guide-entry-renderer a[href="/feed/subscriptions"]').first();
      if (await sub.isVisible().catch(() => false)) {
        await sub.click({ timeout: 5000 }).catch(() => {});
        navs++;
        await sleep(1500);
      }
      const box = page.locator('[name="search_query"]').first();
      await box.click({ timeout: 5000 }).catch(() => {});
      await box.fill(QUERY).catch(() => {});
      await box.press("Enter").catch(() => {});
      await step(() => page.waitForURL(/results/, { timeout: 15000 }), `round ${i}: masthead search`);
      navs++;
      await sleep(2500);
    } else {
      await step(() => page.goBack(), `round ${i}: back nav`);
      await step(() => page.waitForURL(/results/, { timeout: 15000 }), `round ${i}: back`);
      navs++;
      await sleep(1200);
    }
    const m = await metrics(true);
    samples.push({ round: i + 1, s: Math.round((m.t - t0) / 1000), fixed: onMemoryUrl(page.url()), heapMB: m.heapMB, nodes: m.nodes, listeners: m.listeners });
    if (i % 10 === 9) marks.push({ round: i + 1, navs, heapMB: m.heapMB, nodes: m.nodes, listeners: m.listeners, cpuPct: cpu(base, m), erNodes: await page.evaluate(() => document.querySelectorAll('[id^="er-"]').length) });
  }
  const end = await metrics(true);
  const validity = runValidity({ rounds: samples.length, steps, errors: problems.length });
  const atFixed = samples.filter((x) => x.fixed);
  const memory = { url: URLS.search, samples: atFixed.length, slopeMBperMin: theilSen(atFixed) };
  return { navs, seconds: Math.round((Date.now() - t0) / 1000), validity, memory, base: { heapMB: base.heapMB, nodes: base.nodes, listeners: base.listeners }, marks, samples, end: { heapMB: end.heapMB, nodes: end.nodes, listeners: end.listeners }, cpuPct: cpu(base, end), problems };
}

export const BASELINE_MAX_AGE_MS = 24 * 3600e3;

export function baselineFrom(run, { ua, now = Date.now(), maxAgeMs = BASELINE_MAX_AGE_MS } = {}) {
  const none = run?.churn;
  const slope = none?.memory?.slopeMBperMin;
  const at = Date.parse(run?.at);
  if (!Number.isFinite(at) || now - at > maxAgeMs) return { used: false, why: `baseline older than 24 h or undated (${run?.at ?? "no date"}): rerun ARM=none` };
  if (run?.chrome !== ua) return { used: false, why: `baseline taken with a different Chrome (${run?.chrome ?? "unknown"}): rerun ARM=none` };
  if (!none?.validity?.valid || !Number.isFinite(slope)) return { used: false, why: "baseline run NOT TESTABLE", validity: none?.validity ?? null };
  return { used: true, slope };
}

let currentUA = null;

function baseline() {
  const file = join(OUT, "perf-none.json");
  if (!existsSync(file)) return { file, used: false, why: "no perf-none.json: run ARM=none first" };
  return { file, ...baselineFrom(JSON.parse(readFileSync(file, "utf8")), { ua: currentUA }) };
}

export function verdict(check, churnResult, arm = ARM, base = arm === "ext" ? baseline() : null) {
  const { validity, memory } = churnResult;
  const slope = memory.slopeMBperMin;
  const where = `${new URL(memory.url).pathname}?search_query=…`;
  if (arm !== "ext") {
    check(`baseline churn usable: >= ${MIN_ROUNDS} rounds, <= ${MAX_ERROR_SHARE * 100}% failed steps, heap slope on ${where}`, validity.valid && slope !== null ? true : null, { validity, memory });
    return;
  }
  const limit = Math.max(0.1, (base.used ? base.slope : 0) + 0.1);
  check(`no heap growth trend with Errand (MB/min after GC, sampled on ${where} at the end of every round, Theil-Sen slope <= ${+limit.toFixed(3)})`, !validity.valid ? null : slope !== null && slope <= limit, { validity, extMBperMin: slope && +slope.toFixed(3), samples: memory.samples, baseline: base });
}

async function main() {
  ctx = await launch({ name: `perf-${ARM}`, extension: ARM === "ext" });
  context = ctx.context;
  await closeWelcome(ctx);
  page = context.pages()[0] || (await context.newPage());
  cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable", { timeDomain: "timeTicks" });
  await cdp.send("HeapProfiler.enable");
  const result = { arm: ARM, at: new Date().toISOString(), idleSeconds: IDLE_S, chrome: await page.evaluate(() => navigator.userAgent), pages: {} };
  currentUA = result.chrome;
  URLS.watch = await watchUrl();

  for (const name of PAGES) {
    await page.goto(URLS[name], { waitUntil: "domcontentloaded" });
    await consent(page);
    await sleep(10000);
    const start = await metrics(true);
    const samples = [];
    let prev = start;
    const t0 = Date.now();
    while (Date.now() - t0 < IDLE_S * 1000) {
      await sleep(30000);
      const m = await metrics(false);
      samples.push({ s: Math.round((m.t - t0) / 1000), cpu: cpu(prev, m), heapMB: m.heapMB, nodes: m.nodes, listeners: m.listeners });
      prev = m;
    }
    const end = await metrics(true);
    const idle = {
      cpuPct: cpu(start, end),
      styleMsPerMin: +(((end.style - start.style) * 1000) / ((end.t - start.t) / 60000)).toFixed(1),
      scriptMsPerMin: +(((end.script - start.script) * 1000) / ((end.t - start.t) / 60000)).toFixed(1),
      start: { heapMB: start.heapMB, nodes: start.nodes, listeners: start.listeners },
      end: { heapMB: end.heapMB, nodes: end.nodes, listeners: end.listeners },
      samples,
    };
    const idleTrace = await trace(() => sleep(20000));
    let scroll = null;
    if (name !== "watch") {
      await page.mouse.move(640, 500);
      const before = await metrics(false);
      const tr = await trace(async () => {
        const t1 = Date.now();
        while (Date.now() - t1 < 20000) {
          await page.mouse.wheel(0, 400);
          await sleep(200);
        }
      });
      const after = await metrics(false);
      scroll = { ...tr, styleMsMetric: +((after.style - before.style) * 1000).toFixed(1), styleCount: after.styleCount - before.styleCount, cpuPct: cpu(before, after), nodesAfter: after.nodes };
    }
    result.pages[name] = { url: page.url(), idle, idleTrace, scroll };
    console.log(name, JSON.stringify({ cpu: idle.cpuPct, start: idle.start, end: idle.end, idleTrace, scroll }));
  }

  if (CHURN > 0) {
    const { check } = reporter();
    result.churn = await churn(CHURN);
    console.log("churn", JSON.stringify(result.churn));
    verdict(check, result.churn);
  }
  if (ARM === "ext") result.swErrors = await ctx.worker.evaluate(() => globalThis.__errs || []).catch((e) => [String(e)]);
  result.extErrors = ctx.errors;
  writeFileSync(join(OUT, `perf-${ARM}.json`), JSON.stringify(result, null, 2));
  await context.close();
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) await main();
