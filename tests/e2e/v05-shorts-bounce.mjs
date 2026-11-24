import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, healthOf, newTab, searchVideoUrls, finish } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "v05-shorts-bounce" });
const { context } = ctx;
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const first = context.pages()[0] || (await context.newPage());

const ids = new Set();
for (const q of ["minecraft", "funny cats", "how to tie a tie"]) {
  if (ids.size >= 2) break;
  await first.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { waitUntil: "domcontentloaded" });
  await consent(first);
  await first.waitForSelector("ytd-video-renderer, yt-lockup-view-model", { timeout: 20000 }).catch(() => {});
  await sleep(2500);
  await first.mouse.wheel(0, 3000);
  await sleep(2000);
  for (const id of await first.evaluate(() => [...document.querySelectorAll('a[href^="/shorts/"]')].map((a) => /^\/shorts\/([\w-]{6,})/.exec(a.getAttribute("href"))?.[1]).filter(Boolean))) ids.add(id);
}
const [SHORT, OTHER] = [...ids];
const [watchUrl] = await searchVideoUrls(first, undefined, 2);

const bounce = (page, id) => page.route((url) => url.pathname === "/watch" && url.searchParams.get("v") === id, (route) => route.fulfill({ status: 302, headers: { location: `https://www.youtube.com/shorts/${id}` } }));
const countLoads = (page) =>
  page.addInitScript(() => {
    const k = "__qaLoads";
    const list = JSON.parse(sessionStorage.getItem(k) || "[]");
    list.push(location.pathname + location.search);
    sessionStorage.setItem(k, JSON.stringify(list));
  });
const loadsOf = (page, id) => page.evaluate((i) => JSON.parse(sessionStorage.getItem("__qaLoads") || "[]").filter((p) => p.startsWith(`/shorts/${i}`)).length, id).catch(() => null);
const pathOf = (page) => {
  const u = new URL(page.url());
  return u.pathname + (u.searchParams.get("v") ? `?v=${u.searchParams.get("v")}` : "");
};
const health = async (tabId) => {
  const h = await healthOf(ctx, tabId);
  return { page: h.entry?.page ?? null, missing: h.entry?.missing ?? null, badge: h.badge, ts: h.entry?.ts ?? 0 };
};
const within = (ms, promise) => Promise.race([promise.catch(() => {}), sleep(ms)]);
const stop = (page) => within(15000, (async () => {
  await page.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
  await page.goto("about:blank", { timeout: 10000 }).catch(() => {});
})());

async function bounced(label, { block = false } = {}) {
  const { page, tabId } = await newTab(ctx);
  await countLoads(page);
  await bounce(page, SHORT);
  await page.goto(`https://www.youtube.com/shorts/${SHORT}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  const t0 = Date.now();
  await sleep(block ? 6000 : 15000);
  const loads = await loadsOf(page, SHORT);
  const path = pathOf(page);
  const h = block ? null : (await until(() => health(tabId), (x) => x.badge === "!" && x.missing?.includes("shorts"), Math.max(0, 15000 - (Date.now() - t0)), 500)).value;
  return { page, tabId, loads, path, health: h };
}

if (!SHORT) {
  check("T1 YouTube bounces /watch back to /shorts: at most 3 loads, stays on /shorts/, '!' for Shorts", null, "precondition: no /shorts/<id> link found in 3 searches");
} else {
  const a = await bounced("watch");
  check(
    "T1 YouTube bounces /watch back to /shorts (page.route 302): at most 3 loads of /shorts/<id> in 15 s, URL settles on /shorts/<id>, health lists shorts, badge '!'",
    a.loads !== null && a.loads <= 3 && a.path === `/shorts/${SHORT}` && a.health?.missing?.includes("shorts") && a.health.badge === "!",
    { short: SHORT, loads: a.loads, path: a.path, health: a.health },
  );
  await a.page.unrouteAll({ behavior: "ignoreErrors" });
  if (OTHER) {
    await a.page.goto(`https://www.youtube.com/shorts/${OTHER}`, { waitUntil: "domcontentloaded" }).catch(() => {});
    await sleep(5000);
    check("T1 tripped tab, route removed, another Short → stays on /shorts/ (no redirect until the tab closes)", pathOf(a.page) === `/shorts/${OTHER}`, { other: OTHER, path: pathOf(a.page) });
  } else check("T1 tripped tab, route removed, another Short → stays on /shorts/ (no redirect until the tab closes)", null, "precondition: only one /shorts/<id> found");
  const before = Date.now();
  await a.page.goto(watchUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
  const { value: cleared } = await until(() => health(a.tabId), (x) => x.ts > before && x.page === "watch", 20000, 500);
  check("T1 tripped tab → a normal watch page: the '!' clears with that page's own check", cleared.page === "watch" && cleared.badge !== "!" && Array.isArray(cleared.missing) && !cleared.missing.includes("shorts"), cleared);
  await stop(a.page);

  const { page: fresh } = await newTab(ctx);
  await fresh.goto(`https://www.youtube.com/shorts/${SHORT}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await fresh.waitForURL(/\/watch\?v=/, { timeout: 15000 }).catch(() => {});
  check("T1 new tab, same Short, no bounce → opens as /watch?v=<id> (a new tab starts clean)", pathOf(fresh) === `/watch?v=${SHORT}`, { path: pathOf(fresh) });
  await fresh.close();
  await a.page.close();

  await set({ shortsMode: "block" });
  await sleep(300);
  const b = await bounced("block", { block: true });
  check("T1 Block mode with the bounce route → one redirect to /, no loop", b.loads === 1 && b.path === "/", { loads: b.loads, path: b.path });
  await stop(b.page);
  await within(10000, b.page.close());
  await set({ shortsMode: "watch" });

  await ctx.worker.evaluate(() => chrome.storage.local.set({ pausedUntil: Date.now() + 15 * 60 * 1000 }));
  await sleep(300);
  const { page: pp, tabId: pt } = await newTab(ctx);
  await countLoads(pp);
  await bounce(pp, SHORT);
  const pAt = Date.now();
  await pp.goto(`https://www.youtube.com/shorts/${SHORT}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await sleep(6000);
  const ph = (await until(() => health(pt), (x) => x.ts > pAt, 10000, 500)).value;
  const pl = await loadsOf(pp, SHORT);
  check("T1 paused with the bounce route → no redirect at all, no '!'", pl === 1 && pathOf(pp) === `/shorts/${SHORT}` && ph.badge !== "!", { loads: pl, path: pathOf(pp), health: ph });
  await stop(pp);
  await within(10000, pp.close());
  await ctx.worker.evaluate(() => chrome.storage.local.remove("pausedUntil"));

  await set({ mode: "strict", shortsMode: "show" });
  await sleep(300);
  const s = await bounced("strict");
  check(
    "T1 strict Always with Shorts 'Shown' → hiding forced, the guard trips as with the bounce: at most 3 loads, stays on /shorts/, '!' for Shorts",
    s.loads !== null && s.loads <= 3 && s.path === `/shorts/${SHORT}` && s.health?.missing?.includes("shorts") && s.health.badge === "!",
    { loads: s.loads, path: s.path, health: s.health },
  );
  await stop(s.page);
  await within(10000, s.page.close());
  await within(10000, set({ mode: "relaxed", shortsMode: "watch" }));
}

await within(20000, finish(ctx, check));
save("v05-shorts-bounce.json");
await within(20000, context.close());
process.exit();
