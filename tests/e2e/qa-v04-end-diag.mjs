// QA v0.4 diagnostic: why smoke's "end: prompt visible" fails. Same path as smoke (search → first result),
// seek to the end, record video state, ended events and #er-end.
import { launch, consent, sleep, closeWelcome, QUERY } from "./harness.mjs";
const ctx = await launch({ name: "qa-v04-end-diag" });
await closeWelcome(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
await ctx.worker.evaluate((q) => chrome.storage.local.set({ intent: { text: q, ts: Date.now() } }), QUERY);
await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}`, { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"], yt-lockup-view-model a[href^="/watch"]', { timeout: 20000 });
await page.locator('ytd-video-renderer a#thumbnail[href^="/watch"], yt-lockup-view-model a[href^="/watch"]').first().click();
await page.waitForURL(/watch/);
await sleep(6000);
await page.evaluate(() => {
  window.__ev = [];
  const v = document.querySelector("video.html5-main-video");
  for (const e of ["ended", "pause", "play", "waiting", "stalled", "seeked", "emptied"]) v.addEventListener(e, () => window.__ev.push([e, Math.round(v.currentTime * 10) / 10, Date.now() % 100000]));
  v.muted = true; v.currentTime = Math.max(0, v.duration - 2); v.play();
});
for (let i = 0; i < 8; i++) {
  await sleep(3000);
  console.log(JSON.stringify(await page.evaluate(() => { const v = document.querySelector("video.html5-main-video"); const p = document.getElementById("movie_player"); return { url: location.pathname + location.search.slice(0, 20), t: v?.currentTime, d: v?.duration, ended: v?.ended, paused: v?.paused, rs: v?.readyState, ad: p?.classList.contains("ad-showing"), playerState: p?.getPlayerState?.(), erEnd: Boolean(document.getElementById("er-end")), ev: window.__ev }; })));
}
await page.screenshot({ path: `${process.env.OUT}/qa-v04-end-diag.png` });
console.log("errors", JSON.stringify(ctx.errors));
await ctx.context.close();
