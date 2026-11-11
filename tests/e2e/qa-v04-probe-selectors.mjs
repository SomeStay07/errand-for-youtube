// QA v0.4 helper: which navigation controls exist and are visible per page (for the churn script).
import { launch, consent, sleep, closeWelcome, QUERY } from "./harness.mjs";
const ctx = await launch({ name: "qa-v04-probe", extension: process.env.ARM !== "none" });
if (process.env.ARM !== "none") await closeWelcome(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
const probe = () => page.evaluate(() => {
  const sels = {
    searchInput: 'input[name="search_query"]', ytSearchbox: "yt-searchbox input, ytd-searchbox input", logo: "ytd-topbar-logo-renderer a#logo, a#logo",
    miniSubs: 'ytd-mini-guide-entry-renderer a[href="/feed/subscriptions"]', guideSubs: 'ytd-guide-entry-renderer a[href="/feed/subscriptions"]', guideBtn: "#guide-button button, yt-icon-button#guide-button, #guide-button",
    ownerAt: "ytd-watch-metadata #owner a[href^='/@']", ownerAny: "ytd-watch-metadata #owner a", channelName: "ytd-channel-name a", videosTab: 'yt-tab-shape[tab-title="Videos"]', tabShape: "yt-tab-shape",
    browseWatch: 'ytd-browse a[href^="/watch"]', searchWatch: 'ytd-search a#thumbnail[href^="/watch"]',
  };
  const out = { path: location.pathname, hScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  for (const [k, s] of Object.entries(sels)) {
    const all = [...document.querySelectorAll(s)];
    out[k] = `${all.length}/${all.filter((n) => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden").length}`;
  }
  out.ownerHref = document.querySelector("ytd-watch-metadata #owner a")?.getAttribute("href") ?? null;
  return out;
});
const W = Number(process.env.W || 1280);
await page.setViewportSize({ width: W, height: 900 });
for (const url of ["https://www.youtube.com/", `https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}`]) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await consent(page);
  await sleep(5000);
  console.log(JSON.stringify(await probe()));
}
const href = await page.evaluate(() => document.querySelector('ytd-search a#thumbnail[href^="/watch"]')?.getAttribute("href"));
await page.goto(`https://www.youtube.com${href}`, { waitUntil: "domcontentloaded" });
await sleep(6000);
console.log(JSON.stringify(await probe()));
const own = await page.evaluate(() => document.querySelector("ytd-watch-metadata #owner a")?.getAttribute("href"));
if (own) { await page.goto(`https://www.youtube.com${own}`, { waitUntil: "domcontentloaded" }); await sleep(5000); console.log(JSON.stringify(await probe())); }
await page.goto("https://www.youtube.com/feed/subscriptions", { waitUntil: "domcontentloaded" }); await sleep(4000); console.log(JSON.stringify(await probe()));
await ctx.context.close();
