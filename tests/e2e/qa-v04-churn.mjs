// QA v0.4 stress: SPA navigation churn across home / search / watch / channel / subscriptions.
// Counts in-app navigations (yt-navigate-finish), checks the default promise on each page,
// samples the toolbar badge for a false "!", tracks heap / nodes / listeners, and collects Errand errors.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, closeWelcome, healthOf, newTab, OUT, QUERY } from "./harness.mjs";

const TARGET = Number(process.env.NAVS || 60);
const { check, save } = reporter();
const ARM = process.env.ARM || "ext";
const ctx = await launch({ name: `qa-v04-churn-${ARM}`, extension: ARM === "ext" });
const { context } = ctx;
if (ARM === "ext") await closeWelcome(ctx);
const { page, tabId } = ARM === "ext" ? await newTab(ctx) : { page: await context.newPage(), tabId: null };
for (const p of context.pages()) if (p !== page) await p.close().catch(() => {});

let spaCount = 0;
let loads = 0;
await page.exposeFunction("__qaNav", () => (spaCount += 1));
page.on("load", () => (loads += 1));
await page.addInitScript(() => {
  let first = true;
  document.addEventListener("yt-navigate-finish", () => {
    if (first) return (first = false);
    window.__qaNav();
  });
});
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
await cdp.send("HeapProfiler.enable");
async function metrics(gc = true) {
  if (gc) await cdp.send("HeapProfiler.collectGarbage");
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners, erNodes: await page.evaluate(() => document.querySelectorAll('[id^="er-"]').length).catch(() => -1) };
}

const visibleCount = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden").length, sel).catch(() => -1);
const path = () => new URL(page.url()).pathname;

async function verify(kind) {
  await sleep(2500);
  const out = { kind, url: page.url().slice(0, 90) };
  if (kind === "home") {
    out.question = await visibleCount("#er-intent");
    out.feed = await visibleCount('ytd-browse[page-subtype="home"] ytd-rich-item-renderer');
    out.ok = out.question === 1 && out.feed === 0;
  } else if (kind === "search" || kind === "channel" || kind === "subs") {
    out.shorts = await visibleCount('a[href^="/shorts/"]');
    out.ok = out.shorts === 0;
  } else if (kind === "watch") {
    const { value } = await until(
      () => page.evaluate(() => ({
        related: Boolean(document.querySelector(":is(ytd-watch-flexy, ytd-watch-grid) #related")),
        relatedVisible: [...document.querySelectorAll(":is(ytd-watch-flexy, ytd-watch-grid) #related")].some((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden" && n.getBoundingClientRect().height > 0),
        reveal: document.querySelectorAll("#er-reveal").length,
        revealVisible: Boolean(document.getElementById("er-reveal")?.getClientRects().length),
        commentsBtn: document.querySelectorAll("#er-comments, [id^='er-comments']").length,
      })),
      (v) => v.related && v.reveal >= 1,
      8000,
      300,
    );
    out.watch = value;
    out.shorts = await visibleCount('a[href^="/shorts/"]');
    out.ok = value.related && !value.relatedVisible && value.reveal === 1 && value.revealVisible && out.shorts === 0;
  }
  if (ARM !== "ext") { out.ok = undefined; return out; }
  const h = await healthOf(ctx, tabId).catch(() => ({}));
  out.badge = h.badge ?? null;
  out.missing = h.entry?.missing ?? null;
  return out;
}

async function clickNav(locator, urlTest, timeout = 12000) {
  const l = locator.filter({ visible: true }).first();
  if (!(await l.count())) return false;
  await l.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  try {
    await l.click({ timeout: 5000 });
    await page.waitForURL(urlTest, { timeout });
    return true;
  } catch {
    return false;
  }
}

await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}`, { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector('a[href^="/watch"]', { timeout: 20000 });
await sleep(2000);
const base = await metrics();
const rows = [];
const marks = [{ step: 0, ...base }];
const problems = [];
let hard = 0;
let step = 0;
const queries = [QUERY, "rust ownership explained", "sourdough starter", "git rebase tutorial", "photosynthesis lecture"];

const actions = {
  async watch() {
    const links = page.locator('ytd-search a#thumbnail[href^="/watch"]:not([href*="list="]), ytd-browse a#thumbnail[href^="/watch"], ytd-browse yt-lockup-view-model a[href^="/watch"], ytd-search yt-lockup-view-model a[href^="/watch"]:not([href*="list="])');
    const n = await links.count();
    if (!n) return false;
    return clickNav(links.nth(step % Math.min(n, 8)), /\/watch\?/);
  },
  async channel() {
    return clickNav(page.locator("ytd-watch-metadata #owner a[href^='/@'], ytd-video-owner-renderer a[href^='/@'], ytd-channel-name a[href^='/@']"), /\/@/);
  },
  async channelVideos() {
    return clickNav(page.locator('yt-tab-shape[tab-title="Videos"], tp-yt-paper-tab:has-text("Videos"), a[href$="/videos"]'), /\/videos/);
  },
  async home() {
    return clickNav(page.locator("ytd-topbar-logo-renderer a#logo, a#logo"), (u) => new URL(u).pathname === "/");
  },
  async subs() {
    const ok = await clickNav(page.locator('ytd-mini-guide-entry-renderer a[href="/feed/subscriptions"], ytd-guide-entry-renderer a[href="/feed/subscriptions"]'), /\/feed\/subscriptions/);
    if (ok) return true;
    await page.locator("#guide-button button, yt-icon-button#guide-button").first().click({ timeout: 3000 }).catch(() => {});
    await sleep(600);
    return clickNav(page.locator('ytd-guide-entry-renderer a[href="/feed/subscriptions"]'), /\/feed\/subscriptions/);
  },
  async search() {
    const box = page.locator('input[name="search_query"]').filter({ visible: true }).first();
    try {
      await box.click({ timeout: 4000 });
      await box.fill(queries[step % queries.length]);
      await box.press("Enter");
      await page.waitForURL(/\/results\?/, { timeout: 12000 });
      return true;
    } catch {
      return false;
    }
  },
  async back() {
    const before = page.url();
    await page.goBack({ timeout: 10000 }).catch(() => {});
    await sleep(500);
    return page.url() !== before;
  },
};
const kindOf = () => {
  const p = path();
  if (p === "/") return "home";
  if (p === "/results") return "search";
  if (p === "/watch") return "watch";
  if (p.startsWith("/feed/subscriptions")) return "subs";
  if (p.startsWith("/@") || p.startsWith("/channel/")) return "channel";
  return "other";
};
const NEXT = {
  search: ["watch", "watch", "watch", "home"],
  watch: ["channel", "back", "home", "search", "back"],
  channel: ["channelVideos", "watch", "subs", "home"],
  home: ["subs", "search", "search"],
  subs: ["search", "home", "back"],
  other: ["home"],
};
const fallback = { watch: () => `https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}` };

const t0 = Date.now();
while (spaCount < TARGET && step < TARGET * 3) {
  const opts = NEXT[kindOf()];
  const name = opts[step % opts.length];
  const ok = await actions[name]();
  step += 1;
  if (!ok) {
    problems.push(`step ${step} ${name} from ${path()}`);
    if (name === "watch" || kindOf() === "other") {
      hard += 1;
      await page.goto(fallback.watch(), { waitUntil: "domcontentloaded" });
      await page.waitForSelector('a[href^="/watch"]', { timeout: 20000 }).catch(() => {});
    }
    continue;
  }
  const r = await verify(kindOf());
  r.step = step;
  r.action = name;
  rows.push(r);
  if (!r.ok && r.ok !== undefined) console.log("MISS", JSON.stringify(r));
  if (step % 12 === 0) marks.push({ step, navs: spaCount, loads, ...(await metrics()) });
}
const spaNavs = spaCount;
const end = await metrics();
marks.push({ step, navs: spaNavs, ...end });
// settle: let the last health check finish, then read the badge
await sleep(9000);
const finalHealth = ARM === "ext" ? await healthOf(ctx, tabId) : {};
const seconds = Math.round((Date.now() - t0) / 1000);

const byKind = {};
for (const r of rows) {
  byKind[r.kind] = byKind[r.kind] || { n: 0, fail: 0 };
  byKind[r.kind].n += 1;
  if (r.ok === false) byKind[r.kind].fail += 1;
}
const bangs = rows.filter((r) => r.badge === "!");
console.log("navs", spaNavs, "loads", loads, "hard", hard, "seconds", seconds, JSON.stringify(byKind));
console.log("marks", JSON.stringify(marks));
check(`churn: ≥ 50 in-app navigations (got ${spaNavs}; full page loads ${loads}, fallback reloads ${hard})`, spaNavs >= 50, { spaNavs, loads, hard, steps: step, seconds, problems: problems.slice(0, 10) });
for (const [kind, v] of Object.entries(byKind)) if (kind !== "other") check(`churn: ${kind} keeps the default promise on every visit (${v.n - v.fail}/${v.n})`, v.fail === 0, rows.filter((r) => r.kind === kind && r.ok === false).slice(0, 4));
check(`churn: no "!" badge sampled during churn (${rows.length} samples)`, bangs.length === 0, bangs.slice(0, 5));
check('churn: no "!" after settling', finalHealth.badge !== "!", finalHealth);
check("churn: Errand nodes stay bounded (≤ 6 er-* ids)", marks.every((m) => m.erNodes <= 6), marks.map((m) => m.erNodes));
check("churn: listeners not growing without bound (end ≤ 2× start + 500)", end.listeners <= base.listeners * 2 + 500, { base, end });
writeFileSync(join(OUT, `qa-v04-churn-${ARM}-detail.json`), JSON.stringify({ spaNavs, hard, seconds, byKind, marks, rows, problems, finalHealth }, null, 2));
if (ARM === "ext") await finish(ctx, check);
save(`qa-v04-churn-${ARM}.json`);
await context.close();
