import { readFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, sleep, OUT, setLang, resetLang, closeWelcome, openRealPopup } from "./harness.mjs";

const { check, save } = reporter();
const LOCALES = (process.env.LOCALES || "en-US,de-DE,ru-RU,es-ES,pt-BR").split(",");
const FOLD = 600;
const messages = (locale) => {
  const dir = { en: "en", de: "de", ru: "ru", es: "es", pt: "pt_BR" }[locale.slice(0, 2)];
  return JSON.parse(readFileSync(new URL(`../../_locales/${dir}/messages.json`, import.meta.url), "utf8"));
};

let FRONT = null;
const health = (missing) => async (p) => {
  await p.evaluate(async ({ m, tabId }) => {
    await chrome.storage.session.set({ health: { [tabId]: { page: "watch", missing: m, ts: Date.now() } } });
  }, { m: missing, tabId: FRONT });
};

const withStats = (settings) => (p) =>
  p.evaluate((s) => {
    const L = globalThis.ErrandLib;
    return chrome.storage.local.set({ settings: { ...L.DEFAULTS, ...s }, stats: { [L.dayKey(new Date())]: { done: 12, closed: 9 } }, rateNote: { shown: 1, done: true } });
  }, settings);

const STATES = {
  day1: async (p) => {
    await p.evaluate(() => chrome.storage.session.remove("health"));
    await p.evaluate(() => chrome.storage.local.clear());
  },
  returning: async (p) => {
    await withStats({})(p);
    await health([])(p);
  },
  returningBroken: async (p) => {
    await withStats({})(p);
    await health(["player", "related", "comments", "autoplay", "endscreen", "shorts", "home", "results"])(p);
  },
  updateNote: async (p) => {
    await withStats({})(p);
    await health([])(p);
    await p.evaluate(() => chrome.storage.local.set({ updateNote: { version: "0.3", shown: 0 } }));
  },
  strictAuto: async (p) => {
    await withStats({ mode: "auto", strictStart: "00:00", strictEnd: "23:59", strictDays: [0, 1, 2, 3, 4, 5, 6] })(p);
    await health([])(p);
  },
};

const measure = (p) => p.evaluate(() => {
  const box = (id) => {
    const node = document.getElementById(id);
    if (!node || node.hidden || !node.getClientRects().length) return null;
    const r = node.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom + window.scrollY), text: node.textContent };
  };
  return {
    ui: chrome.i18n.getUILanguage(),
    height: document.documentElement.scrollHeight,
    hScroll: document.documentElement.scrollWidth > window.innerWidth,
    health: box("health"),
    healthCls: document.getElementById("health").className,
    report: box("report"),
    reportHref: document.getElementById("report").href,
    strictOff: box("strictOff"),
    rate: box("rate"),
    rateHref: document.getElementById("rate").href,
    copy: box("copyLink"),
    copyHref: document.getElementById("copyLink").href,
    status: getComputedStyle(document.getElementById("status")).fontWeight,
    days: [...document.querySelectorAll("#days label")].filter((l) => l.getClientRects().length).map((l) => { const r = l.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }),
  };
});

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const REAL_STATES = {
  fresh: {},
  week: { stats: 12 },
  ok: { stats: 12, health: [] },
  paused: { stats: 12, health: [], paused: true },
  update: { stats: 12, health: [], updateNote: { version: "0.4", shown: 0 } },
  rate: { stats: 12, health: [], rate: true },
  warn: { stats: 12, health: ["related", "comments"] },
  strict: { stats: 12, health: [], settings: { mode: "strict" } },
  strictAuto: { stats: 12, health: [], settings: { mode: "auto", strictStart: "00:00", strictEnd: "23:59", strictDays: ALL_DAYS } },
  schedule: { stats: 12, health: [], settings: { mode: "auto", strictStart: "23:58", strictEnd: "23:59", strictDays: ALL_DAYS } },
  warnWatch: { stats: 12, health: ["player", "related", "comments", "autoplay", "endscreen", "shorts"] },
};

async function realPopupHeights(ctx, locale) {
  const front = await ctx.context.newPage();
  await front.goto("about:blank");
  const out = [];
  for (const theme of ["light", "dark"]) {
    for (const [state, spec] of Object.entries(REAL_STATES)) {
      const pop = await openRealPopup(ctx, front);
      await pop.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
      await pop.eval(async ({ stats, health, paused, updateNote, rate, settings }) => {
        const L = globalThis.ErrandLib;
        await chrome.storage.local.clear();
        await chrome.storage.session.remove("health");
        const data = { settings: { ...L.DEFAULTS, mode: "relaxed", ...(settings || {}) } };
        if (stats) data.stats = { [L.dayKey(new Date())]: { done: stats, closed: 3 } };
        if (!rate) data.rateNote = { shown: 1, done: true };
        if (paused) data.pausedUntil = Date.now() + 10 * 60 * 1000;
        if (updateNote) data.updateNote = updateNote;
        await chrome.storage.local.set(data);
        if (health) {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          await chrome.storage.session.set({ health: { [tab.id]: { page: "watch", missing: health, ts: Date.now() } } });
        }
      }, spec);
      await pop.close();
      const real = await openRealPopup(ctx, front);
      await real.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
      await sleep(400);
      const m = await real.eval(() => ({
        height: document.documentElement.scrollHeight,
        inner: innerHeight,
        width: innerWidth,
        dataState: document.body.dataset.state,
        week: !document.getElementById("week").hidden,
        weekShown: document.getElementById("week").getClientRects().length > 0,
        slot: document.getElementById("health").hidden ? null : document.getElementById("health").className,
        schedule: !document.getElementById("schedule").hidden,
        dark: matchMedia("(prefers-color-scheme: dark)").matches,
        ui: chrome.i18n.getUILanguage(),
      }));
      await real.screenshot(join(OUT, `real-popup-${locale}-${theme}-${state}.png`));
      await real.close();
      out.push({ theme, state, gate: !spec.info, ...m });
    }
  }
  await front.close();
  return out;
}

try {
  for (const locale of LOCALES) {
    setLang(locale);
    const M = messages(locale);
    const ctx = await launch({ name: `polish-${locale}`, locale, width: 340, height: FOLD });
    await closeWelcome(ctx);
    const front = ctx.context.pages()[0] || (await ctx.context.newPage());
    await front.bringToFront();
    const [p] = await Promise.all([ctx.context.waitForEvent("page"), ctx.worker.evaluate((url) => chrome.tabs.create({ url, active: false }), `chrome-extension://${ctx.extId}/popup.html`)]);
    await p.waitForLoadState("load");
    FRONT = await p.evaluate(() => chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => t.id));
    if (FRONT === (await p.evaluate(() => chrome.tabs.getCurrent().then((t) => t.id)))) throw new Error("popup tab became the active tab; the health fixture needs a different active tab");
    await p.addInitScript(() => {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text) => {
        globalThis.__copied = text;
        return write(text);
      };
    });
    await p.setViewportSize({ width: 340, height: FOLD });
    await p.reload();
    await sleep(500);
    for (const theme of ["light", "dark"]) {
      await p.emulateMedia({ colorScheme: theme });
      for (const [state, prep] of Object.entries(STATES)) {
        await prep(p);
        await front.bringToFront();
        await p.reload();
        await sleep(600);
        await p.bringToFront();
        const m = await measure(p);
        const shot = join(OUT, `popup-${locale}-${theme}-${state}.png`);
        await p.screenshot({ path: shot });
        const tag = `${locale} ${theme} ${state}`;
        check(`K1 ${tag}: Report above the ${FOLD}px fold`, Boolean(m.report) && m.report.bottom <= FOLD && m.ui.slice(0, 2) === locale.slice(0, 2), `report=${JSON.stringify(m.report)} h=${m.height} ui=${m.ui} → ${shot}`);
        check(`K3 ${tag}: Report link carries version diagnostics`, /entry\.870279470=0\.\d+\.\d+/.test(m.reportHref), m.reportHref.slice(0, 160));
        if (state === "returningBroken") check(`K4 ${tag}: the '!' card shows and Report stays above the fold`, m.healthCls === "warn" && Boolean(m.report) && m.report.bottom <= FOLD, JSON.stringify({ health: m.health, cls: m.healthCls, report: m.report }));
        if (state === "updateNote") check(`S6 ${tag}: update note in #health, Report above the fold`, Boolean(m.health?.text.includes(M.noteUpdatedLink.message)) && Boolean(m.report) && m.report.bottom <= FOLD, JSON.stringify({ health: m.health, report: m.report }));
        if (state === "strictAuto") check(`K2 ${tag}: Turn strict off above the fold`, Boolean(m.strictOff) && m.strictOff.bottom <= FOLD, JSON.stringify(m.strictOff));
        check(`P ${tag}: Rate and Copy link in the footer, store hrefs`, Boolean(m.rate && m.copy) && m.rateHref.endsWith("jhpaobkpbnidoaemnkojmkmnddoegdhg/reviews") && m.copyHref.endsWith("jhpaobkpbnidoaemnkojmkmnddoegdhg") && !m.hScroll && m.rate.text === M.rateErrand.message && m.copy.text === M.copyLink.message, JSON.stringify({ rate: m.rate, copy: m.copy, h: m.height }));
        check(`N ${tag}: status 600, day toggles >= 24x24`, Number(m.status) === 600 && m.days.every(([w, h]) => w >= 24 && h >= 24), JSON.stringify({ status: m.status, days: m.days }));
      }
    }
    await p.click("#copyLink");
    await sleep(300);
    const copied = await p.evaluate(async () => ({ text: document.getElementById("copyLink").textContent, live: document.getElementById("copyLink").getAttribute("aria-live"), clip: globalThis.__copied ?? null, url: location.href }));
    await sleep(2200);
    const reverted = await p.evaluate(() => document.getElementById("copyLink").textContent);
    check(`P2 ${locale}: Copy link puts STORE_URL on the clipboard, says Copied, reverts`, copied.clip === "https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg" && copied.text === M.copied.message && copied.live === "polite" && reverted === M.copyLink.message && copied.url.endsWith("/popup.html"), JSON.stringify({ copied, reverted }));
    for (const r of await realPopupHeights(ctx, locale)) {
      const tag = `${locale} ${r.theme} ${r.state}`;
      const themed = r.dark === (r.theme === "dark") && r.ui.slice(0, 2) === locale.slice(0, 2);
      const shaped = { fresh: !r.week && !r.slot, week: r.week && !r.slot, ok: r.slot === "ok", paused: r.dataState === "paused", update: r.slot === "note", rate: r.slot === "note", warn: r.slot === "warn" && !r.weekShown, strict: r.dataState === "strict" && !r.schedule, strictAuto: r.dataState === "strict" && r.schedule, schedule: r.dataState === "on" && r.schedule, warnWatch: r.slot === "warn" && !r.weekShown }[r.state];
      if (r.gate) check(`F2 ${tag}: real popup scrollHeight <= ${FOLD}`, themed && shaped && r.height <= FOLD, JSON.stringify(r));
      else console.log(`INFO F2 ${tag}: real popup scrollHeight ${r.height} (may scroll) ${JSON.stringify(r)}`);
    }
    const errs = [...ctx.errors];
    check(`${locale}: no extension errors`, errs.length === 0, errs);
    await ctx.context.close();
  }
} finally {
  console.log("AppleLanguages reset:", resetLang());
}
save("polish-popup-fold.json");
