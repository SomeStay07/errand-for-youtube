// QA v0.4 stress: fast end-mode switching between "ask" and "youtube" with two watch tabs open.
// Watches YouTube's autoplay switch in both tabs (aria-checked transitions) and the autoplayOff flag
// in storage, looking for the switch being toggled back and forth.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, closeWelcome, settingsApi, searchVideoUrls, OUT } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "qa-v04-endmode" });
const { context } = ctx;
await closeWelcome(ctx);
const { set, get } = settingsApi(ctx);
const MODES = await ctx.worker.evaluate(() => globalThis.ErrandLib.END_MODES);
const mode = (m) => set({ ...MODES[m] });

const seed = context.pages()[0] || (await context.newPage());
const found = await searchVideoUrls(seed, undefined, 6);
const urls = ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", found.find((u) => !u.includes("dQw4w9WgXcQ")) || found[0]];
await seed.close();

await ctx.worker.evaluate(() => {
  globalThis.__flagLog = [];
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === "local" && c.autoplayOff) globalThis.__flagLog.push({ t: Date.now(), v: c.autoplayOff.newValue ?? null });
  });
});

const tabs = [];
for (const url of urls) {
  const p = await context.newPage();
  await p.addInitScript(() => {
    window.__ap = [];
    window.__apClicks = 0;
    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest('button[data-tooltip-target-id="ytp-autonav-toggle-button"]')) window.__apClicks += 1;
    }, true);
    const hook = () => {
      const t = document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"] .ytp-autonav-toggle-button');
      if (!t) return setTimeout(hook, 300);
      window.__ap.push({ t: Date.now(), v: t.getAttribute("aria-checked") });
      new MutationObserver(() => {
        const v = t.getAttribute("aria-checked");
        if (window.__ap.at(-1)?.v !== v) window.__ap.push({ t: Date.now(), v });
      }).observe(t, { attributes: true, attributeFilter: ["aria-checked"] });
    };
    hook();
  });
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await consent(p);
  tabs.push(p);
}
const state = (p) => p.evaluate(() => ({
  checked: document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"] .ytp-autonav-toggle-button')?.getAttribute("aria-checked") ?? null,
  buttonShown: (() => { const b = document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"]'); return Boolean(b) && !/none/.test(b.getAttribute("style") || ""); })(),
  offAttr: document.documentElement.hasAttribute("data-er-autoplay-off"),
  noAutoplay: document.documentElement.hasAttribute("data-er-no-autoplay"),
  transitions: window.__ap.length,
  clicks: window.__apClicks,
  log: window.__ap.slice(-6),
})).catch((e) => ({ error: String(e).slice(0, 120) }));
const pauseVideos = () => Promise.all(tabs.map((p) => p.evaluate(() => { const v = document.querySelector("video.html5-main-video"); if (v) { v.muted = true; v.pause(); } }).catch(() => {})));
const flag = () => ctx.worker.evaluate(() => chrome.storage.local.get("autoplayOff").then((d) => d.autoplayOff ?? null));
const flagLog = () => ctx.worker.evaluate(() => globalThis.__flagLog);

const { value: ready } = await until(() => Promise.all(tabs.map(state)), (s) => s.every((x) => x.checked !== null && x.buttonShown), 25000, 500);
await sleep(2000);
await pauseVideos();
const start = await Promise.all(tabs.map(state));
console.log("start", JSON.stringify(start), "flag", await flag());
if (!ready.every((x) => x.checked !== null)) {
  check("precondition: autoplay switch rendered in both watch tabs", null, ready);
  await finish(ctx, check);
  save("qa-v04-endmode-churn.json");
  await context.close();
  process.exit();
}
check("E0 ask (default): both tabs show autoplay off after load", start.every((s) => s.checked === "false"), { start, flag: await flag() });

await mode("youtube");
const { value: afterYt } = await until(() => Promise.all(tabs.map(state)), (s) => s.every((x) => x.checked === "true"), 6000, 200);
await sleep(1500);
const ytStable = await Promise.all(tabs.map(state));
check("E1 switch to youtube: both tabs' autoplay switch restored to on, flag cleared", ytStable.every((s) => s.checked === "true") && (await flag()) === null, { ytStable, flag: await flag() });

await mode("ask");
await sleep(2500);
const askOpen = await Promise.all(tabs.map(state));
console.log("ask in open tabs (no navigation)", JSON.stringify(askOpen));

// fast churn
const before = await Promise.all(tabs.map(state));
const t0 = Date.now();
const FLIPS = 30;
for (let i = 0; i < FLIPS; i++) {
  await mode(i % 2 ? "ask" : "youtube");
  await sleep(120 + (i % 3) * 90);
}
await mode("youtube");
const churnEnd = Date.now();
await sleep(4000);
const mid = await Promise.all(tabs.map(state));
await sleep(10000);
const settled = await Promise.all(tabs.map(state));
const lateFlips = settled.map((s, i) => s.transitions - mid[i].transitions);
const churnTransitions = mid.map((s, i) => s.transitions - before[i].transitions);
const fl = await flagLog();
check(`E2 after ${FLIPS} fast switches ending on youtube: no back-and-forth after settling (transitions in last 10 s: ${lateFlips.join("/")})`, lateFlips.every((n) => n === 0), { settled, lateFlips });
check(`E3 during churn each tab's switch toggled at most 2 times (got ${churnTransitions.join("/")})`, churnTransitions.every((n) => n <= 2), { churnTransitions, mid });
check("E4 ends on youtube: switches on in both tabs", settled.every((s) => s.checked === "true"), settled);
check(`E5 autoplayOff flag writes during churn bounded (${fl.filter((x) => x.t >= t0).length} writes)`, fl.filter((x) => x.t >= t0).length <= 6, fl);

// end on ask, then in-app navigation to another video: switch turned off again
await mode("ask");
await sleep(1500);
for (const p of tabs) {
  const link = p.locator('#secondary a#thumbnail[href^="/watch"], ytd-watch-next-secondary-results-renderer a[href^="/watch"], yt-lockup-view-model a[href^="/watch"]').first();
  const target = await link.getAttribute("href").catch(() => null);
  if (target) await p.evaluate((h) => { const a = document.createElement("a"); a.href = h; document.querySelector("ytd-app").append(a); a.click(); }, target).catch(() => {});
}
await sleep(6000);
await pauseVideos();
const afterNav = await Promise.all(tabs.map(state));
check("E6 ask + in-app navigation: both tabs' switch off again, flag set", afterNav.every((s) => s.checked === "false") && (await flag()) === true, { afterNav, flag: await flag(), urls: tabs.map((p) => p.url()) });

await mode("youtube");
await sleep(3000);
const back = await Promise.all(tabs.map(state));
await sleep(8000);
const back2 = await Promise.all(tabs.map(state));
check("E7 youtube again after the navigation: switches on, stable for 8 s", back2.every((s) => s.checked === "true") && back2.every((s, i) => s.transitions === back[i].transitions), { back, back2, flag: await flag() });

writeFileSync(join(OUT, "qa-v04-endmode-detail.json"), JSON.stringify({ start, ytStable, askOpen, mid, settled, fl, afterNav, back2, churnMs: churnEnd - t0, settings: await get() }, null, 2));
await finish(ctx, check);
save("qa-v04-endmode-churn.json");
await context.close();
