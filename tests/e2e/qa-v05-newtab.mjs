import { fileURLToPath } from "node:url";
// qa-tester 0.5.0: does a tab opened from a T1-tripped tab inherit sessionStorage (errandShorts)?
// Trips a tab with the test's own 302 route (/watch?v=<id> → /shorts/<id>), moves the tripped tab to a
// normal watch page, then opens /shorts/<other> from it by Cmd-click, middle-click, target=_blank click,
// window.open, and chrome.tabs.duplicate. Reports the record in each new tab and whether Errand redirects there.
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, healthOf, newTab, searchVideoUrls, finish } from "./harness.mjs";

const OUTDIR = join(fileURLToPath(new URL("../..", import.meta.url)), ".e2e-out/qa-050");
const { check, save } = reporter();
const ctx = await launch({ name: "qa-v05-newtab" });
const { context } = ctx;
await closeWelcome(ctx);
const first = context.pages()[0] || (await context.newPage());

const ids = new Set();
for (const q of ["minecraft", "funny cats", "how to tie a tie", "cooking hacks"]) {
  if (ids.size >= 3) break;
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
const pathOf = (page) => {
  const u = new URL(page.url());
  return u.pathname + (u.searchParams.get("v") ? `?v=${u.searchParams.get("v")}` : "");
};
const record = (page) => page.evaluate(() => sessionStorage.getItem("errandShorts")).catch((e) => `error: ${String(e).slice(0, 80)}`);

if (!SHORT || !OTHER) {
  check("newtab: precondition", null, `precondition: need 2 Shorts ids, found ${ids.size}`);
} else {
  const { page: tripped, tabId } = await newTab(ctx);
  await tripped.route((url) => url.pathname === "/watch" && url.searchParams.get("v") === SHORT, (route) => route.fulfill({ status: 302, headers: { location: `https://www.youtube.com/shorts/${SHORT}` } }));
  await tripped.goto(`https://www.youtube.com/shorts/${SHORT}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await sleep(12000);
  const rec0 = await record(tripped);
  const h0 = await healthOf(ctx, tabId);
  check("newtab precondition: the tab tripped (record tripped:true, stays on /shorts/, badge '!')", /"tripped":true/.test(rec0 || "") && pathOf(tripped) === `/shorts/${SHORT}` && h0.badge === "!", { rec0, path: pathOf(tripped), badge: h0.badge, missing: h0.entry?.missing });
  await tripped.unrouteAll({ behavior: "ignoreErrors" });
  await tripped.goto(watchUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
  await tripped.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
  await sleep(2500);
  const rec1 = await record(tripped);
  check("newtab precondition: still tripped on a normal watch page in the same tab", /"tripped":true/.test(rec1 || ""), { rec1 });

  const injectLink = (target) =>
    tripped.evaluate(([id, target]) => {
      document.getElementById("qa-link")?.remove();
      const a = document.createElement("a");
      a.id = "qa-link";
      a.href = `/shorts/${id}`;
      if (target) a.target = "_blank";
      a.textContent = "QA Short link";
      a.style.cssText = "position:fixed;top:80px;left:20px;z-index:999999;background:#c00;color:#fff;padding:10px;font-size:18px";
      document.body.append(a);
    }, [OTHER, target]);

  const ways = [
    ["Cmd-click", async () => { await injectLink(false); await tripped.click("#qa-link", { modifiers: ["Meta"] }); }],
    ["Ctrl-click", async () => { await injectLink(false); await tripped.click("#qa-link", { modifiers: ["Control"] }); }],
    ["middle-click", async () => { await injectLink(false); await tripped.click("#qa-link", { button: "middle" }); }],
    ["target=_blank click", async () => { await injectLink(true); await tripped.click("#qa-link"); }],
    ["window.open", async () => { await tripped.evaluate((id) => window.open(`/shorts/${id}`, "_blank"), OTHER); }],
    ["chrome.tabs.duplicate", async () => { await ctx.worker.evaluate((id) => chrome.tabs.duplicate(id), tabId); }],
  ];
  const results = [];
  for (const [label, act] of ways) {
    const before = new Set(context.pages());
    await tripped.bringToFront();
    await act();
    const { value: opened } = await until(async () => context.pages().find((p) => !before.has(p)) ?? null, Boolean, 8000, 200);
    if (!opened) {
      results.push({ label, opened: false });
      check(`newtab ${label}: a new tab opened`, null, "no new tab appeared (Playwright saw none)");
      continue;
    }
    await opened.waitForLoadState("domcontentloaded").catch(() => {});
    await sleep(label === "chrome.tabs.duplicate" ? 6000 : 8000);
    const rec = await record(opened);
    const path = pathOf(opened);
    const r = { label, url: path, inherited: /"tripped":true/.test(rec || ""), record: rec };
    // For the duplicate the tab shows the watch page; probe a Short in it to see the stop is kept.
    if (label === "chrome.tabs.duplicate") {
      await opened.goto(`https://www.youtube.com/shorts/${OTHER}`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await sleep(6000);
      r.shortThere = pathOf(opened);
    }
    results.push(r);
    console.log(`INFO ${JSON.stringify(r)}`);
    const redirected = (r.shortThere || path).startsWith("/watch");
    check(
      `newtab ${label}: ${label === "chrome.tabs.duplicate" ? "duplicate keeps the stop (stays on /shorts/)" : "new tab works as usual (Short opens as /watch)"} — inherited record: ${r.inherited}`,
      label === "chrome.tabs.duplicate" ? !redirected : redirected,
      r,
    );
    await opened.screenshot({ path: join(OUTDIR, `newtab-${label.replace(/\W+/g, "-")}.png`) }).catch(() => {});
    await opened.close().catch(() => {});
  }
  console.log(`INFO summary ${JSON.stringify(results)}`);

  // Tripped tab back on a Short (no bounce now): "!" comes back for Shorts while it is open.
  const backAt = Date.now();
  await tripped.goto(`https://www.youtube.com/shorts/${OTHER}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  const { value: hb } = await until(() => healthOf(ctx, tabId), (x) => x.entry?.ts > backAt && x.badge === "!", 15000, 500);
  check("T1 tripped tab, a Short opened again later: stays on /shorts/ and the '!' is back (Shorts listed)", pathOf(tripped) === `/shorts/${OTHER}` && hb.badge === "!" && hb.entry?.missing?.includes("shorts"), { path: pathOf(tripped), badge: hb.badge, missing: hb.entry?.missing });
  await tripped.close();

  // Sliding window: a bounce that comes back after > 10 s each time never trips (the tab keeps redirecting), no "!".
  const { page: slow, tabId: slowId } = await newTab(ctx);
  const arrivals = [];
  await slow.route((url) => url.pathname === "/watch" && url.searchParams.get("v") === SHORT, async (route) => {
    await sleep(11500);
    await route.fulfill({ status: 302, headers: { location: `https://www.youtube.com/shorts/${SHORT}` } }).catch(() => {});
  });
  slow.on("framenavigated", (f) => {
    if (f === slow.mainFrame() && f.url().includes(`/shorts/${SHORT}`)) arrivals.push(Date.now());
  });
  await slow.goto(`https://www.youtube.com/shorts/${SHORT}`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await sleep(42000);
  const recSlow = await record(slow);
  const hSlow = await healthOf(ctx, slowId);
  const gaps = arrivals.slice(1).map((t, i) => t - arrivals[i]);
  check("T1 sliding window: bounces 11.5 s apart (3+ arrivals in 42 s) never trip the tab and show no '!'", arrivals.length >= 3 && !/"tripped":true/.test(recSlow || "") && hSlow.badge !== "!", { arrivals: arrivals.length, gaps, recSlow, badge: hSlow.badge });
  await slow.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
  await slow.goto("about:blank").catch(() => {});
  await slow.close().catch(() => {});
}
await finish(ctx, check);
save("qa-v05-newtab.json");
await context.close();
process.exit();
