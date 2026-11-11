// QA v0.4: switch "When a video ends" from "youtube" to "ask" while a watch tab is open (no navigation),
// then let the video end. Expect: no next video starts, the end prompt shows.
// Uses a video Chrome for Testing plays (dQw4w9WgXcQ); NOT TESTABLE if it doesn't play.
import { launch, reporter, consent, sleep, until, finish, closeWelcome, settingsApi } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "qa-v04-ask-open" });
const { context } = ctx;
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const MODES = await ctx.worker.evaluate(() => globalThis.ErrandLib.END_MODES);
await set({ ...MODES.youtube });
const page = context.pages()[0] || (await context.newPage());
const URL0 = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
await page.goto(URL0, { waitUntil: "domcontentloaded" });
await consent(page);
const toggle = () => page.evaluate(() => document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"] .ytp-autonav-toggle-button')?.getAttribute("aria-checked") ?? null);
const { value: playable } = await until(() => page.evaluate(() => Number.isFinite(document.querySelector("video.html5-main-video")?.duration)), Boolean, 20000, 500);
await until(toggle, (v) => v !== null, 10000, 300);
const before = await toggle();
if (!playable || before !== "true") {
  check("precondition: video plays and YouTube's autoplay is on under youtube mode", null, { playable, before });
} else {
  await set({ ...MODES.ask });
  await sleep(2000);
  const afterSwitch = { toggle: await toggle(), noAutoplay: await page.evaluate(() => document.documentElement.hasAttribute("data-er-no-autoplay")), off: await page.evaluate(() => document.documentElement.hasAttribute("data-er-autoplay-off")) };
  await page.evaluate(() => { const v = document.querySelector("video.html5-main-video"); v.muted = true; v.currentTime = Math.max(0, v.duration - 3); v.play(); });
  const { value: ended } = await until(() => page.evaluate(() => ({ ended: document.querySelector("video.html5-main-video")?.ended, url: location.href, prompt: Boolean(document.getElementById("er-end")?.getClientRects().length) })), (s) => s.ended || s.prompt || !s.url.includes("dQw4w9WgXcQ"), 30000, 250);
  await sleep(12000);
  const after = await page.evaluate(() => ({ url: location.href, prompt: Boolean(document.getElementById("er-end")?.getClientRects().length), text: document.querySelector("#er-end p")?.textContent ?? null, countdownVisible: [...document.querySelectorAll(".ytp-autonav-endscreen-countdown-overlay")].some((n) => n.getClientRects().length && getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility !== "hidden") }));
  await page.screenshot({ path: `${process.env.OUT || "."}/qa-v04-ask-open-tab.png` });
  console.log(JSON.stringify({ before, afterSwitch, ended, after }));
  check("A1 youtube → ask in an open tab, video ends: stays on the same video and the end prompt shows", after.url.includes("dQw4w9WgXcQ") && after.prompt && !after.countdownVisible, { before, afterSwitch, ended, after });
}
await finish(ctx, check);
save("qa-v04-ask-open-tab.json");
await context.close();
