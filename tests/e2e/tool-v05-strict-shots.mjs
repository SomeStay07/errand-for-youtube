import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, messages, setLang, resetLang } from "./harness.mjs";

const DIR = join(fileURLToPath(new URL("../..", import.meta.url)), ".e2e-out/v05");
mkdirSync(DIR, { recursive: true });
const { check } = reporter();
const LOCALES = (process.env.LOCALES || "en,de").split(",");
const THEMES = { light: ["f6=80000", ""], dark: ["f6=400"] };
const VIDEO = "dQw4w9WgXcQ";
const RESULTS = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;

const youtubeState = (page) =>
  page.evaluate(() => ({ lang: document.documentElement.lang, dark: document.documentElement.hasAttribute("dark") })).catch(() => ({ lang: null, dark: null }));

try {
  for (const tag of LOCALES) {
    const locale = { en: "en-US", de: "de-DE" }[tag] || tag;
    setLang(locale);
    const { msg } = messages(tag);
    const always = `${msg("brandName")} · ${msg("statusStrictAlways")}`;
    for (const [theme, prefs] of Object.entries(THEMES)) {
      const ctx = await launch({ name: `v05-strict-${tag}-${theme}`, locale, width: 1366, height: 768 });
      const { context } = ctx;
      await closeWelcome(ctx);
      await settingsApi(ctx).set({ mode: "strict" });
      const page = context.pages()[0] || (await context.newPage());
      let state = null;
      let used = null;
      for (const f6 of prefs) {
        await context.clearCookies({ name: "PREF" });
        await context.addCookies([{ name: "PREF", value: `${f6 ? `${f6}&` : ""}hl=${tag}&gl=US`, domain: ".youtube.com", path: "/", secure: true, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 }]);
        if (theme === "light" && !f6) await page.emulateMedia({ colorScheme: "light" });
        await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
        await consent(page);
        await sleep(2000);
        state = await youtubeState(page);
        used = f6 || "no f6, prefers-color-scheme light";
        if (state.dark === (theme === "dark")) break;
      }
      check(`${tag} ${theme}: YouTube is in ${tag} (html lang) and ${theme} theme (html[dark]) via PREF ${used}`, state.lang?.startsWith(tag) && state.dark === (theme === "dark"), state);

      await page.goto(`https://www.youtube.com/watch?v=${VIDEO}`, { waitUntil: "domcontentloaded", referer: RESULTS });
      await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
      const { ok: noteOk } = await until(() => page.evaluate(() => Boolean(document.getElementById("er-strict-note"))), Boolean, 20000, 250);
      if (noteOk) {
        await page.evaluate(() => document.getElementById("er-strict-note").scrollIntoView({ block: "center", behavior: "instant" }));
        await sleep(1500);
      }
      const note = await page.evaluate(() => {
        const n = document.getElementById("er-strict-note");
        if (!n) return null;
        const s = getComputedStyle(n);
        const r = n.getBoundingClientRect();
        return { text: n.textContent, color: s.color, font: `${s.fontSize} ${s.fontFamily.split(",")[0]}`, top: Math.round(r.top), height: Math.round(r.height) };
      });
      await page.screenshot({ path: join(DIR, `strict-note-watch-${tag}-${theme}.png`) });
      const watchName = `${tag} ${theme}: watch page under strict Always shows "${always}" in view`;
      if (!noteOk) check(watchName, null, "precondition: #er-strict-note not mounted (no comments section on this page?)");
      else check(watchName, note.text === always && note.top >= 0 && note.top + note.height <= 768, note);

      await page.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#er-intent .er-footnote", { timeout: 15000 }).catch(() => {});
      await sleep(1500);
      const foot = await page.evaluate(() => {
        const n = document.querySelector("#er-intent .er-footnote");
        if (!n) return null;
        const s = getComputedStyle(n);
        return { text: n.textContent, color: s.color, dark: document.documentElement.hasAttribute("dark") };
      });
      await page.screenshot({ path: join(DIR, `strict-footnote-question-${tag}-${theme}.png`) });
      const footName = `${tag} ${theme}: question page footnote under strict Always reads "${always}"`;
      if (!foot) check(footName, null, "precondition: no question page footnote");
      else check(footName, foot.text === always, foot);
      await context.close();
    }
  }
} finally {
  console.log("AppleLanguages reset:", resetLang());
}
console.log(`screenshots: ${DIR}`);
