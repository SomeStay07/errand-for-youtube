// data-er-page follows the page YouTube shows, not the URL (content.js sync / lib.js shownPage).
// YouTube changes the URL at the click and the page when its data arrives (live 2026-11-11: up to ~2 s apart, both
// ways). Chrome for Testing gets the data in ~0.25 s, so each step delays YouTube's data request by 1.5 s with
// page.route: YouTube itself then keeps the old page on screen, as on a slow network.
// The reference is independent of the code under test: geometry for every page but home (Errand hides the home
// feed, so home has no box), and ytd-browse[page-subtype=home]:not([hidden]) for home.
import { launch, reporter, consent, sleep, closeWelcome, finish } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "v04-shown-page" });
const { context } = ctx;
await closeWelcome(ctx);
const page = context.pages()[0] || (await context.newPage());
const DELAY_MS = 1500;
const MAX_LAG_FRAMES = 3;

await ctx.worker.evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() } }));

async function sampler() {
  await page.evaluate(() => {
    if (window.__erShown) return;
    const TAGS = { "YTD-WATCH-FLEXY": "watch", "YTD-WATCH-GRID": "watch", "YTD-SEARCH": "search" };
    const BROWSE = { subscriptions: "subs", channels: "channel", playlist: "playlist", history: "library", you: "library" };
    const typeOf = (node) => (node.tagName === "YTD-BROWSE" ? BROWSE[node.getAttribute("page-subtype")] : TAGS[node.tagName]) || "unknown";
    const reference = () => {
      const kids = [...(document.querySelector("ytd-page-manager")?.children || [])];
      const boxed = kids.filter((k) => !(k.tagName === "YTD-BROWSE" && k.getAttribute("page-subtype") === "home") && k.getClientRects().length > 0 && k.getBoundingClientRect().height > 0);
      const home = Boolean(document.querySelector('ytd-page-manager > ytd-browse[page-subtype="home"]:not([hidden])'));
      if (boxed.length === 1 && !home) return typeOf(boxed[0]);
      if (boxed.length === 0 && home) return "home";
      return null;
    };
    const state = (window.__erShown = { frames: [], step: null });
    const visible = (id) => Boolean(document.getElementById(id)?.getClientRects().length);
    const tick = () => {
      if (state.step) {
        const pill = document.getElementById("er-pill");
        const flexy = document.querySelector("ytd-watch-flexy:not([hidden])");
        state.frames.push({
          t: Math.round(performance.now() - state.step.at),
          ref: reference(),
          page: document.documentElement.dataset.erPage,
          src: document.documentElement.dataset.erPageSrc,
          question: visible("er-intent"),
          pillRight: pill?.getClientRects().length ? pill.getBoundingClientRect().left > innerWidth / 2 : null,
          reveal: Boolean(document.getElementById("er-reveal")),
          revealed: document.documentElement.hasAttribute("data-er-reveal"),
          video: flexy?.getAttribute("video-id") || null,
          url: location.pathname,
        });
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}

const begin = (label) => page.evaluate((l) => Object.assign(window.__erShown, { frames: [], step: { label: l, at: performance.now() } }), label);
const frames = () => page.evaluate(() => window.__erShown.frames);

function lagRuns(list) {
  let run = 0;
  let worst = 0;
  for (const f of list) {
    run = f.ref !== null && f.page !== f.ref ? run + 1 : 0;
    worst = Math.max(worst, run);
  }
  return worst;
}

async function step(label, endpoint, act, { from, to, leavingWatch = false, delay = DELAY_MS } = {}) {
  await page.route(endpoint, async (route) => {
    await sleep(delay);
    await route.continue().catch(() => {});
  });
  await begin(label);
  const startVideo = await page.evaluate(() => document.querySelector("ytd-watch-flexy:not([hidden])")?.getAttribute("video-id") || null);
  await act();
  await sleep(delay + 3500);
  await page.unroute(endpoint);
  const list = await frames();
  const held = list.filter((f) => f.ref === from && (from !== "watch" || !startVideo || f.video === startVideo)).length;
  const worst = lagRuns(list);
  const end = list.at(-1) || {};
  check(`${label}: YouTube kept the old page while the URL had changed (precondition)`, held > 10 ? true : null, { held, startVideo });
  check(`${label}: data-er-page = the page on screen (lag ≤ ${MAX_LAG_FRAMES} frames)`, worst <= MAX_LAG_FRAMES && end.page === to && end.ref === to, { worst, end, sample: list.filter((f, i) => i % 15 === 0).slice(0, 12) });
  check(`${label}: the question is shown only while home is on screen`, list.every((f) => !f.question || f.ref === "home" || f.ref === null), { bad: list.filter((f) => f.question && f.ref && f.ref !== "home").slice(0, 3) });
  const pillWrong = list.filter((f, i) => f.pillRight !== null && f.ref && f.ref !== "home" && f.pillRight !== (f.ref === "watch") && list.slice(Math.max(0, i - MAX_LAG_FRAMES), i).every((g) => g.ref === f.ref));
  check(`${label}: the pill sits on the side of the page on screen`, pillWrong.length === 0, { bad: pillWrong.slice(0, 3) });
  if (leavingWatch) {
    const oldVideo = list.filter((f) => f.ref === "watch" && f.video === startVideo);
    check(`${label}: the old video keeps its "Show recommendations" state while still on screen`, oldVideo.length > 10 && oldVideo.every((f) => f.reveal || f.revealed), { frames: oldVideo.length, bad: oldVideo.filter((f) => !f.reveal && !f.revealed).slice(0, 3) });
  }
  const untrusted = await page.evaluate(() => document.documentElement.hasAttribute("data-er-pages-untrusted"));
  check(`${label}: settled page read from the screen (data-er-page-src=dom), tab still trusts YouTube's pages`, end.src === "dom" && !untrusted, { end, untrusted });
  return list;
}

await page.goto("https://www.youtube.com/results?search_query=rust+ownership", { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector("ytd-video-renderer a#video-title", { timeout: 20000 });
await sleep(2000);
await sampler();
const ids = await page.evaluate(() => [...new Set([...document.querySelectorAll("ytd-video-renderer a#video-title")].map((a) => new URL(a.href).searchParams.get("v")).filter(Boolean))].slice(0, 3));

await step("results → watch", /\/youtubei\/v1\/next/, () => page.locator("ytd-video-renderer a#video-title").first().click(), { from: "search", to: "watch" });
await page.waitForSelector("#er-reveal", { timeout: 15000 }).catch(() => {});
await step(
  "watch A → watch B",
  /\/youtubei\/v1\/next/,
  () =>
    page.evaluate((v) => {
      document.querySelector("ytd-app").fire("yt-navigate", { endpoint: { commandMetadata: { webCommandMetadata: { url: `/watch?v=${v}`, webPageType: "WEB_PAGE_TYPE_WATCH", rootVe: 3832 } }, watchEndpoint: { videoId: v } } });
    }, ids[1]),
  { from: "watch", to: "watch", leavingWatch: true },
);
await page.waitForSelector("#er-reveal", { timeout: 15000 }).catch(() => {});
await step("watch → home (logo)", /\/youtubei\/v1\/browse/, () => page.locator("ytd-topbar-logo-renderer a#logo").first().click(), { from: "watch", to: "home", leavingWatch: true });
const home = await page.evaluate(() => ({ focused: document.activeElement === document.querySelector("#er-intent input"), shown: Boolean(document.getElementById("er-intent")?.getClientRects().length) }));
check("watch → home: the question is shown and focused once home is on screen", home.shown && home.focused, home);
await step(
  "home → results (search box)",
  /\/youtubei\/v1\/search/,
  async () => {
    const box = page.locator('input[name="search_query"]').first();
    await box.click();
    await box.fill("swift actors");
    await page.keyboard.press("Enter");
  },
  { from: "home", to: "search" },
);
await step("results → back to home", /\/youtubei\/v1\/browse/, () => page.goBack(), { from: "search", to: "home" });
await step("home → forward to results", /\/youtubei\/v1\/search/, () => page.goForward(), { from: "home", to: "search" });

// Slower than SETTLE_MS (3 s): one slow navigation must not switch the tab to URL timing for good.
await page.waitForSelector("ytd-search ytd-video-renderer a#video-title", { timeout: 15000 }).catch(() => {});
await step("results → watch, data 3.5 s late", /\/youtubei\/v1\/next/, () => page.locator("ytd-video-renderer a#video-title").nth(2).click(), { from: "search", to: "watch", delay: 3500 });
await step("watch → home, data 3.5 s late", /\/youtubei\/v1\/browse/, () => page.locator("ytd-topbar-logo-renderer a#logo").first().click(), { from: "watch", to: "home", delay: 3500, leavingWatch: true });

await finish(ctx, check);
save("shown-page.json");
await context.close();
