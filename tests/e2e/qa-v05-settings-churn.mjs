// qa-tester 0.5.0: settings churn. Three YouTube tabs (home, search, watch) stay open while 120 random
// settings writes land in 60 s (mode, shorts mode, home target, hide toggles, end mode, pause on/off).
// Then settles on the defaults and checks: the promise holds in each tab, no duplicate er-* nodes,
// listener / node growth on the watch tab, no false "!", no Errand errors.
import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, healthOf, newTab, finish, searchVideoUrls } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "qa-v05-settings-churn" });
const { context } = ctx;
await closeWelcome(ctx);
const { set, preset } = settingsApi(ctx);
const first = context.pages()[0] || (await context.newPage());
const [watchUrl] = await searchVideoUrls(first, undefined, 2);
const tabs = {};
for (const [kind, url] of [["home", "https://www.youtube.com/"], ["search", `https://www.youtube.com/results?search_query=${encodeURIComponent("swiftui navigation stack tutorial")}`], ["watch", watchUrl]]) {
  const t = await newTab(ctx);
  await t.page.goto(url, { waitUntil: "domcontentloaded" });
  await consent(t.page);
  tabs[kind] = t;
}
await sleep(6000);
const cdp = await context.newCDPSession(tabs.watch.page);
await cdp.send("Performance.enable");
await cdp.send("HeapProfiler.enable");
const metrics = async () => {
  await cdp.send("HeapProfiler.collectGarbage");
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners };
};
const erNodes = (p) => p.evaluate(() => Object.fromEntries(["er-intent", "er-pill", "er-reveal", "er-comments", "er-strict-note", "er-end"].map((id) => [id, document.querySelectorAll(`#${id}`).length]))).catch(() => null);
const m0 = await metrics();
const e0 = await erNodes(tabs.watch.page);

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const bangs = [];
const ROUNDS = Number(process.env.ROUNDS || 1);
const rounds = [];
for (let round = 0; round < ROUNDS; round++) {
for (let i = 0; i < 120; i++) {
  const r = Math.random();
  if (r < 0.1) await ctx.worker.evaluate(() => chrome.storage.local.set({ pausedUntil: Date.now() + 15 * 60000 }));
  else if (r < 0.2) await ctx.worker.evaluate(() => chrome.storage.local.remove("pausedUntil"));
  else if (r < 0.3) await preset(pick(["ask", "shorts", "calm"]).replace("calm", "ask"));
  else
    await set(
      pick([
        { mode: pick(["relaxed", "strict", "auto"]) },
        { shortsMode: pick(["watch", "block", "show"]) },
        { homeTarget: pick(["ask", "subs", "wl", "feed"]) },
        { hide: { related: Math.random() < 0.5, comments: Math.random() < 0.5 } },
        { endPrompt: Math.random() < 0.5, stopAutoplay: Math.random() < 0.5 },
      ]),
    );
  await sleep(500);
  if (i % 20 === 19) {
    for (const [kind, t] of Object.entries(tabs)) {
      const h = await healthOf(ctx, t.tabId);
      if (h.badge === "!") bangs.push({ i, kind, missing: h.entry?.missing });
    }
  }
}
await ctx.worker.evaluate(() => chrome.storage.local.remove("pausedUntil"));
await preset("ask");
await set({ mode: "relaxed" });
await sleep(4000);
rounds.push({ round: round + 1, ...(await metrics()), er: await erNodes(tabs.watch.page) });
console.log(`INFO round ${round + 1}: ${JSON.stringify(rounds.at(-1))}`);
}
const m1 = await metrics();
const e1 = await erNodes(tabs.watch.page);
const state = {
  home: await tabs.home.page.evaluate(() => ({ q: Boolean(document.getElementById("er-intent")?.getClientRects().length), n: document.querySelectorAll("#er-intent").length })),
  search: await tabs.search.page.evaluate(() => [...document.querySelectorAll('a[href^="/shorts/"]')].filter((a) => a.getClientRects().length > 0 && getComputedStyle(a).visibility !== "hidden").length),
  watch: await tabs.watch.page.evaluate(() => ({ related: [...document.querySelectorAll("#related")].some((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden"), reveal: document.querySelectorAll("#er-reveal").length, note: document.querySelectorAll("#er-strict-note").length })),
};
check("settings churn: after 120 writes and back to defaults, home shows one question", state.home.q && state.home.n === 1, state.home);
check("settings churn: search shows no Shorts links", state.search === 0, { visibleShorts: state.search });
check("settings churn: watch has related hidden, one reveal button, no strict line", !state.watch.related && state.watch.reveal === 1 && state.watch.note === 0, state.watch);
check("settings churn: no duplicate er-* nodes in the watch tab", e1 && Object.values(e1).every((n) => n <= 1), { before: e0, after: e1 });
const last = rounds.at(-1);
const prev = rounds.at(-2) || m0;
check(`settings churn: growth is bounded — the last of ${ROUNDS} rounds (120 writes each) adds < 300 listeners and < 3000 nodes`, last.listeners - prev.listeners < 300 && last.nodes - prev.nodes < 3000, { m0, rounds });
const finalBadges = {};
for (const [kind, t] of Object.entries(tabs)) finalBadges[kind] = (await healthOf(ctx, t.tabId)).badge;
check("settings churn: no '!' on any tab at the end (relaxed/defaults)", Object.values(finalBadges).every((b) => b !== "!"), { finalBadges, during: bangs });
console.log(`INFO '!' samples during churn: ${JSON.stringify(bangs)}`);
await finish(ctx, check);
save("qa-v05-settings-churn.json");
await context.close();
process.exit();
