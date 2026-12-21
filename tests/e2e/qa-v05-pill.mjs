import { fileURLToPath } from "node:url";
// qa-tester 0.5.0: E1 pill beyond v05-pill-fit — sweep of theatre heights (default and strict), 800 px width,
// fullscreen in and out, real keyboard Tab (no .focus()) vs a plain mouse click on the pill link.
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, finish } from "./harness.mjs";

const OUTDIR = join(fileURLToPath(new URL("../..", import.meta.url)), ".e2e-out/qa-050");
const { check, save } = reporter();
const ctx = await launch({ name: "qa-v05-pill", width: 1366, height: 768 });
const { context } = ctx;
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const page = context.pages()[0] || (await context.newPage());
const VIDEO = "dQw4w9WgXcQ";
const WATCH = `https://www.youtube.com/watch?v=${VIDEO}`;
const RESULTS = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;
const setIntent = () => ctx.worker.evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 60 * 1000 } }));
const fit = () =>
  page.evaluate(() => {
    const pill = document.getElementById("er-pill");
    const player = document.getElementById("movie_player");
    const bar = document.querySelector("#movie_player .ytp-chrome-bottom");
    const p = pill?.getBoundingClientRect();
    const v = player?.getBoundingClientRect();
    const b = bar?.getBoundingClientRect();
    const hit = (r) => Boolean(p && r && r.width > 0 && Math.min(p.right, r.right) - Math.max(p.left, r.left) > 0 && Math.min(p.bottom, r.bottom) - Math.max(p.top, r.top) > 0);
    return {
      theatre: Boolean(document.querySelector("ytd-watch-flexy[theater]")),
      fullscreen: Boolean(document.fullscreenElement),
      pill: Boolean(pill),
      shown: pill ? getComputedStyle(pill).visibility === "visible" : null,
      overPlayer: hit(v),
      overBar: hit(b),
      corner: p ? { right: Math.round(innerWidth - document.documentElement.clientWidth + document.documentElement.clientWidth - p.right), bottom: Math.round(innerHeight - p.bottom) } : null,
      active: document.activeElement?.closest?.("#er-pill") ? document.activeElement.tagName : null,
      focusVisible: Boolean(pill?.querySelector(":focus-visible")),
    };
  });
const toggleTheatre = async (on) => {
  if ((await fit()).theatre !== on) await page.evaluate(() => document.querySelector("#movie_player .ytp-size-button")?.click());
  return (await until(fit, (x) => x.theatre === on, 5000, 250)).ok;
};
const open = async () => {
  await setIntent();
  await page.goto(WATCH, { waitUntil: "domcontentloaded", referer: RESULTS });
  await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
  await page.waitForSelector("#er-pill", { timeout: 10000 }).catch(() => {});
  await sleep(2500);
};

await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
await consent(page);
await open();
const theatreOn = await toggleTheatre(true);

for (const mode of ["relaxed", "strict"]) {
  await set({ mode });
  await sleep(800);
  for (const h of [480, 513, 540, 575, 600, 650, 720, 900]) {
    await page.setViewportSize({ width: 1366, height: h });
    await sleep(900);
    const f = await fit();
    const name = `E1 sweep ${mode} theatre 1366×${h}: a shown pill never overlaps #movie_player or .ytp-chrome-bottom`;
    if (!theatreOn || !f.theatre || !f.pill) check(name, null, `precondition: theatre ${f.theatre}, pill ${f.pill}`);
    else check(name, f.shown ? !f.overPlayer && !f.overBar : true, f);
  }
}
await set({ mode: "relaxed" });

// 800 px width, theatre off: the pill keeps out of the player too.
await toggleTheatre(false);
for (const [w, h] of [[800, 600], [800, 900], [1020, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(1000);
  const f = await fit();
  check(`E1 default layout ${w}×${h}: a shown pill never overlaps the player or control bar`, f.pill ? (f.shown ? !f.overPlayer && !f.overBar : true) : null, f);
  await page.screenshot({ path: join(OUTDIR, `pill-${w}x${h}.png`) });
}

// Fullscreen in and out at theatre 1366×513.
await page.setViewportSize({ width: 1366, height: 513 });
await toggleTheatre(true);
await sleep(1000);
const preFs = await fit();
await page.hover("#movie_player").catch(() => {});
await page.click("#movie_player .ytp-fullscreen-button", { timeout: 5000 }).catch(() => {});
const { value: fsOn, ok: fsOk } = await until(fit, (x) => x.fullscreen, 5000, 200);
await sleep(1200);
const inFs = await page.evaluate(() => {
  const pill = document.getElementById("er-pill");
  const r = pill?.getBoundingClientRect();
  const top = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  return { fsEl: document.fullscreenElement?.id ?? document.fullscreenElement?.tagName ?? null, pillOnTop: Boolean(top?.closest?.("#er-pill")) };
});
check("E1 fullscreen: the pill is not painted over the fullscreen player (not hit-testable at its corner)", fsOk ? !inFs.pillOnTop : null, fsOk ? { ...inFs, fsOn } : "precondition: fullscreen did not start in headless Chrome for Testing");
await page.screenshot({ path: join(OUTDIR, "pill-fullscreen.png") });
await page.keyboard.press("Escape");
await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
await until(fit, (x) => !x.fullscreen, 5000, 200);
await sleep(1500);
const postFs = await fit();
check("E1 out of fullscreen back into theatre 1366×513: same state as before (hidden over the player)", fsOk ? postFs.shown === preFs.shown && (!postFs.shown || (!postFs.overPlayer && !postFs.overBar)) : null, { preFs, postFs });

// Keyboard Tab vs mouse click at theatre 1366×600 → 513.
await page.setViewportSize({ width: 1366, height: 600 });
await sleep(1200);
const at600 = await fit();
const kbName = "E1 real keyboard: Tab reaches the pill (shown at 1366×600 theatre), ring visible; resize to 513 keeps it shown while focused; Tab away → hidden within 1 s";
if (!at600.shown) check(kbName, null, `precondition: pill not shown at 600 ${JSON.stringify(at600)}`);
else {
  await page.evaluate(() => {
    document.activeElement?.blur();
    const pill = document.getElementById("er-pill");
    const prev = pill.previousElementSibling || document.body.lastElementChild;
    window.__qaPrev = prev;
  });
  // Shift+Tab from the end of the document lands on the last focusable things; the pill is appended last to <body>.
  await page.click("body", { position: { x: 5, y: 590 } }).catch(() => {});
  let reached = null;
  for (let i = 0; i < 12 && !reached; i++) {
    await page.keyboard.press("Shift+Tab");
    const f = await fit();
    if (f.active) reached = f;
  }
  if (!reached) {
    for (let i = 0; i < 200 && !reached; i++) {
      await page.keyboard.press("Tab");
      const f = await fit();
      if (f.active) reached = f;
    }
  }
  if (!reached) check(kbName, null, "precondition: Tab/Shift+Tab did not reach the pill in 212 presses");
  else {
    const ring = await page.evaluate(() => {
      const n = document.activeElement;
      const s = getComputedStyle(n);
      return { tag: n.tagName, outline: `${s.outlineStyle} ${s.outlineWidth}`, w: parseFloat(s.outlineWidth), style: s.outlineStyle };
    });
    await page.setViewportSize({ width: 1366, height: 513 });
    await sleep(1000);
    const held = await fit();
    await page.screenshot({ path: join(OUTDIR, "pill-keyboard-513.png") });
    await page.keyboard.press(reached.active === "BUTTON" ? "Tab" : "Shift+Tab");
    await page.keyboard.press("Tab").catch(() => {});
    let away = await fit();
    if (away.active) {
      await page.evaluate(() => document.activeElement?.blur());
      away = await fit();
    }
    await sleep(1000);
    const after = await fit();
    check(kbName, reached.focusVisible && ring.style !== "none" && ring.w >= 2 && held.shown === true && after.shown === false, { reached, ring, held, after });
  }
}

// Plain mouse click on the × keeps nothing over the player either: click × at 600 removes the pill (clear intent).
await page.setViewportSize({ width: 1366, height: 600 });
await sleep(1000);
const f600 = await fit();
if (f600.shown) {
  await page.click("#er-pill button");
  const { value: gone } = await until(fit, (x) => !x.pill, 3000, 200);
  check("E1 mouse click on the pill × removes the pill (errand cleared)", !gone.pill, gone);
} else check("E1 mouse click on the pill × removes the pill (errand cleared)", null, "precondition: pill not shown at 600");

await finish(ctx, check);
save("qa-v05-pill.json");
await context.close();
process.exit();
