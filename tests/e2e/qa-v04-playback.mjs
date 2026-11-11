// qa-tester: v0.4 playback QA in Chrome for Testing (notes/release/0.4.0/live-after-build.md items 1–8).
// Real playback where YouTube serves it; never bypasses the bot check. Muted. The test (never the extension)
// seeks the <video> near its end to reach "ended" quickly.
// Env: EXT (build), OUT, SECTIONS=end,upgrade,lists,f3,pill,n1,strict, EXT030 (0.3.0 files for "upgrade").
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, storage, finish, messages, healthOf, OUT, EXT } from "./harness.mjs";

const { check, save } = reporter();
const SECTIONS = (process.env.SECTIONS || "end,upgrade,lists,f3,pill,n1,strict").split(",");
const SHORT = process.env.SHORT || "jNQXAC9IVRw";
const ALT = (process.env.ALT || "dQw4w9WgXcQ,9bZkp7q19f0,aqz-KE-bpKQ").split(",");
const W = (id) => `https://www.youtube.com/watch?v=${id}`;
const { msg } = messages("en");
const DATA = {};
const note = (key, value) => {
  DATA[key] = value;
  console.log(`  · ${key}: ${JSON.stringify(value).slice(0, 600)}`);
};
const shot = async (page, name) => {
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path }).catch(() => {});
  return path;
};
const saveAll = () => {
  const tag = SECTIONS.join("-");
  save(`playback-${tag}.json`);
  writeFileSync(join(OUT, `playback-data-${tag}.json`), JSON.stringify(DATA, null, 2));
};
const safe = (page, fn, arg) => page.evaluate(fn, arg).catch(() => null);
const AUTOPLAY = 'button[data-tooltip-target-id="ytp-autonav-toggle-button"]';

async function openWatch(page, url, opts = {}) {
  await page.goto(url, { waitUntil: "domcontentloaded", ...opts });
  return waitPlayable(page);
}

async function waitPlayable(page, ms = 60000) {
  await consent(page);
  const r = await until(
    () =>
      safe(page, () => {
        const v = document.querySelector("video.html5-main-video");
        const p = document.getElementById("movie_player");
        if (v) v.muted = true;
        const err = document.querySelector(".ytp-error, yt-playability-error-supported-renderers");
        return { d: v?.duration ?? null, t: v?.currentTime ?? null, ad: p?.classList.contains("ad-showing") ?? null, bot: Boolean(err && err.getClientRects().length), errText: err && err.getClientRects().length ? (err.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80) : null };
      }),
    (x) => x && ((Number.isFinite(x.d) && x.d > 0 && x.ad === false && x.t > 0.3) || x.bot),
    ms,
    500,
  );
  await sleep(1500);
  return { playable: Boolean(r.ok && !r.value?.bot), ...(r.value || {}), waitMs: r.ms };
}

const autoplay = (page) =>
  safe(page, (sel) => ({
    checked: document.querySelector(`${sel} .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null,
    offAttr: document.documentElement.hasAttribute("data-er-autoplay-off"),
    playlistAttr: document.documentElement.hasAttribute("data-er-playlist"),
  }), AUTOPLAY);

async function playToEnd(page, lead = 1.5) {
  await safe(page, (l) => {
    const v = document.querySelector("video.html5-main-video");
    v.muted = true;
    v.currentTime = Math.max(0, v.duration - l);
    v.play().catch(() => {});
  }, lead);
  const r = await until(
    () => safe(page, () => {
      const v = document.querySelector("video.html5-main-video");
      return { ended: v?.ended ?? null, t: v?.currentTime ?? null, d: v?.duration ?? null, ad: document.getElementById("movie_player")?.classList.contains("ad-showing") ?? null };
    }),
    (x) => x && (x.ended || x.ad),
    25000,
    200,
  );
  return { ...(r.value || {}), ok: Boolean(r.value?.ended) };
}

async function afterEnd(page, startId, ms = 15000) {
  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await safe(page, () => {
      const vis = (sel) => [...document.querySelectorAll(sel)].some((n) => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden" && getComputedStyle(n).display !== "none" && Number(getComputedStyle(n).opacity) > 0);
      const v = document.querySelector("video.html5-main-video");
      const u = new URL(location.href);
      return { id: u.searchParams.get("v"), list: u.searchParams.get("list"), end: Boolean(document.getElementById("er-end")), countdown: vis(".ytp-autonav-endscreen-countdown-overlay"), t: v ? Math.round(v.currentTime * 10) / 10 : null, paused: v?.paused ?? null };
    });
    samples.push({ at: Date.now() - t0, ...(s || { nav: true }) });
    await sleep(500);
  }
  const moved = samples.find((s) => s.id && s.id !== startId);
  return { moved: moved ? { id: moved.id, list: moved.list, afterMs: moved.at } : null, endEver: samples.some((s) => s.end), endAtLast: Boolean(samples.at(-1)?.end), countdownEver: samples.some((s) => s.countdown), last: samples.at(-1), samples: samples.length };
}

const endInfo = (page) =>
  safe(page, () => {
    const e = document.getElementById("er-end");
    const player = document.getElementById("movie_player");
    const bar = player?.querySelector(".ytp-chrome-bottom");
    const r = (n) => {
      if (!n) return null;
      const b = n.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top * 10) / 10, bottom: Math.round(b.bottom * 10) / 10 };
    };
    const hit = (sel) => {
      const n = player?.querySelector(sel);
      if (!n) return "missing";
      const b = n.getBoundingClientRect();
      if (!b.width || !b.height) return "zero-size";
      const h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (!h) return "none";
      if (n.contains(h) || h.contains(n)) return "self";
      if (h.closest("#er-end")) return "er-end";
      if (h.closest("#er-pill")) return "er-pill";
      return `${h.tagName.toLowerCase()}.${String(h.className).slice(0, 40)}`;
    };
    const pr = e?.getBoundingClientRect();
    const br = bar?.getBoundingClientRect();
    return {
      shown: Boolean(e && e.getClientRects().length),
      text: e?.querySelector("p")?.textContent ?? null,
      buttons: e ? [...e.querySelectorAll("button")].map((b) => b.textContent) : [],
      prompt: r(e),
      bar: r(bar),
      player: r(player),
      gapBarTopMinusPromptBottom: pr && br ? Math.round((br.top - pr.bottom) * 10) / 10 : null,
      barOpacity: bar ? getComputedStyle(bar).opacity : null,
      autohide: player?.classList.contains("ytp-autohide") ?? null,
      variable: e?.style.getPropertyValue("--er-end-bottom") || null,
      hits: { play: hit(".ytp-play-button"), progress: hit(".ytp-progress-bar"), mute: hit(".ytp-mute-button"), fullscreen: hit(".ytp-fullscreen-button") },
      theater: document.querySelector("ytd-watch-flexy")?.hasAttribute("theater") ?? null,
      fullscreen: Boolean(document.fullscreenElement),
      focusInPrompt: Boolean(e?.contains(document.activeElement)),
      pill: Boolean(document.getElementById("er-pill")?.getClientRects().length),
    };
  });

const controlsOk = (i) => i && i.shown && i.gapBarTopMinusPromptBottom !== null && i.gapBarTopMinusPromptBottom >= -0.5 && i.hits.play === "self" && i.hits.progress === "self" && Number(i.barOpacity) > 0;

async function setEndMode(ctx, mode) {
  const popup = await ctx.context.newPage();
  await popup.goto(`chrome-extension://${ctx.extId}/popup.html`);
  await popup.waitForSelector("#endMode", { timeout: 5000 });
  await popup.selectOption("#endMode", mode);
  const ok = await until(() => settingsApi(ctx).get(), (s) => s.stopAutoplay === (mode !== "youtube") && s.endPrompt === (mode === "ask"), 3000, 100);
  await popup.close();
  return ok.ok;
}

const blurFocus = (page) => safe(page, () => document.activeElement?.blur?.());

// ---------------------------------------------------------------- items 1–3: end modes and autoplay restore
if (SECTIONS.includes("end")) {
  console.log("== end modes (items 1–3)");
  const ctx = await launch({ name: "qa-play-end", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  const S = settingsApi(ctx);
  const s0 = await S.get();
  note("end.defaults", { stopAutoplay: s0.stopAutoplay, endPrompt: s0.endPrompt });

  // 1 ask
  let pl = await openWatch(page, W(SHORT));
  note("end.ask.playable", pl);
  if (!pl.playable) check("1 F1 ask: question shows, next doesn't start", null, "bot wall / no playback");
  else {
    const ap = (await until(() => autoplay(page), (a) => a?.checked === "false", 6000, 250)).value;
    const flag = (await storage(ctx, ["autoplayOff"])).autoplayOff;
    note("end.ask.autoplay", { ...ap, flagStored: flag });
    const e = await playToEnd(page);
    const info = await endInfo(page);
    const obs = await afterEnd(page, SHORT, 15000);
    note("end.ask.result", { ended: e, info, obs });
    await shot(page, "1-ask-end");
    check("1 F1 ask: Errand turned YouTube autoplay off (toggle aria-checked=false, autoplayOff flag stored)", ap?.checked === "false" && flag === true, { ...ap, flag });
    check("1 F1 ask: question shows at the end, nothing starts within 15 s", e.ok && info?.shown && obs.endAtLast && !obs.moved && !obs.countdownEver, { text: info?.text, moved: obs.moved, countdown: obs.countdownEver, last: obs.last });
  }

  // 2 stop
  const okStop = await setEndMode(ctx, "stop");
  pl = await openWatch(page, W(SHORT));
  if (!pl.playable) check("2 F1 stop: no question, no next", null, "bot wall / no playback");
  else {
    const ap = await autoplay(page);
    const e = await playToEnd(page);
    const obs = await afterEnd(page, SHORT, 15000);
    note("end.stop.result", { setOk: okStop, ap, ended: e, obs });
    await shot(page, "2-stop-end");
    check("2 F1 stop: no question, nothing starts within 15 s, autoplay off", okStop && e.ok && !obs.endEver && !obs.moved && !obs.countdownEver && ap?.checked === "false", { ap, moved: obs.moved, endEver: obs.endEver, countdown: obs.countdownEver });
  }

  await finish(ctx, check, { name: "end: no extension errors" });
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- item 3: "youtube" mode and the one-time restore
// Each sub-case on a fresh profile, so YouTube's own toggle starts on and Errand is the one that turns it off.
if (SECTIONS.includes("restore")) {
  console.log("== youtube mode / restore (item 3)");
  const flagOf = async (ctx) => (await storage(ctx, ["autoplayOff"])).autoplayOff ?? null;
  const fresh = async (name) => {
    const ctx = await launch({ name, width: 1280, height: 800 });
    await closeWelcome(ctx);
    const page = ctx.context.pages()[0] || (await ctx.context.newPage());
    await openWatch(page, W(SHORT));
    const off = (await until(() => autoplay(page), (a) => a?.checked === "false", 6000, 250)).value;
    await sleep(500);
    return { ctx, page, off, flag: await flagOf(ctx) };
  };

  // 3a same page: Errand turned it off on this page load, the user switches to "youtube" right away
  {
    const { ctx, page, off, flag } = await fresh("qa-play-restore-same");
    const okYt = await setEndMode(ctx, "youtube");
    await page.bringToFront();
    const on = await until(() => autoplay(page), (a) => a?.checked === "true", 6000, 200);
    await sleep(1500);
    on.value = await autoplay(page);
    const flagAfter = await flagOf(ctx);
    note("restore.same", { off, flag, okYt, on: on.value, ms: on.ms, flagAfter });
    check("3a youtube, same page Errand switched off: switch goes back on; flag and data-er-autoplay-off cleared 1.5 s later", off?.checked === "false" && flag === true && on.ok && on.value?.checked === "true" && !on.value?.offAttr && flagAfter === null, { off, flag, on: on.value, ms: on.ms, flagAfter });
    const e = await playToEnd(page);
    const obs = await afterEnd(page, SHORT, 25000);
    note("restore.same.end", { ended: e, obs });
    await shot(page, "3a-youtube-next");
    check("3a youtube: no Errand question, YouTube's countdown shows and the next video starts", e.ok && !obs.endEver && obs.countdownEver && Boolean(obs.moved), { moved: obs.moved, countdown: obs.countdownEver, endEver: obs.endEver });
    // once: the user turns autoplay off by hand; Errand must not turn it back on
    await openWatch(page, W(ALT[1]));
    const pre = await autoplay(page);
    if (pre?.checked === "true") await page.click(AUTOPLAY).catch(() => {});
    await sleep(800);
    const manual = await autoplay(page);
    await openWatch(page, W(SHORT));
    await sleep(2500);
    const later = await autoplay(page);
    note("restore.once", { pre, manual, later });
    check("3a youtube: the restore happens once (a manual off stays off on the next video)", manual?.checked === "false" && later?.checked === "false", { pre, manual, later });
    await finish(ctx, check, { name: "restore-same: no extension errors" });
    await ctx.context.close();
  }

  // 3b later page: days on the default, i.e. Errand turned it off on an earlier page load
  {
    const { ctx, page, off, flag } = await fresh("qa-play-restore-later");
    const p2 = await openWatch(page, W(ALT[1]));
    await sleep(3000);
    const flagNextLoad = await flagOf(ctx);
    const state2 = await autoplay(page);
    const okYt = await setEndMode(ctx, "youtube");
    await page.bringToFront();
    const on = await until(() => autoplay(page), (a) => a?.checked === "true", 6000, 200);
    note("restore.later", { off, flag, p2: p2.playable, state2, flagNextLoad, okYt, on: on.value, ms: on.ms, flagAfter: await flagOf(ctx) });
    await shot(page, "3b-youtube-later-page");
    check("3b youtube after an earlier page (Timur's 'after days on the default'): flag survives the next page load", flag === true && flagNextLoad === true, { flagAfterFirstLoad: flag, flagAfterSecondLoad: flagNextLoad, toggleOnSecondLoad: state2?.checked });
    check("3b youtube after an earlier page: switching to 'youtube' turns the switch back on", on.ok, { on: on.value, ms: on.ms });
    await finish(ctx, check, { name: "restore-later: no extension errors" });
    await ctx.context.close();
  }

  // 3c no watch tab open while the mode changes
  {
    const { ctx, page, off, flag } = await fresh("qa-play-restore-notab");
    await page.goto("about:blank");
    const okYt = await setEndMode(ctx, "youtube");
    await sleep(800);
    const flagNoTab = await flagOf(ctx);
    await openWatch(page, W(ALT[1]));
    const on = await until(() => autoplay(page), (a) => a?.checked === "true", 6000, 200);
    const flagNext = await flagOf(ctx);
    note("restore.notab", { off, flag, okYt, flagNoTab, on: on.value, ms: on.ms, flagNext });
    await shot(page, "3c-youtube-notab-next");
    check("3c youtube with no watch tab open: flag kept, the next video turns the switch on once", flag === true && flagNoTab === true && on.ok && flagNext === null, { flag, flagNoTab, on: on.value, ms: on.ms, flagNext });
    await finish(ctx, check, { name: "restore-notab: no extension errors" });
    await ctx.context.close();
  }
  saveAll();
}

// ---------------------------------------------------------------- item 3c: 0.3.0 → this build upgrade
if (SECTIONS.includes("upgrade")) {
  console.log("== 0.3.0 upgrader (item 3)");
  const src030 = process.env.EXT030;
  if (!src030) throw new Error("EXT030 not set");
  const U = join(OUT, "ext-upgrade");
  rmSync(U, { recursive: true, force: true });
  cpSync(src030, U, { recursive: true });
  const ctx = await launch({ name: "qa-play-upgrade", ext: U, args: ["--enable-unsafe-extension-debugging"] });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  const v030 = await ctx.worker.evaluate(() => chrome.runtime.getManifest().version);
  const pl = await openWatch(page, W(SHORT));
  const off030 = (await until(() => autoplay(page), (a) => a?.checked === "false", 6000, 250)).value;
  const st030 = await storage(ctx, ["autoplayOff", "settings"]);
  note("upgrade.030", { v030, playable: pl.playable, off030, autoplayOff: st030.autoplayOff ?? null, settings: st030.settings ?? null });
  await page.goto("about:blank");
  cpSync(EXT, U, { recursive: true, force: true });
  const mp = join(U, "manifest.json");
  const m = JSON.parse(readFileSync(mp, "utf8"));
  m.version = "0.4.0";
  writeFileSync(mp, JSON.stringify(m, null, 2));
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${ctx.port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  const reply = await new Promise((r) => {
    ws.addEventListener("message", (e) => r(JSON.parse(e.data)));
    ws.send(JSON.stringify({ id: 1, method: "Extensions.loadUnpacked", params: { path: U } }));
  });
  ws.close();
  const back = await until(
    async () => {
      const w = ctx.context.serviceWorkers().filter((x) => x.url().includes(ctx.extId)).at(-1);
      return w ? w.evaluate(() => chrome.storage.local.get(["autoplayOff", "updateNote", "settings"]).then((d) => ({ ...d, v: chrome.runtime.getManifest().version }))).catch(() => null) : null;
    },
    (d) => d?.v === "0.4.0" && d.autoplayOff === true,
    20000,
    500,
  );
  note("upgrade.after", { reply: reply.error ?? "ok", ...back.value, ms: back.ms });
  check("3 upgrade 0.3.0 → 0.4.0 build: update hook stores autoplayOff for a default-settings user", back.ok, back.value);
  const endMode = await ctx.worker.evaluate(() => chrome.storage.local.get("settings").then(({ settings }) => globalThis.ErrandLib.endModeOf(globalThis.ErrandLib.mergeSettings(settings)))).catch((e) => String(e));
  await openWatch(page, W(ALT[0]));
  const stillOff = (await until(() => autoplay(page), (a) => a?.checked === "false", 6000, 250)).value;
  const okYt = await setEndMode(ctx, "youtube");
  await page.bringToFront();
  const on = await until(() => autoplay(page), (a) => a?.checked === "true", 6000, 200);
  await sleep(1500);
  on.value = await autoplay(page);
  const flagAfter = (await storage(ctx, ["autoplayOff"])).autoplayOff;
  note("upgrade.restore", { endMode, stillOff, okYt, on: on.value, ms: on.ms, flagAfter });
  await shot(page, "3c-upgrade-restored");
  check("3 upgrade: still 'ask' and autoplay off after the update; → 'youtube' turns YouTube's switch back on once (flag and data-er-autoplay-off cleared 1.5 s later)", endMode === "ask" && stillOff?.checked === "false" && okYt && on.ok && on.value?.checked === "true" && !on.value?.offAttr && flagAfter === undefined, { endMode, stillOff, on: on.value, flagAfter });
  const errs = ctx.errors.filter((e) => !/Extension context invalidated/i.test(e.text));
  note("upgrade.errors", ctx.errors);
  check("upgrade: no extension errors (orphaned 0.3.0 'context invalidated' excluded and listed)", errs.length === 0, errs);
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- item 4: playlist and mix play on
if (SECTIONS.includes("lists")) {
  console.log("== playlist / mix (item 4)");
  const ctx = await launch({ name: "qa-play-lists", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(process.env.PLQ || "blender open movies")}&sp=EgIQAw%253D%253D`, { waitUntil: "domcontentloaded" });
  await consent(page);
  await page.waitForSelector('a[href*="list=PL"]', { timeout: 20000 }).catch(() => {});
  const plUrls = (await safe(page, () => [...new Set([...document.querySelectorAll('a[href*="list=PL"][href*="/watch"]')].map((a) => a.href))].slice(0, 6))) || [];
  if (process.env.PLURLS) plUrls.unshift(...process.env.PLURLS.split(","));
  note("lists.found", plUrls);
  const mix = `${W(ALT[0])}&list=RD${ALT[0]}&start_radio=1`;
  for (const mode of ["ask", "stop", "youtube"]) {
    await setEndMode(ctx, mode);
    for (const [kind, candidates] of [["playlist", plUrls || []], ["mix", [mix]]]) {
      let done = false;
      for (const url of candidates.slice(0, 3)) {
        const pl = await openWatch(page, url);
        if (!pl.playable) continue;
        const start = new URL(page.url());
        const id = start.searchParams.get("v");
        const ap = await autoplay(page);
        const e = await playToEnd(page);
        const obs = await afterEnd(page, id, 20000);
        note(`lists.${mode}.${kind}`, { url: page.url(), ap, ended: e.ok, obs });
        await shot(page, `4-${kind}-${mode}`);
        check(`4 F1 ${kind} plays on in "${mode}"`, Boolean(obs.moved) && obs.moved.list === start.searchParams.get("list") && !obs.endEver, { from: id, moved: obs.moved, endedSeen: e.ok, endEver: obs.endEver, ap });
        done = true;
        break;
      }
      if (!done) check(`4 F1 ${kind} plays on in "${mode}"`, null, candidates.length ? "no playable candidate (bot wall)" : "no playlist found");
    }
  }
  await finish(ctx, check, { name: "lists: no extension errors" });
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- item 5: F3 prompt vs control bar
// Each size on a fresh load of a short video (long seeks stall the player in automation). "idle" = no mouse
// over the player after the end; "hover" = the mouse moves over the player. Control: the same without Errand.
if (SECTIONS.includes("f3")) {
  console.log("== F3 end prompt and control bar (item 5)");
  const id = process.env.F3ID || SHORT;
  const hover = async (page) => {
    const b = await safe(page, () => {
      const r = document.getElementById("movie_player").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height * 0.3 };
    });
    if (b) {
      await page.mouse.move(b.x, b.y);
      await page.mouse.move(b.x + 7, b.y + 3);
    }
    await sleep(500);
  };
  const enter = async (page, size) => {
    if (size === "theatre") {
      await blurFocus(page);
      await page.keyboard.press("t");
      const isTh = () => safe(page, () => document.querySelector("ytd-watch-flexy")?.hasAttribute("theater"));
      if ((await until(isTh, Boolean, 3000, 100)).ok) return "key t";
      await hover(page);
      const b = await safe(page, () => {
        const r = document.querySelector("#movie_player .ytp-size-button")?.getBoundingClientRect();
        return r?.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      });
      if (b) await page.mouse.click(b.x, b.y);
      return (await until(isTh, Boolean, 3000, 100)).ok ? "size button" : false;
    }
    if (size === "fullscreen") {
      await blurFocus(page);
      await page.keyboard.press("f");
      return (await until(() => safe(page, () => Boolean(document.fullscreenElement)), Boolean, 3000, 100)).ok;
    }
    return true;
  };
  const barState = (page) =>
    safe(page, () => {
      const p = document.getElementById("movie_player");
      const bar = p?.querySelector(".ytp-chrome-bottom");
      return { autohide: p?.classList.contains("ytp-autohide") ?? null, barOpacity: bar ? getComputedStyle(bar).opacity : null, ended: document.querySelector("video.html5-main-video")?.ended ?? null };
    });

  // control without Errand: does YouTube itself auto-hide the bar after the end?
  {
    const ctx = await launch({ name: "qa-play-f3-control", extension: false, width: 1280, height: 800 });
    const page = ctx.context.pages()[0] || (await ctx.context.newPage());
    const pl = await openWatch(page, W(id));
    if (pl.playable) {
      await page.click('button[data-tooltip-target-id="ytp-autonav-toggle-button"]').catch(() => {});
      await playToEnd(page);
      await page.mouse.move(5, 790);
      const s1 = (await sleep(1200), await barState(page));
      const s5 = (await sleep(4000), await barState(page));
      note("f3.control.noExtension", { at1s: s1, at5s: s5 });
      await shot(page, "5-f3-control-no-extension");
    } else note("f3.control.noExtension", "not playable");
    await ctx.context.close();
  }

  const ctx = await launch({ name: "qa-play-f3", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  for (const size of (process.env.F3SIZES || "normal,theatre,fullscreen").split(",")) {
    try {
      const pl = await openWatch(page, W(id));
      if (!pl.playable) {
        check(`5 F3 ${size}`, null, "bot wall / no playback");
        continue;
      }
      const entered = await enter(page, size);
      await sleep(800);
      await page.mouse.move(5, 790);
      const e = await playToEnd(page, 2);
      await sleep(1200);
      const idle = await endInfo(page);
      const idle5 = (await sleep(4000), await barState(page));
      await shot(page, `5-f3-${size}-idle`);
      await hover(page);
      const hov = await endInfo(page);
      await shot(page, `5-f3-${size}-hover`);
      note(`f3.${size}`, { entered, ended: e.ok, idle, idle5, hover: hov });
      if (!entered) {
        check(`5 F3 ${size}: prompt above the bar, play/progress clickable`, null, `${size} did not take in automation`);
      } else {
        check(`5 F3 ${size} (mouse over the player): prompt bottom ≤ bar top, play/progress/mute/fullscreen reachable, bar shown`, e.ok && controlsOk(hov) && hov.hits.mute === "self" && hov.hits.fullscreen === "self", { gap: hov?.gapBarTopMinusPromptBottom, bar: hov?.bar, prompt: hov?.prompt, var: hov?.variable, hits: hov?.hits, barOpacity: hov?.barOpacity });
        check(`5 F3 ${size} (no mouse): bar stays visible after the end`, e.ok && idle?.shown ? Number(idle5?.barOpacity) > 0 : null, { at1s: { autohide: idle?.autohide, barOpacity: idle?.barOpacity }, at5s: idle5 });
      }
      if (size === "normal") {
        // F while the prompt shows
        await page.keyboard.press("f");
        const fs = await until(() => safe(page, () => Boolean(document.fullscreenElement)), Boolean, 3000, 100);
        await sleep(1200);
        await hover(page);
        const fWhile = await endInfo(page);
        note("f3.fWhilePrompt", { entered: fs.ok, ...fWhile });
        await shot(page, "5-f3-f-while-prompt");
        check("5 F3 press F while the prompt shows: fullscreen, prompt stays and refits above the bar", fs.ok ? controlsOk(fWhile) : null, fs.ok ? { gap: fWhile?.gapBarTopMinusPromptBottom, bar: fWhile?.bar, prompt: fWhile?.prompt, var: fWhile?.variable, hits: fWhile?.hits } : "F did not enter fullscreen");
        if (fs.ok) {
          await page.keyboard.press("f");
          await until(() => safe(page, () => !document.fullscreenElement), Boolean, 3000, 100);
          await sleep(800);
          await hover(page);
          const back = await endInfo(page);
          note("f3.fExit", back);
          check("5 F3 leave fullscreen with the prompt up: prompt refits to the normal bar", controlsOk(back), { gap: back?.gapBarTopMinusPromptBottom, bar: back?.bar, prompt: back?.prompt, var: back?.variable });
        }
        // replay dismisses the prompt
        const play = await safe(page, () => {
          const b = document.querySelector("#movie_player .ytp-play-button")?.getBoundingClientRect();
          return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
        });
        if (play) await page.mouse.click(play.x, play.y);
        const replay = await until(() => safe(page, () => ({ end: Boolean(document.getElementById("er-end")), playing: !document.querySelector("video.html5-main-video")?.paused })), (x) => x && !x.end && x.playing, 4000, 100);
        note("f3.replay", replay);
        check("5 F3 replay button works and dismisses the prompt", replay.ok, replay.value);
        // seek on the progress bar after the end
        await playToEnd(page, 2);
        await sleep(1000);
        await hover(page);
        const prog = await safe(page, () => {
          const b = document.querySelector("#movie_player .ytp-progress-bar")?.getBoundingClientRect();
          return b ? { x: b.x + b.width * 0.3, y: b.y + b.height / 2 } : null;
        });
        if (prog) await page.mouse.click(prog.x, prog.y);
        const seek = await until(() => safe(page, () => ({ end: Boolean(document.getElementById("er-end")), t: document.querySelector("video.html5-main-video")?.currentTime, d: document.querySelector("video.html5-main-video")?.duration })), (x) => x && !x.end, 4000, 100);
        note("f3.seek", seek);
        check("5 F3 seek on the progress bar works and dismisses the prompt", seek.ok && seek.value.t < seek.value.d * 0.8, seek.value);
      }
      if (size === "theatre") {
        await safe(page, () => document.getElementById("er-end")?.remove());
        await blurFocus(page);
        await page.keyboard.press("t");
        await sleep(800);
      }
      if (size === "fullscreen") await safe(page, () => document.exitFullscreen?.());
    } catch (err) {
      check(`5 F3 ${size}: run`, false, String(err).slice(0, 300));
    }
  }
  await finish(ctx, check, { name: "f3: no extension errors" });
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- item 6: pill vs controls at 1366×600
if (SECTIONS.includes("pill")) {
  console.log("== pill at 1366×600 (item 6)");
  for (const [w, h, label] of [[1366, 600, "viewport-600"], [1366, 513, "window-600"]]) {
    const ctx = await launch({ name: `qa-play-pill-${label}`, width: w, height: h });
    await closeWelcome(ctx);
    const page = ctx.context.pages()[0] || (await ctx.context.newPage());
    await ctx.worker.evaluate(() => chrome.storage.local.set({ intent: { text: "swiftui navigation stack tutorial", ts: Date.now() } }));
    const pl = await openWatch(page, W(ALT[0]));
    const measure = () =>
      safe(page, () => {
        const r = (n) => {
          if (!n) return null;
          const b = n.getBoundingClientRect();
          return b.width ? { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } : null;
        };
        const pill = r(document.getElementById("er-pill"));
        const parts = { play: ".ytp-play-button", next: ".ytp-next-button", mute: ".ytp-mute-button", volume: ".ytp-volume-panel", time: ".ytp-time-display", left: ".ytp-left-controls", progress: ".ytp-progress-bar-container", bar: ".ytp-chrome-bottom" };
        const out = {};
        for (const [k, s] of Object.entries(parts)) {
          const b = r(document.querySelector(`#movie_player ${s}`));
          if (!b || !pill) {
            out[k] = b ? { rect: b } : null;
            continue;
          }
          const overlapX = Math.min(b.r, pill.r) - Math.max(b.l, pill.l);
          const overlapY = Math.min(b.b, pill.b) - Math.max(b.t, pill.t);
          out[k] = { rect: b, overlap: overlapX > 0 && overlapY > 0, gapX: -overlapX, gapY: -overlapY };
        }
        const hit = (s) => {
          const n = document.querySelector(`#movie_player ${s}`);
          const b = n?.getBoundingClientRect();
          if (!b?.width) return null;
          const h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          return h ? (n.contains(h) || h.contains(n) ? "self" : h.closest("#er-pill") ? "er-pill" : h.tagName.toLowerCase()) : null;
        };
        return { vw: innerWidth, vh: innerHeight, twoColumns: document.querySelector("ytd-watch-flexy")?.hasAttribute("is-two-columns_") ?? null, pill, parts: out, hits: { play: hit(".ytp-play-button"), mute: hit(".ytp-mute-button") }, scrollY };
      });
    if (!pl.playable) {
      check(`6 pill ${label}: doesn't touch play/volume`, null, "bot wall / no playback");
    } else {
      const box = await safe(page, () => {
        const b = document.getElementById("movie_player").getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      });
      await page.mouse.move(box.x, box.y);
      await page.mouse.move(box.x + 5, box.y + 5);
      await sleep(400);
      const playing = await measure();
      note(`pill.${label}.playing`, playing);
      await shot(page, `6-pill-${label}-playing`);
      await playToEnd(page);
      await sleep(1200);
      const ended = await measure();
      note(`pill.${label}.ended`, ended);
      await shot(page, `6-pill-${label}-ended`);
      const clear = (m) => m?.pill && ["play", "mute", "volume", "time", "next"].every((k) => !m.parts[k] || !m.parts[k].overlap) && m.hits.play === "self" && m.hits.mute === "self";
      const minGap = (m) => (m?.pill ? Math.min(...["play", "mute", "left"].filter((k) => m.parts[k]?.gapY !== undefined).map((k) => Math.max(m.parts[k].gapX, m.parts[k].gapY))) : null);
      check(`6 pill ${label} (${w}×${h} viewport): two-column, pill doesn't overlap play/volume (playing + ended)`, playing?.twoColumns ? clear(playing) && clear(ended) : null, { twoColumns: playing?.twoColumns, pill: playing?.pill, play: playing?.parts.play, mute: playing?.parts.mute, left: playing?.parts.left, minGapPlaying: minGap(playing), minGapEnded: minGap(ended), hits: playing?.hits });
    }
    await finish(ctx, check, { name: `pill ${label}: no extension errors` });
    saveAll();
    await ctx.context.close();
  }
}

// ---------------------------------------------------------------- item 7: N1 landing video
if (SECTIONS.includes("n1")) {
  console.log("== N1 landing video (item 7)");
  const ctx = await launch({ name: "qa-play-n1", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    const id = new URL(req.url, "http://x").searchParams.get("v") || SHORT;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><title>chat</title><p style="font:20px sans-serif;margin:40px"><a id="qa-link" href="https://www.youtube.com/watch?v=${id}">a link in a chat</a></p>`);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const LOCAL = `http://127.0.0.1:${server.address().port}/`;
  const fromOutside = async (id) => {
    await page.goto(`${LOCAL}?v=${id}`, { waitUntil: "domcontentloaded" });
    const box = await page.locator("#qa-link").boundingBox();
    const nav = page.waitForURL(/youtube\.com\/watch/, { timeout: 20000, waitUntil: "commit" });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await nav;
    return waitPlayable(page);
  };
  const stateKeys = ["stats", "intent", "errandLast"];
  const endCase = async (name, id) => {
    const before = await storage(ctx, stateKeys);
    const meta = await safe(page, () => ({ referrer: document.referrer, nav: performance.getEntriesByType("navigation")[0]?.type, title: document.querySelector("ytd-watch-metadata h1")?.textContent.replace(/\s+/g, " ").trim() }));
    const e = await playToEnd(page);
    await sleep(1500);
    const info = await endInfo(page);
    await sleep(1500);
    const after = await storage(ctx, stateKeys);
    const pill = await safe(page, () => Boolean(document.getElementById("er-pill")?.getClientRects().length));
    note(`n1.${name}`, { meta, ended: e.ok, text: info?.text, buttons: info?.buttons, pill, before, after });
    await shot(page, `7-n1-${name}`);
    return { meta, e, info, before, after, pill };
  };
  const title80 = (t) => {
    const a = Array.from(t || "");
    return a.length > 80 ? `${a.slice(0, 79).join("").trimEnd()}…` : a.join("");
  };
  const closeStay = [msg("endClose"), msg("endStay")];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

  // A: external link, no errand
  let pl = await fromOutside(SHORT);
  if (!pl.playable) check("7 N1 external link → title question", null, "bot wall / no playback");
  else {
    const r = await endCase("external", SHORT);
    const want = msg("endQuestionWithIntent", title80(r.meta.title));
    check("7 N1 external link (referrer 127.0.0.1 page): title question, Close/Stay only, no pill, no count, no intent", r.e.ok && r.info?.text === want && same(r.info.buttons, closeStay) && !r.pill && same(r.before.stats, r.after.stats) && r.after.intent === undefined, { referrer: r.meta.referrer, nav: r.meta.nav, text: r.info?.text, want, buttons: r.info?.buttons, pill: r.pill, statsBefore: r.before.stats ?? null, statsAfter: r.after.stats ?? null });

    // C: F5 on the landing tab → generic
    await page.reload({ waitUntil: "domcontentloaded" });
    pl = await waitPlayable(page);
    if (!pl.playable) check("7 N1 F5 → generic question", null, "bot wall after reload");
    else {
      const c = await endCase("reload", SHORT);
      check("7 N1 F5 on the landing tab: generic question (Close/Stay)", c.e.ok && c.meta.nav === "reload" && c.info?.text === msg("endQuestion") && same(c.info.buttons, closeStay), { nav: c.meta.nav, text: c.info?.text, buttons: c.info?.buttons });
    }
  }

  // B: an errand typed < 3 h ago in another tab, then the external link
  const tab2 = await ctx.context.newPage();
  await tab2.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
  await consent(tab2);
  await tab2.waitForSelector("#er-intent input", { state: "visible", timeout: 15000 });
  await tab2.locator("#er-intent input").fill("swiftui navigation stack tutorial");
  await tab2.keyboard.press("Enter");
  await tab2.waitForURL(/results/, { timeout: 20000 }).catch(() => {});
  const stored = await storage(ctx, ["intent"]);
  note("n1.errandTyped", stored);
  await page.bringToFront();
  pl = await fromOutside(SHORT);
  if (!pl.playable) check("7 N1 external link with an errand in another tab", null, "bot wall / no playback");
  else {
    const r = await endCase("external-with-errand", SHORT);
    const want = msg("endQuestionWithIntent", title80(r.meta.title));
    check("7 N1 external link with an errand typed in another tab: title question, Close/Stay only, no count", Boolean(stored.intent) && r.e.ok && r.info?.text === want && same(r.info.buttons, closeStay) && same(r.before.stats, r.after.stats) && same(r.before.errandLast, r.after.errandLast), { intent: stored.intent, text: r.info?.text, want, buttons: r.info?.buttons, pill: r.pill, statsBefore: r.before.stats ?? null, statsAfter: r.after.stats ?? null });
    // F5 with the errand stored: informational (spec: the landing no longer applies, the errand does)
    await page.reload({ waitUntil: "domcontentloaded" });
    if ((await waitPlayable(page)).playable) {
      const d = await endCase("reload-with-errand", SHORT);
      note("n1.reloadWithErrand.summary", { text: d.info?.text, buttons: d.info?.buttons, statsAfter: d.after.stats });
    }
  }
  server.close();
  await finish(ctx, check, { name: "n1: no extension errors" });
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- item 8: P12 strict centering
if (SECTIONS.includes("strict")) {
  console.log("== P12 strict (item 8)");
  const ctx = await launch({ name: "qa-play-strict", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  const S = settingsApi(ctx);
  const geom = () =>
    safe(page, () => {
      const flexy = document.querySelector("ytd-watch-flexy");
      const sec = document.querySelector("ytd-watch-flexy #secondary");
      const p = document.getElementById("movie_player")?.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const mini = document.querySelector("ytd-miniplayer");
      return {
        url: location.pathname + location.search.slice(0, 20),
        vw,
        twoColumns: flexy?.hasAttribute("is-two-columns_") ?? null,
        theater: flexy?.hasAttribute("theater") ?? null,
        strict: document.documentElement.hasAttribute("data-er-strict"),
        flexyVisible: Boolean(flexy?.getClientRects().length && flexy.getBoundingClientRect().height > 0),
        player: p ? Math.round(p.width * 10) / 10 : null,
        left: p ? Math.round(p.left) : null,
        right: p ? Math.round(vw - p.right) : null,
        secondaryHidden: sec ? getComputedStyle(sec).display === "none" : null,
        miniActive: Boolean(mini?.hasAttribute("active") || document.querySelector("ytd-app[miniplayer-is-active]")),
        playing: !document.querySelector("video.html5-main-video")?.paused,
      };
    });
  const pl = await openWatch(page, W(ALT[0]));
  const base = {};
  for (const w of [1280, 1100]) {
    await page.setViewportSize({ width: w, height: 800 });
    await sleep(1500);
    base[w] = await geom();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await S.set({ mode: "strict" });
  await sleep(1500);
  const res = {};
  for (const w of [1280, 1100]) {
    await page.setViewportSize({ width: w, height: 800 });
    await sleep(1500);
    res[w] = await geom();
    await shot(page, `8-strict-normal-${w}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await sleep(1000);
  const centered = (g) => g && g.left !== null && Math.abs(g.left - g.right) <= 24;
  const sameW = (a, b) => a?.player !== null && b?.player !== null && Math.abs(a.player - b.player) <= 1;
  note("strict.base", base);
  note("strict.normal", res);
  for (const w of [1280, 1100]) {
    const g = res[w];
    const ok = g.twoColumns ? g.strict && g.secondaryHidden && centered(g) && sameW(g, base[w]) : g.strict && sameW(g, base[w]);
    check(`8 P12 strict normal ${w}px: ${g.twoColumns ? "secondary hidden, page centered (|L−R| ≤ 24), player width unchanged ±1" : "one column (rule n/a), player unchanged"}`, ok, { base: base[w], strict: g });
  }
  // theatre
  await blurFocus(page);
  await page.keyboard.press("t");
  await until(geom, (g) => g?.theater, 3000, 100);
  await sleep(1200);
  const th = await geom();
  await shot(page, "8-strict-theatre");
  await page.keyboard.press("t");
  await sleep(1200);
  note("strict.theatre", th);
  check("8 P12 strict theatre: centering rule doesn't fire (#secondary not display:none)", th?.theater ? th.secondaryHidden === false : null, th);
  // miniplayer → Home → back
  await safe(page, () => document.querySelector("video.html5-main-video")?.play());
  await blurFocus(page);
  await page.keyboard.press("i");
  const mini = await until(geom, (g) => g?.miniActive, 5000, 200);
  await sleep(1500);
  const onMini = await geom();
  const homeState = await safe(page, () => ({ path: location.pathname, question: Boolean(document.getElementById("er-intent")?.getClientRects().length), miniplayer: Boolean(document.querySelector("ytd-miniplayer")?.getClientRects().length && document.querySelector("ytd-miniplayer").getBoundingClientRect().height > 0) }));
  await shot(page, "8-strict-miniplayer-home");
  let backVia = null;
  if (mini.ok) {
    await page.keyboard.press("i");
    backVia = "i";
    const r = await until(geom, (g) => g && !g.miniActive && g.flexyVisible && /watch/.test(g.url), 5000, 200);
    if (!r.ok) {
      await page.goBack().catch(() => {});
      backVia = "history.back";
    }
  } else {
    await page.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
    await sleep(2000);
    await page.goBack().catch(() => {});
    backVia = "goto home + back (miniplayer did not open)";
  }
  await until(geom, (g) => g?.flexyVisible && /watch/.test(g.url), 8000, 200);
  await sleep(2000);
  const back = await geom();
  await shot(page, "8-strict-after-miniplayer");
  note("strict.miniplayer", { opened: mini.ok, onMini, homeState, backVia, back });
  check("8 P12 strict miniplayer → Home → back: centered, player width unchanged ±1", back?.twoColumns ? back.secondaryHidden && centered(back) && sameW(back, base[1280]) : null, { opened: mini.ok, homeState, backVia, back, base: base[1280] });
  if (!pl.playable) note("strict.note", "video did not play; geometry still valid");
  await finish(ctx, check, { name: "strict: no extension errors" });
  saveAll();
  await ctx.context.close();
}

// ---------------------------------------------------------------- health badge on a playing video (no false "!")
if (SECTIONS.includes("health")) {
  console.log("== health badge during playback");
  const ctx = await launch({ name: "qa-play-health", width: 1280, height: 800 });
  await closeWelcome(ctx);
  const page = ctx.context.pages()[0] || (await ctx.context.newPage());
  const pl = await openWatch(page, W(ALT[0]));
  const at = Date.now();
  const playing = (await until(() => healthOf(ctx), (h) => h.entry?.ts > at, 25000, 500)).value;
  const t = await safe(page, () => document.querySelector("video.html5-main-video")?.currentTime);
  await playToEnd(page);
  await sleep(1500);
  const at2 = Date.now();
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await sleep(12000);
  const ended = await healthOf(ctx);
  note("health", { playable: pl.playable, t, playing, ended });
  await shot(page, "9-health-ended");
  check("health: no '!' badge on a playing watch video and after its end", pl.playable ? !playing.badge && (playing.entry?.missing || []).length === 0 && !ended.badge : null, { playing: { badge: playing.badge, missing: playing.entry?.missing, title: playing.title }, ended: { badge: ended.badge, missing: ended.entry?.missing, ageMs: ended.entry?.age }, t });
  await finish(ctx, check, { name: "health: no extension errors" });
  saveAll();
  await ctx.context.close();
}

saveAll();
