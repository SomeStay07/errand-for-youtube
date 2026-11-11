import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, searchVideoUrls, storage, sleep, until, closeWelcome, finish, OUT } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "qa-popup" });
const { context, extId } = ctx;
const { value: firstRun } = await until(async () => context.pages().find((p) => p.url().endsWith("/welcome.html")) || null, Boolean, 5000, 100);
await firstRun?.waitForLoadState("load").catch(() => {});
await sleep(300);
const firstSteps = firstRun
  ? await firstRun.evaluate(() => {
      const steps = document.querySelector(".steps");
      const reload = document.querySelector('[data-i18n="welcomeReloadOpen"]');
      const manifest = chrome.runtime.getManifest();
      return {
        url: location.href,
        steps: Boolean(steps?.getClientRects().length),
        pin: Boolean(document.getElementById("pin")?.getClientRects().length),
        stepCount: steps?.children.length ?? 0,
        listStyle: steps ? getComputedStyle(steps).listStyleType : null,
        reloadLine: reload && reload.getClientRects().length ? reload.textContent : null,
        permissions: manifest.permissions ?? [],
        hostPermissions: manifest.host_permissions ?? [],
      };
    })
  : null;
await closeWelcome(ctx);

const Y = context.pages()[0] || (await context.newPage());
const urls = await searchVideoUrls(Y, undefined, 4);
await Y.goto(urls[0], { waitUntil: "domcontentloaded" });
await sleep(7000);

const P = await context.newPage();
await P.setViewportSize({ width: 340, height: 900 });
await P.goto(`chrome-extension://${extId}/popup.html`);
await sleep(800);

const attrs = () => Y.evaluate(() => Object.fromEntries([...document.documentElement.attributes].filter((a) => a.name.startsWith("data-er")).map((a) => [a.name, a.value])));
const settings = async () => (await storage(ctx, "settings")).settings;
const storedAs = async (key, value) => {
  for (let i = 0; i < 40; i++) {
    const s = await settings();
    if (s[key] === value) return s;
    await sleep(50);
  }
  return settings();
};
const loadId = () => Y.evaluate(() => (window.__qaLoad ??= Math.random()));
const marker = await loadId();

async function waitAttr(name, present, ms = 1500) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const a = await attrs();
    if ((name in a) === present) return Date.now() - t0;
    await sleep(50);
  }
  return null;
}

const homeExpect = { ask: false, subs: false, wl: false, feed: true };
for (const value of ["subs", "wl", "feed", "ask"]) {
  await P.selectOption("#homeTarget", value);
  const ms = await waitAttr("data-er-show-home", homeExpect[value]);
  const s = await storedAs("homeTarget", value);
  check(`popup Home=${value}: stored and applied live on the open watch tab`, s.homeTarget === value && ms !== null, `stored=${s.homeTarget} data-er-show-home flip ${ms} ms`);
}

const H = await context.newPage();
const homeLanding = {};
for (const value of ["ask", "subs", "wl", "feed"]) {
  await P.selectOption("#homeTarget", value);
  await sleep(300);
  await H.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
  await consent(H);
  if (value === "subs") await H.waitForURL(/feed\/subscriptions/, { timeout: 10000 }).catch(() => {});
  if (value === "wl") await H.waitForURL(/list=WL/, { timeout: 10000 }).catch(() => {});
  await sleep(3500);
  const state = await H.evaluate(() => ({
    path: location.pathname + location.search,
    question: Boolean(document.getElementById("er-intent")?.getClientRects().length),
    feedShown: document.documentElement.hasAttribute("data-er-show-home"),
  }));
  homeLanding[value] = state;
  await H.screenshot({ path: join(OUT, `P-home-${value}.png`) });
}
check("Home=ask: youtube.com shows the question", homeLanding.ask.path === "/" && homeLanding.ask.question, homeLanding.ask);
check("Home=subs: youtube.com redirects to /feed/subscriptions", homeLanding.subs.path.startsWith("/feed/subscriptions"), homeLanding.subs);
check("Home=wl: youtube.com redirects to Watch later", homeLanding.wl.path === "/playlist?list=WL", homeLanding.wl);
check("Home=feed: youtube.com shows the feed, no question", homeLanding.feed.path === "/" && homeLanding.feed.feedShown && !homeLanding.feed.question, homeLanding.feed);
await P.selectOption("#homeTarget", "ask");

const shortsExpect = { watch: false, block: false, show: true };
for (const value of ["show", "block", "watch"]) {
  await P.selectOption("#shortsMode", value);
  const ms = await waitAttr("data-er-show-shorts", shortsExpect[value]);
  const s = await storedAs("shortsMode", value);
  check(`popup Shorts=${value}: stored and applied live`, s.shortsMode === value && ms !== null, `stored=${s.shortsMode} flip ${ms} ms`);
}

const hideRows = await P.evaluate(() => [...document.querySelectorAll("#hide label.row")].map((l) => l.textContent));
const HIDE = ["related", "endscreen", "comments"];
for (let i = 0; i < HIDE.length; i++) {
  const key = HIDE[i];
  const box = P.locator("#hide input").nth(i);
  await box.uncheck();
  const off = await waitAttr(`data-er-show-${key}`, true);
  const s1 = await settings();
  await box.check();
  const on = await waitAttr(`data-er-show-${key}`, false);
  const s2 = await settings();
  check(`popup "${hideRows[i]}" round-trip`, s1.hide[key] === false && s2.hide[key] === true && off !== null && on !== null, `untick: stored ${s1.hide[key]}, attr in ${off} ms; tick: stored ${s2.hide[key]}, attr in ${on} ms`);
}
const revealAfterToggle = await Y.evaluate(() => ({ reveal: document.querySelectorAll("#er-reveal").length, comments: document.querySelectorAll("#er-comments").length }));
check("watch tab keeps one reveal and one comments button after toggling", revealAfterToggle.reveal === 1 && revealAfterToggle.comments === 1, revealAfterToggle);

const END_PAIRS = { ask: [true, true], stop: [true, false], youtube: [false, false] };
const pairStored = async (pair) => {
  const t0 = Date.now();
  for (;;) {
    const s = await settings();
    if (s.stopAutoplay === pair[0] && s.endPrompt === pair[1]) return { ms: Date.now() - t0, s };
    if (Date.now() - t0 > 2000) return { ms: null, s };
    await sleep(50);
  }
};
check("popup has one When a video ends select, no autoplay or prompt checkboxes", (await P.locator("#endMode").count()) === 1 && (await P.locator("#stopAutoplay, #endPrompt").count()) === 0 && (await P.evaluate(() => [...document.getElementById("endMode").options].map((o) => o.value).join())) === "ask,stop,youtube");
for (const value of ["stop", "youtube", "ask"]) {
  await P.selectOption("#endMode", value);
  const { ms, s } = await pairStored(END_PAIRS[value]);
  const attr = await waitAttr("data-er-no-autoplay", END_PAIRS[value][0]);
  await P.reload();
  await sleep(500);
  const shown = await P.locator("#endMode").inputValue();
  check(`popup When a video ends=${value}: stores its pair within 2 s, applies live, reopens on ${value}`, ms !== null && attr !== null && shown === value, { stored: [s.stopAutoplay, s.endPrompt], ms, attrMs: attr, reopened: shown });
}
await P.evaluate(async () => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: { ...settings, stopAutoplay: false, endPrompt: true } });
});
await P.reload();
await sleep(500);
const legacyShown = await P.locator("#endMode").inputValue();
const legacyRaw = await settings();
await P.selectOption("#homeTarget", "subs");
await storedAs("homeTarget", "subs");
await P.selectOption("#homeTarget", "ask");
const legacySaved = await storedAs("homeTarget", "ask");
check("a stored (autoplay on, prompt on) pair shows Leave it to YouTube and is saved as (false, false)", legacyShown === "youtube" && legacyRaw.stopAutoplay === false && legacyRaw.endPrompt === true && legacySaved.stopAutoplay === false && legacySaved.endPrompt === false, { shown: legacyShown, before: [legacyRaw.stopAutoplay, legacyRaw.endPrompt], afterSave: [legacySaved.stopAutoplay, legacySaved.endPrompt] });
await P.selectOption("#endMode", "ask");
await pairStored(END_PAIRS.ask);

await P.click("details > summary");
await sleep(200);
const MORE = ["chat", "notifications", "metrics", "thumbs"];
for (let i = 0; i < MORE.length; i++) {
  const key = MORE[i];
  const box = P.locator("#more input").nth(i);
  const initial = await box.isChecked();
  await box.check();
  const on = await waitAttr(`data-er-hide-${key}`, true);
  const s1 = await settings();
  await box.uncheck();
  const off = await waitAttr(`data-er-hide-${key}`, false);
  const s2 = await settings();
  check(`popup More "${key}" opt-in round-trip (default off)`, !initial && s1.hide[key] === true && s2.hide[key] === false && on !== null && off !== null, `${on} ms / ${off} ms`);
}
await P.locator("#more input").nth(2).check();
await waitAttr("data-er-hide-metrics", true);
await Y.screenshot({ path: join(OUT, "P-watch-metrics-hidden.png") });
const metricsState = await Y.evaluate(() => [...document.querySelectorAll("#owner-sub-count, ytd-watch-info-text #info > span:first-child")].map((n) => getComputedStyle(n).visibility));
check("metrics opt-in hides counts on the watch page", metricsState.length > 0 && metricsState.every((v) => v === "hidden"), metricsState);
await P.locator("#more input").nth(2).uncheck();

const hhmmAt = (ms) => new Date(ms).toTimeString().slice(0, 5);
const OFF_START = hhmmAt(Date.now() + 3 * 3600e3);
const OFF_END = hhmmAt(Date.now() + 4 * 3600e3);
await P.evaluate(async ({ start, end }) => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.mergeSettings(settings), mode: "relaxed", strictStart: start, strictEnd: end, strictDays: [0, 1, 2, 3, 4, 5, 6] } });
}, { start: hhmmAt(Date.now() - 3600e3), end: hhmmAt(Date.now() + 3600e3) });
await P.reload();
await sleep(800);
await P.selectOption("#mode", "auto");
const insideWindow = await waitAttr("data-er-strict", true, 3000);
const editable = await P.evaluate(() => ["mode", "strictStart", "strictEnd"].every((id) => !document.getElementById(id).disabled) && [...document.querySelectorAll("#days input")].every((b) => !b.disabled));
check("picking On a schedule inside the window leaves hours and days editable", insideWindow !== null && editable, { insideWindow, editable });
await P.selectOption("#mode", "relaxed");
for (let i = 0; i < 40 && (await settings()).mode !== "relaxed"; i++) await sleep(50);
await P.evaluate(async ({ start, end }) => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: { ...settings, strictStart: start, strictEnd: end, strictDays: [1, 2, 3, 4, 5] } });
}, { start: hhmmAt(Date.now() + 5 * 3600e3), end: hhmmAt(Date.now() + 6 * 3600e3) });
await P.reload();
await sleep(800);
await P.selectOption("#mode", "auto");
await sleep(200);
const schedVisible = await P.evaluate(() => !document.getElementById("schedule").hidden);
await P.fill("#strictStart", OFF_START);
await P.locator("#strictStart").dispatchEvent("change");
await P.fill("#strictEnd", OFF_END);
await P.locator("#strictEnd").dispatchEvent("change");
const firstDay = await P.evaluate(() => document.querySelector("#days label").title);
await P.locator("#days input").first().click();
await sleep(300);
const sm = await settings();
check("strict schedule: select shows times/days, all stored", schedVisible && sm.mode === "auto" && sm.strictStart === OFF_START && sm.strictEnd === OFF_END && sm.strictDays.length === 6 && sm.strictDays.includes(0), { mode: sm.mode, start: sm.strictStart, end: sm.strictEnd, days: sm.strictDays, firstDayToggled: firstDay });
await P.selectOption("#mode", "strict");
const st = await waitAttr("data-er-strict", true);
const stButtons = await Y.evaluate(() => document.querySelectorAll("#er-reveal, #er-comments").length);
check("strict=always applies live: data-er-strict on, reveal/comments buttons removed", st !== null && stButtons === 0, `${st} ms, buttons=${stButtons}`);
await P.evaluate(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, homeTarget: "ask" } }));
await P.reload();
await sleep(600);
const unst = await waitAttr("data-er-strict", false, 2000);
const reb = await Y.evaluate(() => document.querySelectorAll("#er-reveal").length);
check("leaving strict restores reveal button live", unst !== null && reb === 1, `${unst} ms, reveal=${reb}`);

await P.selectOption("#homeTarget", "subs");
await P.selectOption("#shortsMode", "block");
await P.locator("#hide input").nth(2).uncheck();
await sleep(300);
await P.click("details > summary");
await sleep(200);
const [download] = await Promise.all([P.waitForEvent("download", { timeout: 5000 }).catch(() => null), P.click("#export")]);
let exported = null;
if (download) {
  const file = join(OUT, "P-export.json");
  await download.saveAs(file);
  exported = JSON.parse(readFileSync(file, "utf8"));
}
check("Export downloads errand-settings.json with current settings", download?.suggestedFilename() === "errand-settings.json" && exported?.errand === 1 && exported.settings.homeTarget === "subs" && exported.settings.shortsMode === "block" && exported.settings.hide.comments === false, `${download?.suggestedFilename()} ${JSON.stringify(exported?.settings).slice(0, 200)}`);

await P.evaluate(() => chrome.storage.local.set({ settings: globalThis.ErrandLib.DEFAULTS }));
await P.reload();
await sleep(500);
await P.click("details > summary");
await sleep(200);
const importFile = join(OUT, "P-import.json");
writeFileSync(importFile, JSON.stringify(exported || { errand: 1, settings: { homeTarget: "subs", shortsMode: "block", hide: { comments: false } } }));
await P.setInputFiles("#import", importFile);
await sleep(1500);
const imported = await settings();
const ui = await P.evaluate(() => ({ home: document.getElementById("homeTarget").value, shorts: document.getElementById("shortsMode").value, comments: document.querySelectorAll("#hide input")[2].checked }));
check("Import restores settings and the popup reflects them", imported.homeTarget === "subs" && imported.shortsMode === "block" && imported.hide.comments === false && ui.home === "subs" && ui.shorts === "block" && !ui.comments, { imported: { home: imported.homeTarget, shorts: imported.shortsMode, comments: imported.hide.comments }, ui });
const bad = join(OUT, "P-import-bad.json");
writeFileSync(bad, "{not json");
await P.setInputFiles("#import", bad);
await sleep(800);
const badStatus = await P.textContent("#status");
const afterBad = await settings();
check("Import of a broken file shows a message and keeps settings", /import|read/i.test(badStatus) && afterBad.homeTarget === "subs", `status="${badStatus}"`);
const pathlog = await Y.evaluate(() => location.pathname);

await P.evaluate(() => chrome.storage.local.get("settings").then(({ settings }) => chrome.storage.local.set({ settings: { ...settings, hide: { ...settings.hide, thumbs: true } } })));
const { value: thumbsBefore } = await until(async () => (await settings()).hide.thumbs, (v) => v === true, 2000, 50);
const [welcome] = await Promise.all([context.waitForEvent("page", { timeout: 5000 }).catch(() => null), P.click("#lookAgain")]);
await sleep(800);
const wurl = welcome?.url() || "";
const wchecked = welcome ? await welcome.evaluate(() => document.querySelector('input[name="preset"]:checked')?.value ?? null) : null;
check('"Choose another look" opens welcome.html?again in a new tab', wurl.endsWith("/welcome.html?again"), `${wurl} checked=${wchecked} (settings home=subs, shorts=block, comments shown → no preset matches)`);
const p14 = Boolean(firstSteps?.hostPermissions.length);
check("first-run welcome: a single step shows no lone number", firstSteps?.stepCount !== 1 || firstSteps.listStyle === "none", { stepCount: firstSteps?.stepCount, listStyle: firstSteps?.listStyle });
check("first-run welcome: steps shown with the pin step and the reload line (or P14's reload step), no tabs permission", Boolean(firstSteps?.steps && firstSteps.pin && (firstSteps.reloadLine || p14)) && !firstSteps.permissions.includes("tabs"), { ...firstSteps, marker: marker !== undefined, path: pathlog });
const changesView = (page) => page.evaluate(() => {
  const h2 = document.querySelector('h2[data-i18n="welcomeChanges"]');
  const custom = document.getElementById("custom");
  return {
    h2: Boolean(h2?.getClientRects().length),
    lines: document.querySelectorAll("#lines li").length,
    checked: document.querySelector('input[name="preset"]:checked')?.value ?? null,
    custom: custom ? { visible: Boolean(custom.getClientRects().length), text: custom.textContent, expected: chrome.i18n.getMessage("welcomeCustom") } : null,
  };
});
if (welcome) {
  const custom = await changesView(welcome);
  check("welcome ?again with custom settings: no preset checked, no change lines, heading hidden", custom.checked === null && custom.lines === 0 && !custom.h2, custom);
  check("A3 welcome ?again with custom settings (+ dim thumbnails on): the welcomeCustom line shows", thumbsBefore === true && Boolean(custom.custom?.visible && custom.custom.expected && custom.custom.text === custom.custom.expected), { thumbsBefore, ...custom.custom });
  await welcome.locator('label.choice:has(input[value="ask"])').click();
  await sleep(300);
  const s = await settings();
  const picked = await changesView(welcome);
  const ask = await welcome.evaluate(() => globalThis.ErrandLib.PRESETS.ask);
  const isAsk = Object.entries(ask).every(([k, v]) => (k === "hide" ? Object.entries(v).every(([hk, hv]) => s.hide[hk] === hv) : s[k] === v));
  check("welcome after import: picking a preset overwrites the look, keeps opt-ins, and shows its lines", s.homeTarget === "ask" && s.shortsMode === "watch" && s.hide.comments === true && picked.h2 && picked.lines === 3, { home: s.homeTarget, shorts: s.shortsMode, comments: s.hide.comments, picked });
  check('A3 after picking "ask": the line hides, 3 lines, settings equal the ask preset, dim thumbnails still on (the copy holds)', picked.custom?.visible === false && picked.lines === 3 && isAsk && s.hide.thumbs === true, { custom: picked.custom, lines: picked.lines, isAsk, thumbs: s.hide.thumbs });
  await welcome.screenshot({ path: join(OUT, "P-welcome-lookagain.png"), fullPage: true });
}

const plain = await context.newPage();
await plain.goto(`chrome-extension://${extId}/welcome.html`);
const { value: button } = await until(() => plain.evaluate(() => document.getElementById("reloadTabs")?.textContent ?? null), Boolean, 5000, 100);
await H.goto("about:blank");
await H.evaluate(() => (window.__qaKeep = 1));
await Y.evaluate(() => (window.__qaKeep = 1));
await plain.click("#reloadTabs");
const { value: after } = await until(async () => ({ y: await Y.evaluate(() => window.__qaKeep ?? null).catch(() => "navigating"), h: await H.evaluate(() => window.__qaKeep ?? null).catch(() => "navigating"), done: await plain.evaluate(() => document.getElementById("reloadTabs").disabled) }), (v) => v.y === null && v.done, 8000, 200);
await sleep(1000);
const hAfter = await H.evaluate(() => window.__qaKeep ?? null).catch(() => "navigating");
check("welcome reload button reloads the YouTube tabs open at the click, not a tab that left YouTube after the page loaded", /\(2\)/.test(button || "") && after.y === null && hAfter === 1, { button, youtubeTabReloaded: after.y === null, leftTabKept: hAfter === 1 });
await plain.close();

await finish(ctx, check, { name: "no extension errors (page, popup, SW)" });
save("P-popup-results.json");
await context.close();
