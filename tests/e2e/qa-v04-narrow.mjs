// QA v0.4: narrow windows (800 / 1020 / 1100 / 1280) on the watch page, default and strict.
// Reveal button visible, clickable, placed right before #related and not over the player;
// comments button present; #related hidden; player width unchanged by strict (P12 never widens).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, closeWelcome, settingsApi, searchVideoUrls, OUT } from "./harness.mjs";

const WIDTHS = (process.env.WIDTHS || "800,1020,1100,1280").split(",").map(Number);
const { check, save } = reporter();
const ctx = await launch({ name: "qa-v04-narrow", width: 1280, height: 900 });
const { context } = ctx;
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const page = context.pages()[0] || (await context.newPage());
const [url] = await searchVideoUrls(page, undefined, 3);
const shots = [];
const geom = () => page.evaluate(() => {
  const vis = (n) => Boolean(n) && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";
  const flexy = document.querySelector("ytd-watch-flexy, ytd-watch-grid");
  const reveal = document.getElementById("er-reveal");
  const related = document.querySelector(":is(ytd-watch-flexy, ytd-watch-grid) #related");
  const player = document.getElementById("movie_player")?.getBoundingClientRect();
  const comments = document.querySelector("[id^='er-comments']");
  let clickable = null;
  let rect = null;
  if (reveal) {
    reveal.scrollIntoView({ block: "center" });
    const r = reveal.getBoundingClientRect();
    rect = { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
    const hit = r.height > 0 ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
    clickable = Boolean(hit && reveal.contains(hit));
    scrollTo(0, 0);
  }
  const p = player ? { x: Math.round(player.x), y: Math.round(player.y + scrollY), w: Math.round(player.width), h: Math.round(player.height) } : null;
  const overPlayer = rect && p ? rect.x < p.x + p.w && rect.x + rect.w > p.x && rect.y < p.y + p.h && rect.y + rect.h > p.y : null;
  return {
    vw: document.documentElement.clientWidth,
    twoColumns: flexy?.hasAttribute("is-two-columns_") ?? null,
    strict: document.documentElement.hasAttribute("data-er-strict"),
    reveal: reveal ? { visible: vis(reveal), clickable, beforeRelated: reveal.nextElementSibling === related, rect, overPlayer, overflowX: rect ? rect.x + rect.w > document.documentElement.clientWidth : null } : null,
    relatedAttached: Boolean(related),
    relatedVisible: vis(related) && related.getBoundingClientRect().height > 0,
    commentsButton: comments ? { visible: vis(comments) } : null,
    player: p,
    hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
});
const results = [];
for (const strict of [false, true]) {
  await set({ mode: strict ? "strict" : "relaxed" });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await consent(page);
    await until(geom, (g) => g.relatedAttached && (strict || g.reveal), 15000, 400);
    await sleep(2500);
    await page.evaluate(() => { const v = document.querySelector("video.html5-main-video"); if (v) { v.muted = true; v.pause(); } }).catch(() => {});
    const g = await geom();
    results.push({ width, strict, ...g });
    const shot = join(OUT, `qa-v04-narrow-${width}${strict ? "-strict" : ""}.png`);
    await page.screenshot({ path: shot });
    shots.push(shot);
    const label = `${strict ? "strict" : "default"} ${width}px (${g.twoColumns ? "two columns" : "one column"})`;
    if (!strict) {
      check(`N ${label}: reveal visible, clickable, right before #related, not over the player, no horizontal overflow`, g.reveal?.visible && g.reveal.clickable && g.reveal.beforeRelated && g.reveal.overPlayer === false && !g.reveal.overflowX && !g.hScroll, g);
      check(`N ${label}: #related hidden, comments button shown`, g.relatedAttached && !g.relatedVisible && g.commentsButton?.visible === true, g);
    } else {
      check(`N ${label}: no reveal or comments button, #related hidden, no horizontal overflow`, !g.reveal && !g.commentsButton?.visible && !g.relatedVisible && !g.hScroll, g);
      const d = results.find((r) => r.width === width && !r.strict);
      check(`N ${label}: player width same as default ±1 px (${d?.player?.w} → ${g.player?.w})`, d?.player && g.player && Math.abs(d.player.w - g.player.w) <= 1, { default: d?.player, strict: g.player });
    }
  }
}
await set({ mode: "relaxed" });
writeFileSync(join(OUT, "qa-v04-narrow-detail.json"), JSON.stringify(results, null, 2));
await finish(ctx, check);
save("qa-v04-narrow.json");
await context.close();
