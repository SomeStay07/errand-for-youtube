// QA v0.4 repro: a mix tab (autoplay switch left on by design) clears the autoplayOff flag
// that another tab set when Errand turned autoplay off. Then "Leave it to YouTube" restores nothing.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, closeWelcome, settingsApi, searchVideoUrls, OUT } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "qa-v04-apflag" });
const { context } = ctx;
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const MODES = await ctx.worker.evaluate(() => globalThis.ErrandLib.END_MODES);
const flag = () => ctx.worker.evaluate(() => chrome.storage.local.get("autoplayOff").then((d) => d.autoplayOff ?? null));
await ctx.worker.evaluate(() => {
  globalThis.__flagLog = [];
  chrome.storage.onChanged.addListener((c, a) => a === "local" && c.autoplayOff && globalThis.__flagLog.push({ t: Date.now(), v: c.autoplayOff.newValue ?? null }));
});
const seed = context.pages()[0] || (await context.newPage());
const urls = (await searchVideoUrls(seed, undefined, 6)).filter((u) => !u.includes("dQw4w9WgXcQ"));
await seed.close();
const toggle = (p) => p.evaluate(() => document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"] .ytp-autonav-toggle-button')?.getAttribute("aria-checked") ?? null).catch(() => null);
const mute = (p) => p.evaluate(() => { const v = document.querySelector("video.html5-main-video"); if (v) { v.muted = true; v.pause(); } }).catch(() => {});

const ARM = process.env.ARM || "mix";
// tab B first: a mix (Errand leaves autoplay on there) or, for the control arm, nothing
let mixTab = null;
let listUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ&start_radio=1";
if (ARM === "pl") {
  const finder = await context.newPage();
  await finder.goto("https://www.youtube.com/results?search_query=" + encodeURIComponent("swiftui tutorial playlist") + "&sp=EgIQAw%253D%253D", { waitUntil: "domcontentloaded" });
  await consent(finder);
  await finder.waitForSelector('a[href*="list=PL"]', { timeout: 20000 }).catch(() => {});
  const href = await finder.evaluate(() => [...document.querySelectorAll('a[href*="list=PL"]')].map((a) => a.getAttribute("href")).find((h) => h.startsWith("/watch")) ?? null);
  await finder.close();
  if (!href) {
    check("[pl] precondition: a list=PL playlist found", null, "no list=PL watch link in playlist search");
    await finish(ctx, check);
    save("qa-v04-apflag-pl.json");
    await context.close();
    process.exit();
  }
  listUrl = `https://www.youtube.com${href}`;
}
if (ARM === "mix" || ARM === "pl") {
  mixTab = await context.newPage();
  await mixTab.goto(listUrl, { waitUntil: "domcontentloaded" });
  await consent(mixTab);
  await until(() => toggle(mixTab), (v) => v !== null, 20000, 500);
  await sleep(2000);
  await mute(mixTab);
}
const mixBefore = mixTab ? { url: mixTab.url().slice(0, 100), toggle: await toggle(mixTab), buttonHidden: await mixTab.evaluate(() => /none/.test(document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"]')?.getAttribute("style") || "")), playlist: await mixTab.evaluate(() => document.documentElement.hasAttribute("data-er-playlist")) } : null;

const a = await context.newPage();
await a.goto(urls[0], { waitUntil: "domcontentloaded" });
await consent(a);
await until(() => toggle(a), (v) => v === "false", 20000, 300);
await mute(a);
const flagRightAfter = await flag();
await sleep(5000);
const flagLater = await flag();
const aOff = await toggle(a);
console.log(JSON.stringify({ ARM, mixBefore, aOff, flagRightAfter, flagLater, log: await ctx.worker.evaluate(() => globalThis.__flagLog) }));
check(`[${ARM}] Errand turned autoplay off in tab A and the autoplayOff flag survives 5 s`, aOff === "false" && flagLater === true, { mixBefore, aOff, flagRightAfter, flagLater });

await set({ ...MODES.youtube });
await sleep(3000);
const aAfter = await toggle(a);
const fresh = await context.newPage();
await fresh.goto(urls[1] || urls[0], { waitUntil: "domcontentloaded" });
await until(() => toggle(fresh), (v) => v !== null, 20000, 300);
await sleep(2500);
await mute(fresh);
const freshToggle = await toggle(fresh);
check(`[${ARM}] after "Leave it to YouTube": autoplay is back on in tab A and in a new watch tab`, aAfter === "true" && freshToggle === "true", { aAfter, freshToggle, flag: await flag(), log: await ctx.worker.evaluate(() => globalThis.__flagLog) });
writeFileSync(join(OUT, `qa-v04-apflag-${ARM}-detail.json`), JSON.stringify({ mixBefore, aOff, flagRightAfter, flagLater, aAfter, freshToggle }, null, 2));
await finish(ctx, check);
save(`qa-v04-apflag-${ARM}.json`);
await context.close();
