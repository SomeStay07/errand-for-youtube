import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, finish, storage, OUT } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "v04-home-errand" });
const { context } = ctx;
await closeWelcome(ctx);
const page = context.pages()[0] || (await context.newPage());
const W = () => ctx.worker;
const TEXT = "rust ownership";
const HOUR = 60 * 60 * 1000;
const setIntent = (intent) => W().evaluate((i) => (i ? chrome.storage.local.set({ intent: i }) : chrome.storage.local.remove("intent")), intent);
const searchUrl = (text) => W().evaluate((t) => globalThis.ErrandLib.searchUrl(t), text);
const box = () =>
  page.evaluate(() => {
    const input = document.querySelector("#er-intent input");
    return {
      shown: Boolean(document.getElementById("er-intent")?.getClientRects().length),
      value: input?.value ?? null,
      start: input?.selectionStart ?? null,
      end: input?.selectionEnd ?? null,
      focused: document.activeElement === input,
    };
  });
const selected = (b, text) => b.value === text && b.start === 0 && b.end === text.length && b.focused;
const openHome = async () => {
  await page.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
  await consent(page);
  await page.waitForSelector("#er-intent input", { state: "visible", timeout: 15000 }).catch(() => {});
  await sleep(1500);
};

await openHome();
const fresh = { text: TEXT, ts: Date.now() - 10 * 60 * 1000 };
await setIntent(fresh);
await openHome();
const b1 = await box();
await page.screenshot({ path: join(OUT, "P9-home-errand.png") });
check("P9.1 active errand → / : box holds the errand text, fully selected, focused", selected(b1, TEXT), b1);

await page.keyboard.press("Enter");
await page.waitForURL(/\/results\?/, { timeout: 20000 }).catch(() => {});
const target = await searchUrl(TEXT);
const after = (await storage(ctx, "intent")).intent;
const url = new URL(page.url());
check("P9.2 Enter → results for the errand, errand id (ts) unchanged", url.pathname === "/results" && url.searchParams.get("search_query") === TEXT && after?.text === TEXT && after?.ts === fresh.ts, { url: page.url(), target, before: fresh, after });

await page.waitForSelector("a#logo, ytd-topbar-logo-renderer a", { timeout: 15000 }).catch(() => {});
await sleep(2000);
await page.locator("ytd-topbar-logo-renderer a, a#logo").first().click({ timeout: 8000 }).catch(() => {});
await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 15000 }).catch(() => {});
const { value: b2 } = await until(box, (b) => selected(b, TEXT), 5000, 250);
check("P9.1b in-page navigation (logo) → / : errand text selected again", selected(b2, TEXT), b2);

await page.keyboard.type("a");
const b3 = await box();
check("P9.3 typing over the selection replaces it", b3.value === "a", b3);

await setIntent({ text: TEXT, ts: Date.now() - 3 * HOUR - 60 * 1000 });
await openHome();
const b4 = await box();
check("P9.4 errand older than 3 h → / : empty box", b4.shown && b4.value === "", b4);

await setIntent({ text: TEXT, ts: Date.now() - 60 * 1000 });
await page.goto(`https://www.youtube.com${target}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("#er-pill button", { timeout: 15000 }).catch(() => {});
await page.locator("#er-pill button").click({ timeout: 5000 }).catch(() => {});
const { value: cleared } = await until(async () => (await storage(ctx, "intent")).intent ?? null, (i) => i === null, 5000, 200);
await openHome();
const b5 = await box();
check("P9.5 × in the pill on /results → / : empty box", cleared === null && b5.shown && b5.value === "", { cleared, b5 });

await setIntent({ text: TEXT, ts: Date.now() - 60 * 1000 });
const before6 = (await storage(ctx, "intent")).intent;
await openHome();
await page.locator("#er-intent input").fill("swift actors");
await page.keyboard.press("Enter");
await page.waitForURL(/\/results\?/, { timeout: 20000 }).catch(() => {});
const after6 = (await storage(ctx, "intent")).intent;
check("P9.6 a different errand typed over the old one → new text, new id", after6?.text === "swift actors" && after6.ts > before6.ts, { before6, after6 });

// P9.7: YouTube logo on a watch page. YouTube keeps the old watch page on screen for ~1 s after the URL is "/"
// (live 2026-11-11: 1.2 s); the question must not be drawn over it, and must still get focus once it shows.
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"], yt-lockup-view-model a[href^="/watch"]', { timeout: 20000 }).catch(() => {});
const firstWatch = await page.evaluate(() => document.querySelector('ytd-video-renderer a#thumbnail[href^="/watch"], yt-lockup-view-model a[href^="/watch"]')?.getAttribute("href"));
if (!firstWatch) check("P9.7 precondition: a watch link on the results page", false, { url: page.url() });
else {
  await page.locator(`ytd-video-renderer a#thumbnail[href="${firstWatch}"], yt-lockup-view-model a[href="${firstWatch}"]`).first().click();
  await page.waitForURL(/\/watch\?v=/, { timeout: 15000 }).catch(() => {});
  await page.waitForSelector("ytd-watch-flexy:not([hidden])", { timeout: 15000 }).catch(() => {});
  await sleep(2500);
  // Chrome for Testing gets the home page data in ~0.25 s, so the old page is gone before Errand marks it home.
  // Delay that response by 1.5 s (a slow network): YouTube itself keeps the watch page on screen meanwhile.
  await page.route(/\/youtubei\/v1\/browse/, async (route) => {
    await sleep(1500);
    await route.continue().catch(() => {});
  });
  await page.evaluate(() => {
    const log = (window.__erOverlap = { samples: 0, overlap: 0, heldWhileHome: 0, watchAfterUrl: 0, activeTrail: [] });
    const t0 = performance.now();
    let homeAt = null;
    let lastActive = null;
    const tick = () => {
      const now = performance.now();
      if (location.pathname === "/" && homeAt === null) homeAt = now;
      const watch = [...document.querySelectorAll("ytd-watch-flexy")].some((w) => w.getClientRects().length);
      const shown = Boolean(document.getElementById("er-intent")?.getClientRects().length);
      log.samples += 1;
      if (watch && location.pathname === "/") log.watchAfterUrl += 1;
      if (watch && document.documentElement.dataset.erPage === "home") log.heldWhileHome += 1;
      if (watch && shown) log.overlap += 1;
      if (watch) log.lastWatchAt = Math.round(now - t0);
      if (shown && homeAt !== null && log.firstShownAt === undefined) log.firstShownAt = Math.round(now - t0);
      const a = document.activeElement;
      const tag = a ? a.tagName.toLowerCase() + (a.id ? "#" + a.id : "") : "none";
      if (tag !== lastActive) log.activeTrail.push(`${Math.round(now - (homeAt ?? now))}:${tag}:${shown ? "S" : "-"}`), (lastActive = tag);
      if (now - t0 < 6000) setTimeout(tick, 16);
    };
    tick();
  });
  await page.locator("ytd-topbar-logo-renderer a#logo").first().click();
  await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 15000 }).catch(() => {});
  await sleep(6500);
  await page.unroute(/\/youtubei\/v1\/browse/);
  const o = await page.evaluate(() => window.__erOverlap);
  const settledOld = await page.evaluate(
    () => [...document.querySelectorAll("ytd-page-manager > *")].filter((p) => !p.matches('ytd-browse[page-subtype="home"]') && p.getClientRects().length).length,
  );
  const b7 = await box();
  check("P9.7 logo on a watch page → /: the question is never drawn over the old watch page, which Errand still treats as the watch page", o.samples > 100 && o.watchAfterUrl > 10 && o.heldWhileHome === 0 && o.overlap === 0, { ...o, url: page.url() });
  check("P9.7 the question shows within 0.4 s of the old page leaving, and the settled home has no old page left", o.firstShownAt - o.lastWatchAt < 400 && settledOld === 0, { lastWatchAt: o.lastWatchAt, firstShownAt: o.firstShownAt, settledOld });
  check("P9.7 …then it shows with the errand selected and focused", b7.shown && selected(b7, "swift actors"), { b7, watchAfterUrl: o.watchAfterUrl });
}

await finish(ctx, check);
save("P9-home-errand.json");
await context.close();
