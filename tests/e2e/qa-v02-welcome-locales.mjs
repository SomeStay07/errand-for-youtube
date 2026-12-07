import { join } from "node:path";
import { launch, reporter, sleep, OUT, setLang, resetLang, finish } from "./harness.mjs";

const { check, save } = reporter();
const LOCALES = (process.env.LOCALES || "en-US,ru-RU,es-ES,pt-BR,de-DE").split(",");
const CLASSIC_SCROLLBAR = "html { overflow-y: scroll; } ::-webkit-scrollbar { width: 15px; }";

try {
  for (const locale of LOCALES) {
    setLang(locale);
    const ctx = await launch({ name: `qa-wloc-${locale}`, locale, width: 420, height: 900 });
    await sleep(2000);
    const page = ctx.context.pages().find((p) => p.url().endsWith("/welcome.html"));
    if (!page) {
      check(`${locale} welcome opened`, false);
      await ctx.context.close();
      continue;
    }
    await page.setViewportSize({ width: 420, height: 900 });
    await page.reload();
    await sleep(600);
    for (const id of ["ask", "shorts", "subs"]) {
      await page.locator(`label.choice:has(input[value="${id}"])`).click();
      await sleep(250);
      const measure = (classic) => page.evaluate((css) => {
        const doc = document.documentElement;
        const style = css ? document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css })) : null;
        const over = [];
        for (const node of document.querySelectorAll("main, main *")) {
          const r = node.getBoundingClientRect();
          if (r.right > doc.clientWidth + 0.5 || node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== "visible") over.push(`${node.tagName}#${node.id}.${node.className} right=${Math.round(r.right)}`);
        }
        const rows = (node) => {
          if (!node) return 0;
          const lh = parseFloat(getComputedStyle(node).lineHeight) || 22;
          return Math.round(node.getBoundingClientRect().height / lh);
        };
        const result = {
          clientWidth: doc.clientWidth,
          innerWidth,
          ui: chrome.i18n.getUILanguage(),
          lang: doc.lang,
          dir: doc.dir,
          title: document.title,
          hScroll: doc.scrollWidth > doc.clientWidth,
          over,
          lines: [...document.querySelectorAll("#lines li")].map((li) => ({ rows: rows(li), len: li.textContent.length })),
          maxLabelRows: Math.max(...[...document.querySelectorAll("label.choice span")].map(rows)),
          h1Rows: rows(document.querySelector("h1")),
          buttonRows: rows(document.getElementById("open")),
          hintRows: rows(document.querySelector(".hint")),
          empty: [...document.querySelectorAll("[data-i18n]")].filter((n) => !n.textContent.trim()).map((n) => n.dataset.i18n),
          pin: document.getElementById("pin")?.textContent ?? null,
          pinKey: document.getElementById("pin")?.dataset.i18n ?? null,
          pinAny: chrome.i18n.getMessage("welcomePinAny"),
          pinDefault: chrome.i18n.getMessage("welcomePin"),
        };
        style?.remove();
        return result;
      }, classic);
      const m = await measure(null);
      const shot = join(OUT, `B-welcome-${locale}-${id}.png`);
      await page.screenshot({ path: shot, fullPage: true });
      const maxRows = Math.max(...m.lines.map((l) => l.rows));
      const ok = !m.hScroll && m.over.length === 0 && maxRows <= 3 && m.empty.length === 0 && m.dir === "ltr";
      check(`A6 ${locale} ${id}: no overflow at 420px, lines ≤3 rows`, ok, `ui=${m.ui} lang=${m.lang} dir=${m.dir} title="${m.title}" hScroll=${m.hScroll} overflowing=${JSON.stringify(m.over)} lineRows=${m.lines.map((l) => l.rows).join("/")} labelRows=${m.maxLabelRows} h1Rows=${m.h1Rows} buttonRows=${m.buttonRows} hintRows=${m.hintRows} empty=${m.empty.join(",")} → ${shot}`);
      const cm = await measure(CLASSIC_SCROLLBAR);
      const cmRows = Math.max(...cm.lines.map((l) => l.rows));
      const scrollbarTook = cm.clientWidth < cm.innerWidth;
      check(
        `A6 ${locale} ${id}: with a classic scrollbar (html{overflow-y:scroll}) no overflow, lines ≤3 rows`,
        scrollbarTook ? !cm.hScroll && cm.over.length === 0 && cmRows <= 3 && cm.empty.length === 0 : null,
        `${scrollbarTook ? "" : "precondition: the forced scrollbar took no width; "}clientWidth=${cm.clientWidth}/${cm.innerWidth} hScroll=${cm.hScroll} overflowing=${JSON.stringify(cm.over)} lineRows=${cm.lines.map((l) => l.rows).join("/")} labelRows=${cm.maxLabelRows} h1Rows=${cm.h1Rows} buttonRows=${cm.buttonRows}`,
      );
      if (id === "ask") check(`A6 ${locale} UI language applied`, m.ui.slice(0, 2) === locale.slice(0, 2), m.ui);
      if (id === "ask") {
        const expected = m.pinAny || m.pinDefault;
        check(`B5 ${locale} pin step present, no raw key, ${m.pinAny ? "welcomePinAny" : "welcomePin fallback (welcomePinAny missing)"} in headless Chrome for Testing`, Boolean(m.pin?.trim()) && !/^welcomePin/.test(m.pin) && m.pin === expected, `key=${m.pinKey} "${m.pin}"`);
      }
    }
    await page.evaluate(() => {
      const L = globalThis.ErrandLib;
      return chrome.storage.local.set({ settings: L.mergeSettings({ homeTarget: "subs", shortsMode: "block", hide: { comments: false, thumbs: true } }) });
    });
    await page.goto(`chrome-extension://${ctx.extId}/welcome.html?again`);
    await sleep(600);
    const c = await page.evaluate(() => {
      const doc = document.documentElement;
      const node = document.getElementById("custom");
      if (!node) return null;
      const r = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const lh = parseFloat(style.lineHeight) || 22;
      return {
        visible: Boolean(node.getClientRects().length),
        rows: Math.round(r.height / lh),
        text: node.textContent,
        expected: chrome.i18n.getMessage("welcomeCustom"),
        more: chrome.i18n.getMessage("sectionMore"),
        color: style.color,
        right: Math.round(r.right),
        hScroll: doc.scrollWidth > doc.clientWidth,
        overNode: node.scrollWidth > node.clientWidth + 1,
        checked: document.querySelector('input[name="preset"]:checked')?.value ?? null,
      };
    });
    const customShot = join(OUT, `B-welcome-${locale}-custom.png`);
    await page.screenshot({ path: customShot, fullPage: true });
    check(
      `A3 ${locale} custom settings: the welcomeCustom line shows, ≤3 rows at 420px, no overflow, names "More" as in the popup`,
      Boolean(c?.visible && c.expected && c.text === c.expected && c.rows <= 3 && !c.hScroll && !c.overNode && c.checked === null && c.text.includes(`"${c.more}"`)),
      c ? `rows=${c.rows} right=${c.right} hScroll=${c.hScroll} overNode=${c.overNode} checked=${c.checked} color=${c.color} more="${c.more}" "${c.text}" → ${customShot}` : "no #custom",
    );
    const popup = await ctx.context.newPage();
    await popup.setViewportSize({ width: 420, height: 900 });
    await popup.goto(`chrome-extension://${ctx.extId}/popup.html`);
    await sleep(600);
    const pm = await popup.evaluate(() => {
      const b = document.getElementById("pauseButton");
      const width = document.body.getBoundingClientRect().width;
      return { width, btn: b.textContent, btnW: b.scrollWidth, btnClient: b.clientWidth, docOver: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    await popup.locator("#pauseButton").click();
    await sleep(1200);
    const cd = await popup.evaluate(() => {
      const b = document.getElementById("pauseButton");
      return { text: b.textContent, over: b.scrollWidth > b.clientWidth + 1 };
    });
    await popup.screenshot({ path: join(OUT, `B-popup-${locale}-countdown.png`), clip: { x: 0, y: 0, width: 420, height: 260 } });
    check(`C ${locale} popup pause button text fits`, !cd.over && pm.btnW <= pm.btnClient + 1, `"${pm.btn}" / "${cd.text}"`);
    await popup.close();
    await finish(ctx, check, { name: `${locale}: no extension errors` });
    await ctx.context.close();
  }
} finally {
  console.log("AppleLanguages reset:", resetLang());
}
save("R-welcome-locales.json");
