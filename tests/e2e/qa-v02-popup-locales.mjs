import { join } from "node:path";
import { launch, reporter, sleep, OUT, setLang, resetLang, closeWelcome } from "./harness.mjs";

const { check, save } = reporter();
const LOCALES = (process.env.LOCALES || "en-US,ru-RU,es-ES,pt-BR,de-DE").split(",");
const MISSING = ["player", "related", "comments", "autoplay", "endscreen", "shorts", "home", "results"];
let FRONT = null;

const STATES = {
  default: async (p) => {
    await p.evaluate(() => chrome.storage.session.remove("health"));
    await p.evaluate(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, mode: "auto" }, stats: { [globalThis.ErrandLib.dayKey(new Date())]: { done: 12, closed: 9 } } }));
  },
  health: async (p) => {
    await p.evaluate(async ({ missing, tabId }) => {
      await chrome.storage.local.set({ settings: globalThis.ErrandLib.DEFAULTS });
      await chrome.storage.session.set({ health: { [tabId]: { page: "watch", missing, ts: Date.now() } } });
    }, { missing: MISSING, tabId: FRONT });
  },
  paused: async (p) => {
    await p.evaluate(() => chrome.storage.local.set({ pausedUntil: Date.now() + 14 * 60 * 1000 }));
  },
  countdown: async (p) => {
    await p.evaluate(() => chrome.storage.local.remove(["pausedUntil", "pauseStartsAt"]));
  },
  strictAuto: async (p) => {
    await p.evaluate(() => chrome.storage.local.remove(["pausedUntil", "pauseStartsAt"]).then(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, mode: "auto", strictStart: "00:00", strictEnd: "23:59", strictDays: [0, 1, 2, 3, 4, 5, 6] } })));
  },
  strictAlways: async (p) => {
    await p.evaluate(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, mode: "strict" } }));
  },
  strictClean: async (p) => {
    await p.evaluate(() => chrome.storage.session.remove("health").then(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, mode: "strict" } })));
  },
  strictLater: async (p) => {
    await p.evaluate(() => chrome.storage.local.remove(["strictOffAt"]).then(() => chrome.storage.local.set({ settings: { ...globalThis.ErrandLib.DEFAULTS, mode: "auto", strictStart: "23:58", strictEnd: "23:59", strictDays: [0, 1, 2, 3, 4, 5, 6] } })));
  },
};

const measure = (p) => p.evaluate(async (frontTab) => {
  const W = document.documentElement.clientWidth;
  const over = [];
  for (const node of document.querySelectorAll("body *")) {
    if (node.closest("[hidden]") || !node.getClientRects().length) continue;
    const r = node.getBoundingClientRect();
    if (r.width <= 1 && r.height <= 1) continue;
    if (r.right > W + 0.5 || r.left < -0.5) over.push(`${node.tagName}#${node.id} right=${Math.round(r.right)}`);
    const tag = node.tagName;
    if ((tag === "BUTTON" || tag === "A" || tag === "SPAN" || tag === "P" || tag === "H1" || tag === "H2" || tag === "SUMMARY") && node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0) over.push(`${tag}#${node.id} text overflow ${node.scrollWidth}>${node.clientWidth} "${node.textContent.slice(0, 40)}"`);
  }
  const canvas = document.createElement("canvas").getContext("2d");
  const clipped = [];
  for (const sel of document.querySelectorAll("select")) {
    if (!sel.getClientRects().length) continue;
    const cs = getComputedStyle(sel);
    canvas.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const arrow = cs.appearance === "none" ? 0 : 16;
    const room = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - arrow;
    for (const opt of sel.options) {
      const w = canvas.measureText(opt.textContent).width;
      if (w > room) clipped.push(`${sel.id}:"${opt.textContent}" ${Math.round(w)}>${Math.round(room)}`);
    }
  }
  const rowsWrapped = [...document.querySelectorAll("label.row")].filter((l) => l.getClientRects().length).map((l) => {
    const span = l.querySelector("span");
    const ctrl = l.querySelector("select, input");
    const a = span?.getBoundingClientRect();
    const b = ctrl?.getBoundingClientRect();
    return a && b && a.right > b.left + 0.5 ? `${span.textContent} overlaps control` : null;
  }).filter(Boolean);
  const empty = [...document.querySelectorAll("[data-i18n]")].filter((n) => !n.textContent.trim()).map((n) => n.dataset.i18n);
  const lines = (node) => {
    if (!node || !node.getClientRects().length) return null;
    return Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight));
  };
  const shorts = document.getElementById("shortsMode");
  const optionWidths = Object.fromEntries([...shorts.options].map((o) => [o.value, Math.round(canvas.measureText(o.textContent).width)]));
  const L = globalThis.ErrandLib;
  const now = new Date();
  const { settings, pausedUntil } = await chrome.storage.local.get(["settings", "pausedUntil"]);
  const merged = L.mergeSettings(settings);
  const { health = {} } = await chrome.storage.session.get("health");
  const strictNow = L.isStrict(merged, now);
  const pausedNow = !strictNow && L.isPaused(pausedUntil, now.getTime());
  const warnNow = !pausedNow && Boolean(health[frontTab]?.missing?.length);
  const wantState = pausedNow ? "paused" : warnNow ? "warn" : strictNow ? "strict" : "on";
  return {
    ui: chrome.i18n.getUILanguage(),
    hScroll: document.documentElement.scrollWidth > W,
    over,
    clipped,
    rowsWrapped,
    empty,
    height: document.documentElement.scrollHeight,
    status: document.getElementById("status").textContent,
    pause: document.getElementById("pause").hidden ? null : document.getElementById("pauseButton").textContent,
    strictOff: document.getElementById("strictOff").hidden ? null : document.getElementById("strictOff").textContent,
    health: document.getElementById("health").hidden ? null : document.getElementById("health").textContent,
    bg: getComputedStyle(document.body).backgroundColor,
    dataState: document.body.dataset.state,
    wantState,
    broken: chrome.i18n.getMessage("statusBroken"),
    noteLinkRows: (() => {
      const links = document.querySelector("#health.warn .note-links");
      return links && !document.getElementById("health").hidden ? links.getClientRects().length : null;
    })(),
    normal: chrome.i18n.getMessage("statusNormal"),
    later: L.strictLaterToday(merged, now),
    statusLines: lines(document.getElementById("status")),
    hintLines: lines(document.querySelector("p.hint")),
    shortsWidth: Math.round(shorts.getBoundingClientRect().width),
    optionWidths,
  };
}, FRONT);

try {
  for (const locale of LOCALES) {
    setLang(locale);
    const ctx = await launch({ name: `qa-loc-${locale}`, locale, width: 340, height: 900 });
    await closeWelcome(ctx);
    const front = ctx.context.pages()[0] || (await ctx.context.newPage());
    await front.bringToFront();
    const [p] = await Promise.all([ctx.context.waitForEvent("page"), ctx.worker.evaluate((url) => chrome.tabs.create({ url, active: false }), `chrome-extension://${ctx.extId}/popup.html`)]);
    await p.waitForLoadState("load");
    await p.setViewportSize({ width: 340, height: 1000 });
    FRONT = await p.evaluate(() => chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => t.id));
    if (FRONT === (await p.evaluate(() => chrome.tabs.getCurrent().then((t) => t.id)))) throw new Error("popup tab became the active tab; the health fixture needs a different active tab");
    await sleep(500);
    for (const theme of ["light", "dark"]) {
      const seen = new Set();
      await p.emulateMedia({ colorScheme: theme });
      for (const [state, prep] of Object.entries(STATES)) {
        await prep(p);
        await front.bringToFront();
        await p.reload();
        await sleep(500);
        await p.bringToFront();
        if (state === "default") {
          await p.click("details > summary");
          await sleep(150);
        }
        if (state === "countdown") {
          await p.click("#pauseButton");
          await sleep(400);
        }
        if (state === "strictAlways") {
          await p.click("#strictOff");
          await sleep(400);
        }
        const m = await measure(p);
        const shot = join(OUT, `L-popup-${locale}-${theme}-${state}.png`);
        await p.screenshot({ path: shot, fullPage: true });
        const ok = !m.hScroll && m.over.length === 0 && m.clipped.length === 0 && m.rowsWrapped.length === 0 && m.empty.length === 0 && m.ui.slice(0, 2) === locale.slice(0, 2);
        check(`popup ${locale} ${theme} ${state}: fits 340px`, ok, `ui=${m.ui} h=${m.height} bg=${m.bg} status="${m.status}" pause="${m.pause}" strictOff="${m.strictOff}" health="${(m.health || "").slice(0, 80)}" over=${JSON.stringify(m.over)} clipped=${JSON.stringify(m.clipped)} wrapped=${JSON.stringify(m.rowsWrapped)} empty=${m.empty} → ${shot}`);
        seen.add(m.dataState);
        check(`P5 popup ${locale} ${theme} ${state}: body data-state=${m.wantState}`, m.dataState === m.wantState, { dataState: m.dataState, status: m.status });
        if (m.noteLinkRows !== null) check(`popup ${locale} ${theme} ${state}: the '!' card's links stay together on one line`, m.noteLinkRows === 1, { rows: m.noteLinkRows, health: (m.health || "").slice(-80) });
        if (m.wantState === "warn" && !/strict/i.test(state)) check(`popup ${locale} ${theme} ${state}: headline says something broke, on one line`, Boolean(m.broken) && m.status === m.broken && m.statusLines === 1, { status: m.status, want: m.broken || "(statusBroken missing)", lines: m.statusLines });
        if (state === "strictLater") {
          if (!m.later) check(`P10 popup ${locale} ${theme}: status names the later strict start, <= 2 lines`, null, "the 23:58 start has already passed today");
          else check(`P10 popup ${locale} ${theme}: status names the later strict start, <= 2 lines`, m.status !== m.health && /23|11/.test(m.status) && m.statusLines <= 2, { status: m.status, lines: m.statusLines });
        }
        if (state === "default") {
          check(`P3 popup ${locale} ${theme}: strict hint <= 3 lines`, m.hintLines !== null && m.hintLines <= 3, { lines: m.hintLines });
          check(`P2 popup ${locale} ${theme}: Shorts select <= 224 px`, m.shortsWidth <= 224, { width: m.shortsWidth, options: m.optionWidths, targetOption: 145 });
        }
        if (state === "countdown" || state === "strictAlways") await p.evaluate(() => chrome.storage.local.remove(["pauseStartsAt", "strictOffAt"]));
      }
      check(`P5 popup ${locale} ${theme}: all four states seen`, ["on", "paused", "strict", "warn"].every((x) => seen.has(x)), [...seen]);
    }
    const errs = [...ctx.errors, ...(await ctx.worker.evaluate(() => globalThis.__errs || []).catch(() => []))];
    check(`popup ${locale}: no extension errors`, errs.length === 0, errs);
    await ctx.context.close();
  }
} finally {
  console.log("AppleLanguages reset:", resetLang());
}
save("L-popup-locales.json");
