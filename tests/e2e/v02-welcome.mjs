import { join } from "node:path";
import { launch, reporter, consent, searchVideoUrls, storage, sleep, OUT, QUERY, finish } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "welcome" });
const { context } = ctx;
await sleep(2000);

const welcomeTabs = context.pages().filter((p) => p.url().endsWith("/welcome.html"));
check("A1 install opens exactly one welcome tab", welcomeTabs.length === 1, `${welcomeTabs.length} tabs`);
const welcome = welcomeTabs[0];
await welcome.setViewportSize({ width: 1280, height: 900 });
await welcome.waitForTimeout(500);

const YT_TABS = "https://www.youtube.com/*";
const hostGranted = await welcome.evaluate((o) => (chrome.runtime.getManifest().host_permissions ?? []).includes(o), YT_TABS);
const stepsOf = (page) =>
  page.evaluate(() => {
    const steps = document.querySelector(".steps");
    const h1 = document.querySelector("h1");
    const button = document.getElementById("reloadTabs");
    return {
      stepsVisible: Boolean(steps?.getClientRects().length),
      items: [...document.querySelectorAll(".steps > li")].filter((li) => li.getClientRects().length).map((li) => li.id || li.dataset.i18n || ""),
      reloadText: document.querySelector('[data-i18n="welcomeReloadOpen"]')?.textContent ?? null,
      button: button ? { text: button.textContent, disabled: button.disabled, visible: Boolean(button.getClientRects().length) } : null,
      h1: h1?.getClientRects().length ? h1.textContent : null,
      title: document.title,
    };
  });
const customLine = (page) => page.evaluate(() => {
  const node = document.getElementById("custom");
  return node ? { visible: Boolean(node.getClientRects().length), hidden: node.hidden, describedBy: document.querySelector("fieldset").getAttribute("aria-describedby") } : null;
});
const first = await stepsOf(welcome);
const firstCustom = await customLine(welcome);
check("A3 first run: the custom-settings line is hidden, the choices aren't described by it", firstCustom?.visible === false && firstCustom.describedBy === null, firstCustom);
const welcomeTitle = await welcome.evaluate(() => chrome.i18n.getMessage("welcomeTitle"));
check("P6 first run: steps and the title shown", first.stepsVisible && first.items[0] === "pin" && first.h1 === welcomeTitle, first);
check(
  "P14 first run with 0 YouTube tabs: no reload step, no button",
  hostGranted ? first.button === null && first.items.join() === "pin" : null,
  hostGranted ? first : `manifest has no host_permissions: P14 waits for X6; old text step shown=${Boolean(first.reloadText)}`,
);
if (!hostGranted) check("P14 off: the old reload text step still shows", Boolean(first.reloadText) && first.button === null, first);

const before = await storage(ctx, "settings");
check("A4 nothing written on load", before.settings === undefined, JSON.stringify(before));

const lines = () => welcome.locator("#lines li").allTextContents();
const linesAsk = await lines();
const readSettings = () => welcome.evaluate(() => chrome.storage.local.get("settings").then((d) => d.settings));

const results = {};
for (const id of ["shorts", "subs", "ask"]) {
  const t0 = Date.now();
  await welcome.locator(`label.choice:has(input[value="${id}"])`).click();
  let s;
  for (let i = 0; i < 20; i++) {
    s = await readSettings();
    if (s && (id !== "ask" || s.homeTarget === "ask") && (id !== "shorts" || s.homeTarget === "feed") && (id !== "subs" || s.homeTarget === "subs")) break;
    await sleep(25);
  }
  const ms = Date.now() - t0;
  const l = await lines();
  results[id] = { s, l, ms };
  await welcome.screenshot({ path: join(OUT, `A-welcome-${id}.png`), fullPage: true });
  const preset = await welcome.evaluate((pid) => globalThis.ErrandLib.PRESETS[pid], id);
  const matches = s && Object.entries(preset).every(([k, v]) => (k === "hide" ? Object.entries(v).every(([hk, hv]) => s.hide[hk] === hv) : s[k] === v));
  check(`A5 click "${id}" writes preset to storage.local`, Boolean(matches), `${ms} ms after click; homeTarget=${s?.homeTarget} related=${s?.hide?.related} comments=${s?.hide?.comments} stopAutoplay=${s?.stopAutoplay} endPrompt=${s?.endPrompt}`);
  check(`A5 "${id}" lines: 3 items`, l.length === 3, l.join(" | "));
}
check("A5 lines change shorts vs ask", results.shorts.l.join() !== linesAsk.join(), results.shorts.l[0]);
check("A5 lines change subs vs ask", results.subs.l[0] !== linesAsk[0] && results.subs.l[1] === linesAsk[1], results.subs.l[0]);
check("A5 back to ask restores ask lines", results.ask.l.join() === linesAsk.join());
check("A5 opt-in keys untouched", results.shorts.s.mode === "normal" || results.shorts.s.mode !== undefined, `mode=${results.shorts.s.mode} metrics=${results.shorts.s.hide.metrics}`);

await welcome.locator('label.choice:has(input[value="shorts"])').click();
await sleep(200);
await welcome.locator("#open").click();
await welcome.waitForURL(/youtube\.com/, { timeout: 20000 });
check("A3 Open YouTube navigates the same tab", welcome.url().startsWith("https://www.youtube.com/"), welcome.url());
const yt = welcome;
await consent(yt);
await yt.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
await sleep(5000);
const home = await yt.evaluate(() => ({
  url: location.pathname,
  showHome: document.documentElement.hasAttribute("data-er-show-home"),
  feedVisible: Boolean(document.querySelector('ytd-browse[page-subtype="home"]')?.getClientRects().length),
  questionVisible: Boolean(document.getElementById("er-intent")?.getClientRects().length) && getComputedStyle(document.getElementById("er-intent")).display !== "none",
  shortsLinks: [...document.querySelectorAll('a[href^="/shorts/"]')].filter((a) => a.getClientRects().length > 0).length,
  feedItems: document.querySelectorAll('ytd-browse[page-subtype="home"] ytd-rich-item-renderer').length,
}));
await yt.screenshot({ path: join(OUT, "A-shorts-home.png") });
check("A3 'Only no Shorts': home feed visible, no question", home.url === "/" && home.showHome && home.feedVisible && !home.questionVisible, home);
check("A3 'Only no Shorts': no visible Shorts on home", home.shortsLinks === 0, `${home.shortsLinks} visible /shorts/ links, ${home.feedItems} feed items (signed out may show an empty feed)`);

const urls = await searchVideoUrls(yt, QUERY, 3);
await yt.goto(urls[0], { waitUntil: "domcontentloaded" });
await sleep(6000);
await yt.mouse.wheel(0, 900);
await sleep(3500);
const watch = await yt.evaluate(() => {
  const vis = (s) => Boolean(document.querySelector(s)?.getClientRects().length);
  return {
    related: vis("ytd-watch-flexy #related"),
    comments: vis("ytd-comments#comments"),
    reveal: Boolean(document.getElementById("er-reveal")),
    commentsBtn: Boolean(document.getElementById("er-comments")),
    noAutoplayAttr: document.documentElement.hasAttribute("data-er-no-autoplay"),
  };
});
await yt.screenshot({ path: join(OUT, "A-shorts-watch.png") });
check("A3 'Only no Shorts': related + comments visible, no Errand buttons", watch.related && watch.comments && !watch.reveal && !watch.commentsBtn, watch);

const w2 = await context.newPage();
await w2.goto(`chrome-extension://${ctx.extId}/welcome.html`);
await w2.waitForTimeout(500);
const checkedOnReopen = await w2.evaluate(() => document.querySelector('input[name="preset"]:checked')?.value ?? null);
check("A4 reopened page shows stored preset", checkedOnReopen === "shorts", `checked=${checkedOnReopen}`);
await w2.locator('label.choice:has(input[value="subs"])').click();
await sleep(300);
await w2.close();
await yt.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
await yt.waitForURL(/feed\/subscriptions/, { timeout: 10000 }).catch(() => {});
await sleep(2000);
await yt.screenshot({ path: join(OUT, "A-subs-landing.png") });
check("A4 'Subscriptions first': youtube.com lands on /feed/subscriptions", yt.url().includes("/feed/subscriptions"), yt.url());

const yt2 = await context.newPage();
await yt2.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY)}`, { waitUntil: "domcontentloaded" });
await sleep(2000);
const mark = (page) => page.evaluate(() => (window.__erMark = 1));
const marked = (page) => page.evaluate(() => window.__erMark === 1).catch(() => null);

const again = await context.newPage();
await again.goto(`chrome-extension://${ctx.extId}/welcome.html?again`);
await again.waitForTimeout(600);
const a = await stepsOf(again);
const lookAgain = await again.evaluate(() => chrome.i18n.getMessage("lookAgain"));
check("P6 ?again hides the first-run steps", !a.stepsVisible && a.items.length === 0, a);
check('P6 ?again: no "Errand is on" title; heading and tab title are "Choose another look"', a.h1 === lookAgain && a.title === lookAgain, a);
check("P14 ?again: no reload button even with 2 YouTube tabs open", a.button === null, a);
const againPreset = await again.evaluate(() => document.querySelector('input[name="preset"]:checked')?.value ?? null);
const againCustom = await customLine(again);
check("A3 ?again on a preset (subs): the custom-settings line is hidden", againPreset === "subs" && againCustom?.visible === false && againCustom.describedBy === null, { againPreset, ...againCustom });
await again.locator('label.choice:has(input[value="ask"])').click();
let againSettings;
for (let i = 0; i < 40; i++) {
  againSettings = (await storage(ctx, "settings")).settings;
  if (againSettings?.homeTarget === "ask") break;
  await sleep(50);
}
check("P6 ?again: presets apply", againSettings?.homeTarget === "ask", `homeTarget=${againSettings?.homeTarget}`);
await again.locator('label.choice:has(input[value="subs"])').click();
for (let i = 0; i < 40 && (await storage(ctx, "settings")).settings?.homeTarget !== "subs"; i++) await sleep(50);
await again.close();

const defaultsPage = await context.newPage();
await defaultsPage.goto(`chrome-extension://${ctx.extId}/popup.html`);
const savedSettings = await defaultsPage.evaluate(() => chrome.storage.local.get("settings").then((d) => d.settings));
await defaultsPage.evaluate(() => chrome.storage.local.set({ settings: globalThis.ErrandLib.DEFAULTS }));
await defaultsPage.goto(`chrome-extension://${ctx.extId}/welcome.html?again`);
await defaultsPage.waitForTimeout(600);
const defaultsView = await defaultsPage.evaluate(() => ({ checked: document.querySelector('input[name="preset"]:checked')?.value ?? null, lines: document.querySelectorAll("#lines li").length }));
const defaultsCustom = await customLine(defaultsPage);
check("A3 ?again on default settings: ask ticked, 3 lines, the custom-settings line hidden", defaultsView.checked === "ask" && defaultsView.lines === 3 && defaultsCustom?.visible === false && defaultsCustom.describedBy === null, { ...defaultsView, ...defaultsCustom });
await defaultsPage.evaluate(() => chrome.storage.local.set({ settings: globalThis.ErrandLib.mergeSettings({ homeTarget: "subs", shortsMode: "block", hide: { comments: false } }) }));
await defaultsPage.reload();
await defaultsPage.waitForTimeout(600);
const customShown = await customLine(defaultsPage);
check('A3 ?again on custom settings: the line shows and the choices have aria-describedby="custom"', customShown?.visible === true && customShown.describedBy === "custom", customShown);
await defaultsPage.locator('label.choice:has(input[value="ask"])').click();
await defaultsPage.waitForTimeout(300);
const customPicked = await customLine(defaultsPage);
check("A3 after a pick: the line hides and aria-describedby is gone", customPicked?.visible === false && customPicked.describedBy === null, customPicked);
await defaultsPage.evaluate((s) => chrome.storage.local.set({ settings: s }), savedSettings);
await defaultsPage.close();

const plain = await context.newPage();
await plain.goto(`chrome-extension://${ctx.extId}/welcome.html`);
await plain.waitForTimeout(600);
const p = await stepsOf(plain);
check("P6 plain URL shows the steps", p.stepsVisible && p.items[0] === "pin" && p.h1 === welcomeTitle, p);
if (!hostGranted) {
  check("P14 2 YouTube tabs: button shows N=2", null, "manifest has no host_permissions: P14 waits for X6");
  check("P14 click reloads both YouTube tabs, not the welcome tab", null, "manifest has no host_permissions: P14 waits for X6");
} else {
  const label2 = await plain.evaluate(() => chrome.i18n.getMessage("welcomeReloadTabs", ["2"]));
  check("P14 2 YouTube tabs: button shows N=2", p.button?.visible && p.button.text === label2 && !p.button.disabled && p.reloadText === null, p);
  await Promise.all([mark(yt), mark(yt2), mark(plain)]);
  await plain.locator("#reloadTabs").click();
  let gone = [];
  for (let i = 0; i < 40; i++) {
    gone = await Promise.all([marked(yt), marked(yt2)]);
    if (gone.every((m) => m === false)) break;
    await sleep(250);
  }
  const welcomeKept = await marked(plain);
  const done = await stepsOf(plain);
  const doneLabel = await plain.evaluate(() => chrome.i18n.getMessage("welcomeReloadDone"));
  check("P14 click reloads both YouTube tabs, not the welcome tab", gone.every((m) => m === false) && welcomeKept === true, { ytMarkAfter: gone, welcomeMark: welcomeKept });
  check("P14 after the click: Reloaded, disabled", done.button?.text === doneLabel && done.button.disabled, done);
}
await plain.close();
await yt2.close();

const allTargets = async () => (await (await fetch(`http://127.0.0.1:${ctx.port}/json/list`)).json()).map((t) => `${t.type}:${t.url}`);
const beforeReload = (await allTargets()).filter((u) => u.includes("welcome.html")).length;
const swBefore = (await allTargets()).filter((u) => u.startsWith("service_worker")).length;
const helper = await context.newPage();
await helper.goto(`chrome-extension://${ctx.extId}/popup.html`);
await helper.evaluate(() => chrome.storage.local.set({ reloadMarker: Date.now() }));
await helper.evaluate(() => setTimeout(() => chrome.runtime.reload(), 50)).catch(() => {});
let swBack = false;
for (let i = 0; i < 30 && !swBack; i++) {
  await sleep(500);
  swBack = (await allTargets()).some((u) => u.startsWith("service_worker:chrome-extension://"));
}
console.log("SW back after reload:", swBack);
await sleep(3000);
const afterReload = await allTargets();
console.log("targets after reload:", afterReload);
const welcomeAfter = afterReload.filter((u) => u.includes("welcome.html")).length;
const probe = await context.newPage();
const after = await probe.goto(`chrome-extension://${ctx.extId}/popup.html`).then(() => probe.waitForTimeout(500)).then(() => probe.evaluate(() => chrome.storage.local.get(["settings", "reloadMarker"]))).catch((e) => ({ err: String(e).split("\n")[0] }));
if (after.err) console.log("extension page after reload:", after.err);
await probe.close();
check("A1 extension reload (update) opens no welcome tab", !swBack ? null : !helper.isClosed() ? false : welcomeAfter === 0, `helper tab closed by reload=${helper.isClosed()}; SW targets before=${swBefore}; welcome tabs before=${beforeReload} after=${welcomeAfter}; targets after: ${afterReload.join(", ")}`);
check("A1 settings survive reload", !swBack ? null : after.settings?.homeTarget === "subs" && Boolean(after.reloadMarker), `homeTarget=${after.settings?.homeTarget}`);

await finish(ctx, check);
save("A-results.json");
await context.close();
