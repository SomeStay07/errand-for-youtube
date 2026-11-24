import { join } from "node:path";
import { launch, reporter, consent, sleep, until, searchVideoUrls, closeWelcome, settingsApi, storage, finish, OUT } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "v04-fixtures", width: 1280, height: 900 });
const { context } = ctx;
await closeWelcome(ctx);
const page = context.pages()[0] || (await context.newPage());
const W = () => ctx.worker;
const urls = await searchVideoUrls(page, undefined, 2);
if (!urls.length) throw new Error("search returned no watch URLs");

const adOver = async () => {
  const { ok, value } = await until(() => page.evaluate(() => Boolean(document.getElementById("movie_player")?.classList.contains("ad-showing"))), (ad) => !ad, 90000, 500);
  if (!ok || value) console.log("INFO an ad was still showing after 90 s");
};
const openWatch = async (url, referer) => {
  await page.goto(url, { waitUntil: "domcontentloaded", ...(referer ? { referer } : {}) });
  await consent(page);
  await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
  await sleep(4000);
  await adOver();
};

const endPrompt = (fakeBar) =>
  page.evaluate((fake) => {
    document.getElementById("er-end")?.remove();
    const player = document.getElementById("movie_player");
    if (!player) return { player: false };
    let stub = null;
    if (fake) {
      stub = document.createElement("div");
      stub.className = "ytp-chrome-bottom";
      stub.id = "qa-fake-bar";
      stub.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:48px;display:block";
      player.prepend(stub);
    }
    let video = player.querySelector("video.html5-main-video");
    let made = false;
    if (!video) {
      video = document.createElement("video");
      video.className = "html5-main-video";
      player.append(video);
      made = true;
    }
    video.dispatchEvent(new Event("ended"));
    const prompt = document.getElementById("er-end");
    const bar = player.querySelector(".ytp-chrome-bottom")?.getBoundingClientRect();
    const box = player.getBoundingClientRect();
    const r = prompt?.getBoundingClientRect();
    const out = {
      player: true,
      stubVideo: made,
      prompt: Boolean(r && r.height > 0),
      promptBottom: r ? Math.round(r.bottom * 10) / 10 : null,
      barTop: bar && bar.height > 0 ? Math.round(bar.top * 10) / 10 : null,
      barHeight: bar ? Math.round(bar.height) : null,
      playerBottom: Math.round(box.bottom * 10) / 10,
      variable: prompt?.style.getPropertyValue("--er-end-bottom") || null,
    };
    prompt?.remove();
    stub?.remove();
    if (made) video.remove();
    return out;
  }, fakeBar);

await openWatch(urls[0]);
const fake = await endPrompt(true);
check("F3 fixture: end prompt's bottom edge at or above a fake 48 px control bar", fake.prompt && fake.barTop !== null && fake.promptBottom <= fake.barTop + 0.5 && fake.playerBottom - fake.promptBottom >= 47.5, fake);
const real = await endPrompt(false);
if (real.barTop === null) check("F3 real control bar: prompt leaves it free", null, `precondition: YouTube's .ytp-chrome-bottom not laid out on the bot-check page; fallback inset used; ${JSON.stringify(real)}`);
else check("F3 real control bar: prompt's bottom edge at or above YouTube's .ytp-chrome-bottom", real.prompt && real.promptBottom <= real.barTop + 0.5, real);
const fallback = await page.evaluate(() => {
  const player = document.getElementById("movie_player");
  const bars = [...player.querySelectorAll(".ytp-chrome-bottom")];
  for (const b of bars) b.classList.replace("ytp-chrome-bottom", "qa-bar-off");
  return bars.length;
});
const fb = await endPrompt(false);
await page.evaluate(() => {
  for (const b of document.querySelectorAll("#movie_player .qa-bar-off")) b.classList.replace("qa-bar-off", "ytp-chrome-bottom");
});
check("F3 no control bar found → 60 px fallback inset (live bar is 59 px)", fb.prompt && fb.variable === null && Math.abs(fb.playerBottom - fb.promptBottom - 60) <= 1, { ...fb, barsRenamed: fallback });
check("F3 live: control bar visible and usable with the prompt (normal, theatre, fullscreen), seek/replay dismiss it", null, "manual: needs playback; check in Timur's Chrome");

const msg = (key, ...subs) => W().evaluate(([k, a]) => chrome.i18n.getMessage(k, a), [key, subs]);
// A second ad ("2 of 2") can start after openWatch's wait; Errand rightly shows no end question during an ad.
const promptText = async () => (await adOver(), promptNow());
const promptNow = () =>
  page.evaluate(() => {
    document.getElementById("er-end")?.remove();
    const player = document.getElementById("movie_player");
    const video = player?.querySelector("video.html5-main-video");
    if (!video) return { video: false };
    video.dispatchEvent(new Event("ended"));
    const prompt = document.getElementById("er-end");
    const raw = (document.querySelector("ytd-watch-metadata h1")?.textContent || "").replace(/\s+/g, " ").trim();
    const out = {
      video: true,
      text: prompt?.querySelector("p")?.textContent ?? null,
      buttons: prompt ? prompt.querySelectorAll("button").length : 0,
      title: raw.length > 80 ? `${raw.slice(0, 79).trimEnd()}…` : raw,
      referrer: document.referrer,
      pill: Boolean(document.getElementById("er-pill")),
      ad: player.classList.contains("ad-showing"),
      page: document.documentElement.dataset.erPage,
      list: document.documentElement.hasAttribute("data-er-playlist"),
    };
    prompt?.remove();
    return out;
  });
await W().evaluate(() => chrome.storage.local.remove("intent"));
const before1 = await storage(ctx, ["stats", "errandLast", "intent"]);
await openWatch(urls[0]);
await page.waitForSelector("ytd-watch-metadata h1", { timeout: 15000 }).catch(() => {});
const n1 = await promptText();
await sleep(1000);
const after1 = await storage(ctx, ["stats", "errandLast", "intent"]);
const personal = n1.title ? await msg("endQuestionWithIntent", n1.title) : null;
check("N1 direct link (no referrer): end prompt asks with the video title, Close + Stay only (no Back to results)", n1.video && Boolean(personal) && n1.text === personal && n1.buttons === 2, { n1, personal });
check("N1 direct link: no errand created, nothing counted, no pill", JSON.stringify(before1) === JSON.stringify(after1) && !("intent" in after1) && !n1.pill, { before1, after1, pill: n1.pill });
const generic = await msg("endQuestion");
await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent("swiftui navigation stack tutorial")}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 }).catch(() => {});
await sleep(1500);
await page.locator('ytd-video-renderer a#thumbnail[href^="/watch"]').first().click({ timeout: 8000 }).catch(() => {});
await page.waitForURL(/\/watch/, { timeout: 15000 }).catch(() => {});
await page.waitForSelector("#movie_player video.html5-main-video", { state: "attached", timeout: 15000 }).catch(() => {});
await sleep(3000);
const n3path = await page.evaluate(() => location.pathname);
const n3 = await promptText();
if (n3path !== "/watch") check("N1 video reached by clicking inside YouTube → generic end question", null, `precondition: click did not reach a watch page (${n3path})`);
else check("N1 video reached by clicking inside YouTube → generic end question", n3.video && n3.text === generic, { n3, generic });

await W().evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 60 * 1000 } }));
const before2 = await storage(ctx, ["stats", "errandLast", "intent"]);
await openWatch(urls[0]);
await page.waitForSelector("ytd-watch-metadata h1", { timeout: 15000 }).catch(() => {});
const n2 = await promptText();
await sleep(1000);
const after2 = await storage(ctx, ["stats", "errandLast", "intent"]);
const personal2 = n2.title ? await msg("endQuestionWithIntent", n2.title) : null;
const pill2 = await page.evaluate(() => Boolean(document.getElementById("er-pill")?.getClientRects().length));
check("N1 direct link with an errand from another tab: no pill on that video, the stored errand stays", !pill2 && after2.intent?.text === "rust ownership", { pill: pill2, intent: after2.intent });
check("N1 direct link with an errand from another tab: the video title wins, Close + Stay only, nothing counted, errand kept", n2.video && Boolean(personal2) && n2.text === personal2 && n2.buttons === 2 && JSON.stringify(before2) === JSON.stringify(after2), { n2, personal2, before2, after2 });
const LANDING_KEY = "errandLanding";
const landedId = new URL(urls[0]).searchParams.get("v");
const landingKey = () => page.evaluate((k) => sessionStorage.getItem(k), LANDING_KEY);
const reloadWatch = async () => {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#movie_player video.html5-main-video", { state: "attached", timeout: 15000 }).catch(() => {});
  await page.waitForSelector("ytd-watch-metadata h1", { timeout: 15000 }).catch(() => {});
  await sleep(3000);
  await adOver();
  return page.evaluate(() => performance.getEntriesByType("navigation")[0]?.type);
};
const key0 = await landingKey();
check("A1 direct-link video: the tab's sessionStorage holds that video's id", key0 === landedId, { key0, landedId });
const errandText = "rust ownership";
for (const withErrand of [false, true]) {
  const label = withErrand ? "with an errand typed in another tab" : "with no errand";
  if (withErrand) await W().evaluate((text) => chrome.storage.local.set({ intent: { text, ts: Date.now() - 60 * 1000 } }), errandText);
  else await W().evaluate(() => chrome.storage.local.remove("intent"));
  const before = await storage(ctx, ["stats", "errandLast", "intent"]);
  const nav = await reloadWatch();
  const r = await promptText();
  await sleep(1000);
  const after = await storage(ctx, ["stats", "errandLast", "intent"]);
  const ask = r.title ? await msg("endQuestionWithIntent", r.title) : null;
  const kept = withErrand ? after.intent?.text === errandText : !("intent" in after);
  const ok = r.video && Boolean(ask) && r.text === ask && r.buttons === 2 && !r.pill && JSON.stringify(before) === JSON.stringify(after) && kept;
  check(`A1 direct-link video reloaded (F5) ${label} → title question, Close + Stay, no pill, nothing counted`, nav === "reload" ? ok : null, nav === "reload" ? { r, ask, before, after, key: await landingKey() } : `precondition: navigation type ${nav}`);
}
await W().evaluate(() => chrome.storage.local.remove("intent"));

await page.evaluate(() => (window.__qaDoc = true));
const box = page.locator('input[name="search_query"]').first();
await box.fill("swiftui navigation stack tutorial", { timeout: 8000 }).catch(() => {});
await box.press("Enter", { timeout: 5000 }).catch(() => {});
await page.waitForURL(/\/results/, { timeout: 15000 }).catch(() => {});
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 }).catch(() => {});
await sleep(1500);
await page.locator(`ytd-video-renderer a#thumbnail[href^="/watch"]:not([href*="${landedId}"])`).first().click({ timeout: 8000 }).catch(() => {});
await page.waitForURL(/\/watch/, { timeout: 15000 }).catch(() => {});
await page.waitForSelector("#movie_player video.html5-main-video", { state: "attached", timeout: 15000 }).catch(() => {});
await sleep(3000);
const moved = await page.evaluate(() => ({ path: location.pathname, v: new URLSearchParams(location.search).get("v"), spa: window.__qaDoc === true }));
const keyMoved = await landingKey();
if (moved.path !== "/watch" || moved.v === landedId) check("A1 landing tab → another video clicked inside YouTube → F5: generic question, landing key gone", null, `precondition: did not reach another watch page (${JSON.stringify(moved)})`);
else {
  const nav = await reloadWatch();
  const r = await promptText();
  const keyAfter = await landingKey();
  check("A1 landing tab → another video clicked inside YouTube → F5: generic question, landing key gone", nav === "reload" ? r.video && r.text === generic && keyMoved === null && keyAfter === null : null, nav === "reload" ? { moved, keyMoved, keyAfter, r, generic } : `precondition: navigation type ${nav}`);
}

await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [LANDING_KEY, landedId]);
await openWatch(urls[0], "https://www.youtube.com/");
const keyYt = await landingKey();
const ytNav = await reloadWatch();
const n5 = await promptText();
check("A1 tab whose first page came from youtube.com, reloaded → not a landing tab (an old key is dropped)", ytNav === "reload" ? n5.video && n5.text === generic && keyYt === null && (await landingKey()) === null : null, ytNav === "reload" ? { n5, keyYt, referrer: n5.referrer } : `precondition: navigation type ${ytNav}`);

const refit = await page.evaluate(async () => {
  document.getElementById("er-end")?.remove();
  const player = document.getElementById("movie_player");
  const stub = document.createElement("div");
  stub.className = "ytp-chrome-bottom";
  stub.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:48px;display:block";
  player.prepend(stub);
  player.querySelector("video.html5-main-video").dispatchEvent(new Event("ended"));
  const prompt = document.getElementById("er-end");
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await frame();
  const first = prompt?.style.getPropertyValue("--er-end-bottom");
  stub.style.height = "72px";
  await frame();
  await frame();
  const out = { first, after: prompt?.style.getPropertyValue("--er-end-bottom"), promptBottom: Math.round(prompt?.getBoundingClientRect().bottom ?? 0), barTop: Math.round(stub.getBoundingClientRect().top) };
  prompt?.remove();
  stub.remove();
  return out;
});
check("F3 control bar grows while the prompt is up → inset re-measured, prompt still ends at the bar's top", Boolean(refit.first) && Boolean(refit.after) && parseFloat(refit.after) >= parseFloat(refit.first) + 24 && refit.promptBottom <= refit.barTop, refit);

await page.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
await page.waitForSelector("#er-intent h1", { state: "visible", timeout: 15000 }).catch(() => {});
await sleep(1000);
const contrast = await page.evaluate(() => {
  const root = document.documentElement;
  const hadDark = root.hasAttribute("dark");
  root.removeAttribute("dark");
  root.setAttribute("data-darkreader-scheme", "dark");
  const bg = [24, 26, 27];
  const style = document.createElement("style");
  style.textContent = "html, body, ytd-app { background: rgb(24, 26, 27) !important; }";
  document.head.append(style);
  const lum = ([r, g, b]) => {
    const f = (c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const ratio = (fg) => {
    const [a, b] = [lum(rgb(fg)), lum(bg)].sort((x, y) => y - x);
    return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
  };
  const out = {
    h1: ratio(getComputedStyle(document.querySelector("#er-intent h1")).color),
    footnote: ratio(getComputedStyle(document.querySelector("#er-intent .er-footnote")).color),
  };
  style.remove();
  root.removeAttribute("data-darkreader-scheme");
  if (hadDark) root.setAttribute("dark", "");
  return out;
});
check("F4 Dark Reader on light YouTube: question and footnote ≥ 4.5:1 on Dark Reader's dark background", contrast.h1 >= 4.5 && contrast.footnote >= 4.5, contrast);

const AUTOPLAY = 'button[data-tooltip-target-id="ytp-autonav-toggle-button"]';
const autoplayState = async () => ({
  checked: await page.evaluate((sel) => document.querySelector(`${sel} .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null, AUTOPLAY),
  flag: (await storage(ctx, "autoplayOff")).autoplayOff ?? null,
});
const { set: setEnd } = settingsApi(ctx);
await setEnd({ stopAutoplay: true, endPrompt: true });
await openWatch(urls[0]);
let { value: a1 } = await until(autoplayState, (x) => x.checked === "false" && x.flag === true, 8000, 250);
if (a1.checked === "false" && a1.flag !== true) {
  await page.evaluate((sel) => document.querySelector(sel)?.click(), AUTOPLAY);
  await sleep(1000);
  await openWatch(urls[0]);
  ({ value: a1 } = await until(autoplayState, (x) => x.checked === "false" && x.flag === true, 8000, 250));
}
if (a1.checked === null) check("F1 ask → youtube restores YouTube's autoplay switch", null, `precondition: autoplay switch not rendered in automation; ${JSON.stringify(a1)}`);
else if (a1.flag !== true) check("F1 ask → youtube restores YouTube's autoplay switch", null, `precondition: Errand did not have to turn the switch off (it was already off); ${JSON.stringify(a1)}`);
else {
  await setEnd({ stopAutoplay: false, endPrompt: false });
  const { value: a2 } = await until(autoplayState, (x) => x.checked === "true" && x.flag === null, 8000, 250);
  check("F1 ask → youtube on an open watch page: Errand turns YouTube's autoplay switch back on once and forgets it", a2.checked === "true" && a2.flag === null, { a1, a2 });
  await sleep(2000);
  await setEnd({ stopAutoplay: true, endPrompt: true });
  await openWatch(urls[0]);
  let { value: a3 } = await until(autoplayState, (x) => x.checked === "false" && x.flag === true, 8000, 250);
  if (a3.checked === "false" && a3.flag !== true) {
    await page.evaluate((sel) => document.querySelector(sel)?.click(), AUTOPLAY);
    await sleep(1000);
    await openWatch(urls[0]);
    ({ value: a3 } = await until(autoplayState, (x) => x.checked === "false" && x.flag === true, 8000, 250));
  }
  await page.evaluate((sel) => document.querySelector(sel)?.click(), AUTOPLAY);
  const { value: a4 } = await until(autoplayState, (x) => x.checked === "true" && x.flag === null, 5000, 250);
  check("F1 the user turns autoplay back on themselves → Errand forgets it turned it off", a3.flag === true && a4.checked === "true" && a4.flag === null, { a3, a4 });
  await setEnd({ stopAutoplay: false, endPrompt: false });
  await sleep(1500);
  const a5 = await autoplayState();
  check("F1 after the user turned it on, switching to youtube changes nothing", a5.checked === "true" && a5.flag === null, a5);
  await setEnd({ stopAutoplay: true, endPrompt: true });
  const { value: a6 } = await until(autoplayState, (x) => x.checked === "false" && x.flag === true, 5000, 250);
  check("F1 youtube → ask with the video open: Errand turns the switch off at once and remembers it", a6.checked === "false" && a6.flag === true, a6);
  await setEnd({ stopAutoplay: false, endPrompt: false });
  await setEnd({ stopAutoplay: true, endPrompt: true });
  await setEnd({ stopAutoplay: false, endPrompt: false });
  await sleep(2500);
  const a7 = await autoplayState();
  check("F1 fast flips ask → youtube → ask → youtube settle on YouTube's autoplay: switch on, no flag", a7.checked === "true" && a7.flag === null, a7);
  const sampleLoad = async () => {
    await page.goto(urls[0], { waitUntil: "commit" });
    const samples = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      const flag = (await storage(ctx, "autoplayOff")).autoplayOff ?? null;
      const { visible, hidden, buttons } = await page
        .evaluate((sel) => ({
          visible: document.querySelector(`${sel}:not([style*="none"]) .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null,
          hidden: document.querySelector(`${sel}[style*="none"] .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null,
          buttons: document.querySelectorAll(sel).length,
        }), AUTOPLAY)
        .catch(() => ({ visible: null, hidden: null, buttons: 0 }));
      samples.push({ ms: Date.now() - t0, flag, visible, hidden, buttons });
      await sleep(100);
    }
    return samples;
  };
  await setEnd({ stopAutoplay: true, endPrompt: true });
  await openWatch(urls[0]);
  await until(autoplayState, (x) => x.checked === "false", 5000, 250);
  await W().evaluate(() => chrome.storage.local.set({ autoplayOff: true }));
  const askLoads = [];
  for (let i = 0; i < 3; i++) askLoads.push(await sampleLoad());
  const askLost = askLoads.map((l) => l.filter((x) => x.flag === null).length);
  const sawHiddenOn = askLoads.flat().some((x) => x.hidden === "true");
  check("F1 fresh watch loads with the flag set (ask): the flag survives every load, also while YouTube's hidden switch reads on", askLost.every((n) => n === 0), { lostSamples: askLost, sawHiddenOn, last: askLoads.map((l) => l.at(-1)) });
  await openWatch(urls[0]);
  await W().evaluate(() => chrome.storage.local.set({ autoplayOff: true }));
  const hiddenOn = await page.evaluate(async (sel) => {
    const button = document.querySelector(sel);
    const toggle = button?.querySelector(".ytp-autonav-toggle-button");
    if (!toggle) return null;
    const style = button.getAttribute("style");
    const checked = toggle.getAttribute("aria-checked");
    button.setAttribute("style", `${style || ""};display: none`);
    toggle.setAttribute("aria-checked", "true");
    await new Promise((r) => setTimeout(r, 2600));
    toggle.setAttribute("aria-checked", checked);
    if (style === null) button.removeAttribute("style");
    else button.setAttribute("style", style);
    return { checked };
  }, AUTOPLAY);
  const keptFlag = (await storage(ctx, "autoplayOff")).autoplayOff ?? null;
  check("F1 YouTube's hidden switch reading on (fixture, 2.6 s = two poll ticks) doesn't clear the flag", hiddenOn ? keptFlag === true : null, hiddenOn ? { hiddenOn, keptFlag } : "precondition: autoplay switch not rendered");
  await page.goto("https://www.youtube.com/results?search_query=test", { waitUntil: "domcontentloaded" });
  await setEnd({ stopAutoplay: false, endPrompt: false });
  const yt = await sampleLoad();
  const firstOn = yt.findIndex((x) => x.visible === "true");
  const early = yt.filter((x, i) => x.flag === null && (firstOn === -1 || i < firstOn));
  const end = yt.at(-1);
  check("F1 next watch page after choosing youtube: the flag stays until the visible switch reads on, then Errand forgets it", early.length === 0 && end.visible === "true" && end.flag === null, { early: early.slice(0, 5), firstOn: yt[firstOn] ?? null, end, sawHiddenOn: yt.some((x) => x.hidden === "true"), trace: yt.filter((x, i) => i % 5 === 0).slice(0, 20) });
  await setEnd({ stopAutoplay: true, endPrompt: true });
}


await W().evaluate(() => chrome.storage.local.set({ settings: globalThis.ErrandLib.mergeSettings() }));
await W().evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 60 * 1000 } }));
await page.setViewportSize({ width: 1366, height: 600 });
const PLAYABLE = "dQw4w9WgXcQ";
const resultsUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;
await page.goto(resultsUrl, { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector("#er-pill", { timeout: 10000 }).catch(() => {});
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 }).catch(() => {});
await sleep(1500);
const onResults = await page.evaluate(() => {
  const p = document.getElementById("er-pill")?.getBoundingClientRect();
  return p && p.width > 0 ? { left: Math.round(p.left), bottom: Math.round(innerHeight - p.bottom), page: document.documentElement.dataset.erPage } : null;
});
check("A2 /results: the pill stays bottom-left (left 16, bottom 16)", onResults ? onResults.left === 16 && onResults.bottom === 16 : null, onResults || "precondition: no pill on /results");
const clicked = await page.locator(`ytd-video-renderer a#thumbnail[href*="${PLAYABLE}"]`).first().click({ timeout: 8000 }).then(() => true, () => false);
if (!clicked) await page.goto(`https://www.youtube.com/watch?v=${PLAYABLE}`, { waitUntil: "domcontentloaded", referer: resultsUrl });
console.log(`INFO A2 watch page reached from /results by ${clicked ? "a click (SPA)" : "a load with the /results referrer"}`);
await page.waitForURL(/\/watch/, { timeout: 15000 }).catch(() => {});
await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
await page.waitForSelector("ytd-watch-metadata h1", { timeout: 15000 }).catch(() => {});
await page.waitForSelector("#er-pill", { timeout: 10000 }).catch(() => {});
await page.waitForSelector("#er-reveal", { timeout: 10000 }).catch(() => {});
await sleep(2000);
const geometry = (names, optional = []) =>
  page.evaluate(([sels, extra]) => {
    const rect = (sel) => {
      const node = [...document.querySelectorAll(sel)].find((n) => n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().height > 0);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const pill = rect("#er-pill");
    const node = document.getElementById("er-pill");
    const shown = Boolean(pill) && getComputedStyle(node).visibility === "visible";
    const out = { pill: pill && Object.fromEntries(Object.entries(pill).map(([k, v]) => [k, Math.round(v)])), shown, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight, strict: document.documentElement.hasAttribute("data-er-strict"), missing: [], hits: [], actions: null };
    if (!pill) return out;
    const overlap = (a, b) => ({ x: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), y: Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) });
    for (const sel of [...sels, ...extra]) {
      const r = rect(sel);
      if (!r) {
        if (sels.includes(sel)) out.missing.push(sel);
      } else {
        const o = overlap(pill, r);
        if (o.x >= 1 && o.y >= 1) out.hits.push({ sel, x: Math.round(o.x), y: Math.round(o.y) });
      }
    }
    const player = rect("#movie_player");
    if (player) {
      const o = overlap(pill, { left: player.left - 8, top: player.top - 8, right: player.right + 8, bottom: player.bottom + 8 });
      out.near = o.x >= 1 && o.y >= 1;
    }
    const actions = rect("ytd-watch-metadata #actions");
    if (actions) {
      const o = overlap(pill, actions);
      out.actions = { x: Math.round(o.x), y: Math.round(o.y) };
    }
    return out;
  }, [names, optional]);
const PLAYER_BOX = ["#movie_player .ytp-chrome-bottom", "#movie_player .ytp-right-controls"];
const overPlayer = (g) => g.near === true;
const cornerOk = (g, side = "right") => (side === "right" ? g.pill.right === g.cw - 16 : g.pill.left === 16) && g.pill.bottom === g.ch - 8;
const fitOk = (g, side = "right") => (g.shown ? g.hits.length === 0 && !overPlayer(g) && cornerOk(g, side) : overPlayer(g));
const VIEWPORTS = [[1366, 513], [1366, 600], [1280, 720], [1440, 900]];
const COVERED = ["ytd-watch-metadata h1", "ytd-watch-metadata #owner", "#movie_player"];
const watchPath = await page.evaluate(() => location.pathname);
const theater = () => page.evaluate(() => Boolean(document.querySelector("ytd-watch-flexy[theater]")));
const toggleTheatre = async (on) => {
  if ((await theater()) !== on) await page.evaluate(() => document.querySelector("#movie_player .ytp-size-button")?.click());
  return (await until(theater, (x) => x === on, 5000, 250)).ok;
};
const fitName = (mode, width, height) =>
  mode === "theatre" && width === 1366 && height === 600
    ? "A2 theatre 1366×600: the pill is hidden or clear of title, #owner, player and control bar"
    : `A2 watch page from /results, ${mode}, ${width}×${height}: the pill, if visible, sits in its corner clear of title, #owner, control bar${mode === "default" ? ", Show recommendations" : ""} and at least 8 px from the player; hidden only while its corner is within 8 px of the player`;
for (const mode of ["default", "strict Always", "theatre"]) {
  if (mode === "strict Always") {
    await settingsApi(ctx).set({ mode: "strict" });
    await until(() => page.evaluate(() => document.documentElement.hasAttribute("data-er-strict")), Boolean, 5000, 200);
  }
  if (mode === "theatre") {
    await settingsApi(ctx).set({ mode: "relaxed" });
    await until(() => page.evaluate(() => !document.documentElement.hasAttribute("data-er-strict")), Boolean, 5000, 200);
    await page.setViewportSize({ width: 1366, height: 600 });
    await sleep(1500);
    if (!(await toggleTheatre(true))) {
      for (const [width, height] of VIEWPORTS) check(fitName(mode, width, height), null, "precondition: theatre mode did not turn on (.ytp-size-button)");
      continue;
    }
  }
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await sleep(1500);
    const g = await geometry(mode === "default" ? [...COVERED, "#er-reveal"] : COVERED, PLAYER_BOX);
    const name = fitName(mode, width, height);
    if (mode === "strict Always") console.log(`INFO A2 strict ${width}×${height}: pill overlaps ytd-watch-metadata #actions by ${g.actions ? `${g.actions.x}×${g.actions.y} px` : "n/a (#actions not found)"}`);
    if (mode === "theatre") console.log(`INFO A2 theatre ${width}×${height}: ${JSON.stringify({ pill: g.pill, shown: g.shown, hits: g.hits })}`);
    if (watchPath !== "/watch" || !g.pill || g.missing.length) check(name, null, `precondition: ${watchPath !== "/watch" ? `not on a watch page (${watchPath})` : !g.pill ? "no pill" : `not found: ${g.missing.join(", ")}`}; ${JSON.stringify(g)}`);
    else check(name, fitOk(g), g);
    if (mode === "strict Always" && width === 1366 && height === 600) await page.screenshot({ path: join(OUT, "A2-pill-strict-1366x600.png") });
    if (mode === "default" && width === 1366 && height === 513) await page.screenshot({ path: join(OUT, "A2-pill-1366x513.png") });
    if (mode === "theatre" && width === 1366 && height === 600) await page.screenshot({ path: join(OUT, "A2-pill-theatre-1366x600.png") });
  }
}
const pillState = () =>
  page.evaluate(() => {
    const node = document.getElementById("er-pill");
    const r = node?.getBoundingClientRect();
    return node ? { visibility: getComputedStyle(node).visibility, rect: [r.left, r.top, r.right, r.bottom].map(Math.round) } : null;
  });
if (await theater()) {
  for (const height of [513, 600]) {
    await page.setViewportSize({ width: 1366, height });
    await sleep(1500);
    const first = await pillState();
    const box = await page.evaluate(() => {
      const r = document.getElementById("movie_player")?.getBoundingClientRect();
      return r ? { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, innerHeight - r.top) } : null;
    });
    const samples = [];
    if (box && first) {
      for (let i = 0; i < 20; i++) {
        await page.mouse.move(box.x + box.w * ((i * 37) % 100) / 100, box.y + box.h * (0.3 + ((i * 53) % 70) / 100), { steps: 3 });
        await sleep(100);
        samples.push(await pillState());
      }
      await page.mouse.move(5, 5);
      await sleep(4000);
      samples.push(await pillState());
    }
    const changed = samples.filter((x) => JSON.stringify(x) !== JSON.stringify(first));
    check(`E1 theatre 1366×${height}: 20 mouse moves over the player and the controls hiding again leave the pill's visibility and place unchanged`, box && first ? changed.length === 0 : null, box && first ? { first, changed: changed.slice(0, 3) } : "precondition: no player or no pill");
  }
  await page.setViewportSize({ width: 1366, height: 513 });
  await sleep(1500);
  const top = await geometry(COVERED, PLAYER_BOX);
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.id = "qa-spacer";
    spacer.style.cssText = "display:block;height:1500px";
    (document.querySelector("ytd-watch-flexy #below") || document.body).append(spacer);
  });
  const scrollTarget = await page.evaluate(() => Math.ceil(document.getElementById("movie_player").getBoundingClientRect().bottom + scrollY + 40));
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), scrollTarget);
  const scrolledAt = Date.now();
  const { value: down, ok: shownDown } = await until(() => geometry(COVERED.filter((sel) => sel === "#movie_player"), PLAYER_BOX), (g) => g.shown, 1000, 100);
  const downMs = Date.now() - scrolledAt;
  const scrolled = await page.evaluate(() => scrollY);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const { value: back, ok: hiddenBack } = await until(() => geometry(COVERED, PLAYER_BOX), (g) => !g.shown, 1000, 100);
  const name = "E1 theatre 1366×513: hidden at the top (corner over the player), shown in its corner within 1 s of scrolling the player away, hidden again back at the top";
  if (!top.pill || scrolled < scrollTarget - 2) check(name, null, `precondition: ${!top.pill ? "no pill" : `page did not scroll far enough (${scrolled} < ${scrollTarget})`}`);
  else check(name, !top.shown && overPlayer(top) && shownDown && down.hits.length === 0 && !overPlayer(down) && cornerOk(down) && hiddenBack, { top: { shown: top.shown, hits: top.hits }, down: { shown: down.shown, pill: down.pill, hits: down.hits, ms: downMs }, back: { shown: back.shown, hits: back.hits } });
  await page.evaluate(() => document.getElementById("qa-spacer")?.remove());
  await page.setViewportSize({ width: 1366, height: 600 });
  await toggleTheatre(false);
}
await page.setViewportSize({ width: 1366, height: 600 });
await sleep(1500);
const ring = (sel) =>
  page.evaluate((s) => {
    const n = document.activeElement;
    if (!n || !n.matches(s)) return { focused: false, active: n ? `${n.tagName}#${n.id}.${n.className}` : null };
    const cs = getComputedStyle(n);
    return { focused: true, style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), color: cs.outlineColor, offset: cs.outlineOffset };
  }, sel);
const visibleRing = (r) => r.focused && r.style !== "none" && r.width >= 2;
const tabTo = async (sel) => {
  const ok = await page.evaluate((s) => {
    const n = document.querySelector(s);
    if (!n) return false;
    n.scrollIntoView({ block: "center" });
    n.focus();
    return document.activeElement === n;
  }, sel);
  if (!ok) return null;
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  return ring(sel);
};
const mouseFocus = async (sel) => {
  const target = page.locator(sel).first();
  const b = await target.boundingBox().catch(() => null);
  if (!b) return null;
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const r = await ring(sel);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  return r;
};
await page.waitForSelector("#er-comments", { state: "attached", timeout: 10000 }).catch(() => {});
for (const [label, sel] of [["Show recommendations", "#er-reveal"], ["Show comments", "#er-comments"], ["the pill's ×", "#er-pill button"]]) {
  const kb = await tabTo(sel);
  const mouse = kb ? await mouseFocus(sel) : null;
  const name = `F6 ${label} (${sel}): Tab shows a ≥ 2 px outline, a mouse press shows none`;
  if (!kb) check(name, null, `precondition: ${sel} not on the page or not focusable`);
  else check(name, visibleRing(kb) && mouse?.focused === true && mouse.style === "none", { kb, mouse });
}
const chatState = () =>
  page.evaluate(() => {
    const r = document.getElementById("er-pill")?.getBoundingClientRect();
    return { attr: document.documentElement.hasAttribute("data-er-chat"), pill: r && r.width > 0 ? { left: Math.round(r.left), right: Math.round(r.right) } : null, cw: document.documentElement.clientWidth, fake: Math.round(document.getElementById("qa-chat")?.getBoundingClientRect().height ?? -1), page: document.documentElement.dataset.erPage };
  });
const fakeChat = (height) =>
  page.evaluate((h) => {
    let frame = document.getElementById("qa-chat");
    if (h === null) {
      frame?.parentElement?.remove();
      return true;
    }
    if (!frame) {
      const host = document.querySelector("ytd-watch-flexy #secondary-inner") || document.querySelector("ytd-watch-flexy #secondary");
      if (!host) return false;
      const wrap = document.createElement("div");
      wrap.id = "chat-container";
      frame = document.createElement("ytd-live-chat-frame");
      frame.id = "qa-chat";
      wrap.append(frame);
      host.prepend(wrap);
    }
    frame.style.cssText = `display:block;height:${h}px`;
    return true;
  }, height);
const FAKE = "fake 420 px ytd-live-chat-frame in #secondary (real chat isn't testable in CfT)";
const left = (x) => x.pill?.left === 16;
const right = (x) => x.pill && x.pill.right === x.cw - 16;
const noChat = await chatState();
check("A2 chat: a normal (non-live) watch page has no data-er-chat, pill bottom-right", !noChat.attr && right(noChat), noChat);
if (!(await fakeChat(420))) check(`A2 chat: visible live chat (${FAKE}) → data-er-chat, pill bottom-left`, null, "precondition: no #secondary to put the fake chat in");
else {
  const { value: on } = await until(chatState, (x) => x.attr && left(x), 3000, 250);
  check(`A2 chat: visible live chat (${FAKE}) → data-er-chat, pill bottom-left`, on.attr && left(on), on);
  await sleep(500);
  const chatFit = await geometry(["#movie_player"], PLAYER_BOX);
  check(`E1 chat (${FAKE}), 1366×600: the pill, if visible, sits bottom-left at least 8 px from the player and its control bar; hidden only while its corner is within 8 px of the player`, chatFit.pill ? fitOk(chatFit, "left") : null, chatFit.pill ? chatFit : "precondition: no pill");
  await fakeChat(48);
  const { value: collapsed } = await until(chatState, (x) => !x.attr, 3000, 250);
  check("A2 chat: chat collapsed to 48 px → data-er-chat cleared, pill back bottom-right", !collapsed.attr && right(collapsed), collapsed);
  await fakeChat(420);
  await until(chatState, (x) => x.attr, 3000, 250);
  await settingsApi(ctx).set({ hide: { chat: true } });
  const { value: hidden } = await until(chatState, (x) => !x.attr, 3000, 250);
  check("A2 chat: chat hidden by Errand's own chat option → data-er-chat cleared, pill bottom-right", !hidden.attr && hidden.fake === 0 && right(hidden), hidden);
  await settingsApi(ctx).set({ hide: { chat: false } });
  await until(chatState, (x) => x.attr, 3000, 250);
  await fakeChat(null);
  const { value: gone } = await until(chatState, (x) => !x.attr, 3000, 250);
  check("A2 chat: chat frame gone (what YouTube does on a non-live video) → data-er-chat cleared by the 1 s poll", !gone.attr && right(gone), gone);
}
await sleep(1500);
const pill = await page.evaluate(() => {
  const root = document.documentElement;
  const hadDark = root.hasAttribute("dark");
  const shadow = () => getComputedStyle(document.getElementById("er-pill")).boxShadow;
  const node = document.getElementById("er-pill");
  if (!node) return { pill: false };
  root.setAttribute("dark", "");
  const dark = shadow();
  root.removeAttribute("dark");
  const light = shadow();
  if (hadDark) root.setAttribute("dark", "");
  const p = node.getBoundingClientRect();
  const bar = document.querySelector("#movie_player .ytp-chrome-bottom")?.getBoundingClientRect();
  const overlap = bar && bar.height > 0 && bar.bottom <= innerHeight ? !(p.right <= bar.left || p.left >= bar.right || p.bottom <= bar.top || p.top >= bar.bottom) : null;
  return { pill: true, dark, light, pillRect: [p.left, p.top, p.width, p.height].map(Math.round), bar: bar ? [bar.left, bar.top, bar.width, bar.height].map(Math.round) : null, overlap, vh: innerHeight };
});
await page.screenshot({ path: join(OUT, "S4-pill-1366x600.png") });
check("S4 dark YouTube: pill gets a 1 px light ring over its shadow", pill.pill && /rgba\(255, 255, 255, 0\.14\) 0px 0px 0px 1px/.test(pill.dark) && !/255, 255, 255/.test(pill.light), pill);
check("F3 pill at 1366×600 doesn't overlap the player's control bar", pill.overlap === null ? null : !pill.overlap, pill.overlap === null ? `precondition: control bar not on screen at 1366×600 on the bot-check page; ${JSON.stringify(pill)}` : pill);

await W().evaluate(() => chrome.storage.local.remove("intent"));
await settingsApi(ctx).set({ stopAutoplay: true, endPrompt: true });
const PLAYS = "dQw4w9WgXcQ";
await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent("python tutorial playlist")}&sp=EgIQAw%253D%253D`, { waitUntil: "domcontentloaded" });
await sleep(4000);
const plId = await page.evaluate(() => [...document.querySelectorAll('a[href*="/watch"][href*="list=PL"]')].map((a) => new URL(a.href).searchParams.get("list"))[0]);
const lists = [["mix", `https://www.youtube.com/watch?v=${PLAYS}&list=RD${PLAYS}&start_radio=1`]];
if (plId) lists.push(["playlist", `https://www.youtube.com/watch?v=${PLAYS}&list=${plId}`]);
else check("F1 playlist tab keeps the flag", null, "precondition: no PL playlist found in search");
for (const [label, url] of lists) {
  const tab = await context.newPage();
  await tab.goto(url, { waitUntil: "domcontentloaded" });
  await consent(tab);
  await until(() => tab.evaluate((sel) => document.querySelector(`${sel}:not([style*="none"]) .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null, AUTOPLAY), (v) => v !== null, 15000, 300);
  await sleep(2500);
  await tab.evaluate(() => {
    const v = document.querySelector("video.html5-main-video");
    if (v) {
      v.muted = true;
      v.pause();
    }
  });
  const state = await tab.evaluate((sel) => {
    const button = document.querySelector(sel);
    const toggle = button?.querySelector(".ytp-autonav-toggle-button");
    const real = document.querySelector(`${sel}:not([style*="none"]) .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null;
    let simulated = false;
    if (toggle && real !== "true") {
      button.style.removeProperty("display");
      if ((button.getAttribute("style") || "").includes("none")) button.setAttribute("style", "");
      toggle.setAttribute("aria-checked", "true");
      simulated = true;
    }
    return { list: document.documentElement.hasAttribute("data-er-playlist"), real, simulated, checked: document.querySelector(`${sel}:not([style*="none"]) .ytp-autonav-toggle-button`)?.getAttribute("aria-checked") ?? null };
  }, AUTOPLAY);
  await W().evaluate(() => chrome.storage.local.set({ autoplayOff: true }));
  await sleep(3500);
  const kept = (await storage(ctx, "autoplayOff")).autoplayOff ?? null;
  const ready = state.list && state.checked === "true";
  check(`F1 a ${label} tab with its autoplay switch showing on (Errand leaves lists alone) doesn't clear the flag another tab set`, ready ? kept === true : null, ready ? { state, kept } : `precondition: ${label} tab not in list mode or no switch; ${JSON.stringify({ state, kept })}`);
  await tab.close();
}
const pillRect = () => page.evaluate(() => {
  const r = document.getElementById("er-pill")?.getBoundingClientRect();
  return r && r.width > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
});
const overlapPx = (a, b) => (a && b ? { x: Math.round(Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))), y: Math.round(Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))) } : null);
await W().evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 60 * 1000 } }));
await page.setViewportSize({ width: 1366, height: 600 });
await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent("lofi hip hop radio")}&sp=EgJAAQ%253D%253D`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 }).catch(() => {});
await sleep(1500);
await page.locator('ytd-video-renderer a#thumbnail[href^="/watch"]').first().click({ timeout: 8000 }).catch(() => {});
await page.waitForURL(/\/watch/, { timeout: 15000 }).catch(() => {});
await page.waitForSelector("ytd-live-chat-frame iframe", { state: "attached", timeout: 30000 }).catch(() => {});
await sleep(6000);
const chatFrame = await page.evaluate(() => {
  const r = document.querySelector("ytd-live-chat-frame iframe")?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
});
const chatDoc = page.frames().find((f) => /\/live_chat/.test(f.url()));
const chatInputIn = chatDoc
  ? await chatDoc
      .evaluate(() => {
        const node = [...document.querySelectorAll("#input-panel, yt-live-chat-message-input-renderer, yt-live-chat-restricted-participation-renderer")].find((n) => n.getBoundingClientRect().height > 0);
        const r = node?.getBoundingClientRect();
        if (!r) return { unsupported: /older version of your browser/i.test(document.body?.innerText || "") };
        return { tag: node.tagName.toLowerCase(), left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      })
      .catch(() => null)
  : null;
const chatInput = chatFrame && chatInputIn?.tag ? { tag: chatInputIn.tag, left: chatFrame.left + chatInputIn.left, top: chatFrame.top + chatInputIn.top, right: chatFrame.left + chatInputIn.right, bottom: chatFrame.top + chatInputIn.bottom } : null;
const chatPill = await pillRect();
const chat = { pill: chatPill, frame: chatFrame, frameBelowFold: chatFrame ? Math.round(chatFrame.bottom - (await page.evaluate(() => document.documentElement.clientHeight))) : null, input: chatInput, chatUnsupported: chatInputIn?.unsupported ?? null, overFrame: overlapPx(chatPill, chatFrame), overInput: overlapPx(chatPill, chatInput) };
console.log(`INFO A2 live chat 1366×600: ${JSON.stringify(chat)}`);
await page.screenshot({ path: join(OUT, "A2-pill-live-chat-1366x600.png") });
if (!chatPill || !chatFrame || !chatInput) check("A2 live stream with chat, 1366×600: the pill doesn't cover the chat input", null, `precondition: ${!chatFrame ? "no live chat frame" : !chatInput ? (chat.chatUnsupported ? "YouTube serves Chrome for Testing an 'older browser' page instead of live chat, no input to measure" : "chat input not found") : "no pill"}; ${JSON.stringify(chat)}`);
else check("A2 live stream with chat, 1366×600: the pill doesn't cover the chat input", !(chat.overInput.x > 0 && chat.overInput.y > 0), chat);

await context.addCookies([{ name: "PREF", value: "hl=he", domain: ".youtube.com", path: "/" }]);
await page.goto(resultsUrl, { waitUntil: "domcontentloaded" });
await page.waitForSelector('ytd-video-renderer a#thumbnail[href^="/watch"]', { timeout: 20000 }).catch(() => {});
await sleep(1500);
const rtlClicked = await page.locator(`ytd-video-renderer a#thumbnail[href*="${PLAYABLE}"]`).first().click({ timeout: 8000 }).then(() => true, () => false);
if (!rtlClicked) await page.goto(`https://www.youtube.com/watch?v=${PLAYABLE}`, { waitUntil: "domcontentloaded", referer: resultsUrl });
await page.waitForSelector("ytd-watch-metadata h1", { timeout: 15000 }).catch(() => {});
await page.waitForSelector("#er-reveal", { timeout: 10000 }).catch(() => {});
await sleep(2000);
const rtlDir = await page.evaluate(() => ({ body: document.body.getAttribute("dir"), html: document.documentElement.getAttribute("dir"), lang: document.documentElement.lang }));
const rtl = await geometry([...COVERED, "#er-reveal"], PLAYER_BOX);
await page.screenshot({ path: join(OUT, "A2-pill-rtl-1366x600.png") });
if (rtlDir.body !== "rtl" || !(await fakeChat(420))) check(`A2 RTL + visible live chat (${FAKE}) → pill bottom-right, away from the chat on the left`, null, `precondition: ${rtlDir.body !== "rtl" ? "YouTube did not switch to RTL" : "no #secondary"}`);
else {
  const { value: rtlChat } = await until(chatState, (x) => x.attr && right(x), 3000, 250);
  check(`A2 RTL + visible live chat (${FAKE}) → pill bottom-right, away from the chat on the left`, rtlChat.attr && right(rtlChat), rtlChat);
  const searchBox = page.locator('input[name="search_query"]').first();
  await searchBox.fill("rust ownership", { timeout: 8000 }).catch(() => {});
  await searchBox.press("Enter", { timeout: 5000 }).catch(() => {});
  await page.waitForURL(/\/results/, { timeout: 15000 }).catch(() => {});
  const navAt = Date.now();
  const { value: afterNav } = await until(chatState, (x) => !x.attr, 3000, 100);
  const navMs = Date.now() - navAt;
  check("A2 chat: in-app navigation away from the watch page clears data-er-chat", afterNav.page === "search" ? !afterNav.attr : null, afterNav.page === "search" ? { ...afterNav, clearedWithinMs: navMs } : `precondition: in-app search did not reach /results; ${JSON.stringify(afterNav)}`);
}
await context.clearCookies({ name: "PREF" });
const rtlName = "A2 RTL YouTube (hl=he, body[dir=rtl]) watch page: the pill, if visible, sits bottom-left clear of the mirrored title, #owner, player, control bar, Show recommendations; hidden only while its corner overlaps the player";
if (rtlDir.body !== "rtl" || !rtl.pill || rtl.missing.length) check(rtlName, null, `precondition: ${rtlDir.body !== "rtl" ? "YouTube did not switch to RTL" : !rtl.pill ? "no pill" : `not found: ${rtl.missing.join(", ")}`}; ${JSON.stringify({ rtlDir, rtl })}`);
else check(rtlName, fitOk(rtl, "left"), { rtlDir, rtl });
await openWatch(`https://www.youtube.com/watch?v=${PLAYABLE}`);
const endState = await page.evaluate(() => {
  document.getElementById("er-end")?.remove();
  const player = document.getElementById("movie_player");
  const video = player?.querySelector("video.html5-main-video");
  const why = { video: Boolean(video), ad: Boolean(player?.classList.contains("ad-showing")), page: document.documentElement.dataset.erPage, list: document.documentElement.hasAttribute("data-er-playlist") };
  video?.dispatchEvent(new Event("ended"));
  return { ...why, shown: Boolean(document.getElementById("er-end")) };
});
const endShown = endState.shown;
const covered = endShown
  ? await page.evaluate(() => {
      const b = document.querySelector("#er-end button")?.getBoundingClientRect();
      const top = b ? document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) : null;
      return top && !top.closest("#er-end") ? top.tagName.toLowerCase() : null;
    })
  : null;
const endName = "F6 end prompt buttons: Tab shows a ≥ 2 px outline on each, a mouse press shows none";
if (!endShown) check(endName, null, `precondition: the end prompt did not open; ${JSON.stringify(endState)}`);
else if (covered) check(endName, null, `precondition: YouTube's ${covered} sits over the player and the end prompt`);
else {
  const count = await page.locator("#er-end .er-actions > button").count();
  const kbs = [];
  for (let i = 1; i <= count; i++) kbs.push(await tabTo(`#er-end .er-actions > button:nth-child(${i})`));
  const mouse = await mouseFocus("#er-end button:not(.er-primary)");
  check(endName, count >= 2 && kbs.every((r) => r && visibleRing(r)) && mouse?.focused === true && mouse.style === "none", { count, kbs, mouse });
  await page.evaluate(() => document.getElementById("er-end")?.remove());
}
await finish(ctx, check);
save("v04-fixtures.json");
await context.close();
