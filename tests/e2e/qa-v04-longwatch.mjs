// QA v0.4 stress: a long-lived watch tab in strict mode with comments loaded.
// ARM=ext|none. Samples heap / nodes / listeners every 30 s, counts long tasks and style-recalc tasks,
// and measures main-thread CPU. The video plays muted (it is served in Chrome for Testing).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, closeWelcome, settingsApi, OUT } from "./harness.mjs";

const ARM = process.env.ARM || "ext";
const MINUTES = Number(process.env.MINUTES || 6);
const THREADS = Number(process.env.THREADS || 200);
const VIDEO = process.env.VIDEO_URL || "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const { check, save } = reporter();
const ctx = await launch({ name: `qa-v04-long-${ARM}`, extension: ARM === "ext" });
const { context } = ctx;
if (ARM === "ext") await closeWelcome(ctx);
const api = ARM === "ext" ? settingsApi(ctx) : null;
if (api) await api.set({ hide: { comments: false } });

const page = await context.newPage();
for (const p of context.pages()) if (p !== page) await p.close().catch(() => {});
await page.addInitScript(() => {
  window.__long = [];
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__long.push({ t: Math.round(e.startTime), d: Math.round(e.duration) });
    }).observe({ type: "long-animation-frame", buffered: true });
  } catch {}
});
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable", { timeDomain: "timeTicks" });
await cdp.send("HeapProfiler.enable");
async function metrics(gc = false) {
  if (gc) await cdp.send("HeapProfiler.collectGarbage");
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  return { t: Date.now(), task: m.TaskDuration, style: m.RecalcStyleDuration, styleCount: m.RecalcStyleCount, heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners };
}
const cpu = (a, b) => +(((b.task - a.task) / ((b.t - a.t) / 1000)) * 100).toFixed(2);

async function trace(ms) {
  const events = [];
  const onData = (e) => events.push(...e.value);
  cdp.on("Tracing.dataCollected", onData);
  await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "toplevel"] }, transferMode: "ReportEvents" });
  await sleep(ms);
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.end");
  await done;
  cdp.off("Tracing.dataCollected", onData);
  const started = events.find((e) => e.name === "TracingStartedInBrowser");
  const framePid = started?.args?.data?.frames?.find((f) => !f.parent)?.processId;
  const main = events.filter((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain").find((m) => m.pid === framePid);
  const onMain = main ? events.filter((e) => e.pid === main.pid && e.tid === main.tid) : [];
  const tasks = onMain.filter((e) => e.name === "RunTask" && e.ph === "X");
  const styles = onMain.filter((e) => (e.name === "UpdateLayoutTree" || e.name === "RecalculateStyles") && e.ph === "X");
  return {
    longTasks: tasks.filter((e) => e.dur > 50000).length,
    longTaskMaxMs: +(Math.max(0, ...tasks.map((e) => e.dur)) / 1000).toFixed(1),
    styleMs: +(styles.reduce((s, e) => s + e.dur, 0) / 1000).toFixed(1),
    styleOver50: styles.filter((e) => e.dur > 50000).length,
    styleMaxMs: +(Math.max(0, ...styles.map((e) => e.dur)) / 1000).toFixed(1),
  };
}

await page.goto(VIDEO, { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector("#movie_player", { timeout: 20000 });
await sleep(4000);
await page.evaluate(() => { const v = document.querySelector("video.html5-main-video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
// load comments
const t0 = Date.now();
let threads = 0;
while (Date.now() - t0 < 120000) {
  await page.mouse.move(400, 500);
  await page.mouse.wheel(0, 1500);
  await sleep(500);
  threads = await page.evaluate(() => document.querySelectorAll("ytd-comment-thread-renderer").length);
  if (threads >= THREADS) break;
}
await page.evaluate(() => window.scrollTo(0, 0));
await sleep(1500);
if (api) await api.set({ mode: "strict" });
await sleep(3000);
const strictState = await page.evaluate(() => ({
  strict: document.documentElement.hasAttribute("data-er-strict"),
  commentsVisible: [...document.querySelectorAll("ytd-comments#comments")].some((n) => n.getClientRects().length > 0),
  secondaryHidden: (() => { const s = document.querySelector("ytd-watch-flexy #secondary"); return s ? getComputedStyle(s).display === "none" : null; })(),
  threads: document.querySelectorAll("ytd-comment-thread-renderer").length,
  playing: (() => { const v = document.querySelector("video.html5-main-video"); return v ? !v.paused : null; })(),
}));
console.log("state", JSON.stringify(strictState));

const start = await metrics(true);
const samples = [];
let prev = start;
const tStart = Date.now();
while (Date.now() - tStart < MINUTES * 60000) {
  await sleep(30000);
  // keep the video going (it may end and stop; loop it)
  await page.evaluate(() => { const v = document.querySelector("video.html5-main-video"); if (v) { v.loop = true; if (v.paused) v.play().catch(() => {}); } }).catch(() => {});
  const m = await metrics(true);
  samples.push({ s: Math.round((m.t - tStart) / 1000), cpu: cpu(prev, m), styleMs: +((m.style - prev.style) * 1000).toFixed(1), heapMB: m.heapMB, nodes: m.nodes, listeners: m.listeners });
  prev = m;
}
const end = await metrics(true);
const idleTrace = await trace(20000);
// mutation burst inside comments (YouTube-like churn), the workload that exposed the unanchored :has()
const before = await metrics(false);
const burst = await page.evaluate(() => {
  const threads = [...document.querySelectorAll("ytd-comment-thread-renderer")].slice(0, 300);
  const t = performance.now();
  for (const th of threads) {
    const d = document.createElement("div");
    th.append(d);
    th.toggleAttribute("data-qa", true);
    void document.body.offsetHeight;
    d.remove();
  }
  const sec = document.querySelector("#secondary-inner");
  for (let i = 0; i < 50 && sec; i++) {
    const d = document.createElement("div");
    sec.append(d);
    void document.body.offsetHeight;
    d.remove();
  }
  return { n: threads.length, ms: Math.round(performance.now() - t) };
});
const after = await metrics(false);
const longFrames = await page.evaluate(() => window.__long.filter((x) => x.d > 200));
const result = {
  arm: ARM, minutes: MINUTES, strictState, start: { heapMB: start.heapMB, nodes: start.nodes, listeners: start.listeners }, end: { heapMB: end.heapMB, nodes: end.nodes, listeners: end.listeners },
  cpuPct: cpu(start, end), styleMsPerMin: +(((end.style - start.style) * 1000) / ((end.t - start.t) / 60000)).toFixed(1), samples, idleTrace,
  burst: { ...burst, styleMs: +((after.style - before.style) * 1000).toFixed(1), recalcs: after.styleCount - before.styleCount }, longFramesOver200: longFrames.length, longFrameMax: Math.max(0, ...longFrames.map((x) => x.d)),
};
console.log(JSON.stringify(result));
writeFileSync(join(OUT, `qa-v04-long-${ARM}-detail.json`), JSON.stringify(result, null, 2));
const heapGrowth = end.heapMB - start.heapMB;
const nodeGrowth = end.nodes - start.nodes;
const lsGrowth = end.listeners - start.listeners;
check(`[${ARM}] precondition: ${strictState.threads} comment threads loaded${ARM === "ext" ? ", strict on, comments hidden" : ""}`, strictState.threads >= 50 && (ARM !== "ext" || (strictState.strict && !strictState.commentsVisible)), strictState);
check(`[${ARM}] ${MINUTES} min: heap growth ${heapGrowth.toFixed(1)} MB, nodes ${nodeGrowth}, listeners ${lsGrowth} (bounded: heap < 20 MB, nodes < 2000, listeners < 500)`, heapGrowth < 20 && nodeGrowth < 2000 && lsGrowth < 500, { start: result.start, end: result.end, samples });
check(`[${ARM}] no style recalc task over 50 ms in a 20 s trace (max ${idleTrace.styleMaxMs} ms)`, idleTrace.styleOver50 === 0, idleTrace);
check(`[${ARM}] 350-mutation burst costs < 200 ms style recalc (got ${result.burst.styleMs} ms)`, result.burst.styleMs < 200, result.burst);
if (ARM === "ext") await finish(ctx, check);
save(`qa-v04-long-${ARM}.json`);
await context.close();
