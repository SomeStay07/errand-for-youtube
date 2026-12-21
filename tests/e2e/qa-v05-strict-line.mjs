import { fileURLToPath } from "node:url";
// qa-tester 0.5.0: U1 strict line on watch and question pages (text, not focusable, live transitions),
// plus the horizontal-overflow check under strict at 1366×768 in dark and light, Errand on vs off.
// Env: LOCALE=en|ru (ru takes the setLang lock), SCROLL=0 to skip the overflow part.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, messages, setLang, resetLang, finish } from "./harness.mjs";

const OUTDIR = join(fileURLToPath(new URL("../..", import.meta.url)), ".e2e-out/qa-050");
const TAG = process.env.LOCALE || "en";
const LOC = { en: "en-US", ru: "ru-RU", de: "de-DE" }[TAG] || TAG;
const { check, save } = reporter();
const VIDEO = "dQw4w9WgXcQ";
const WATCH = `https://www.youtube.com/watch?v=${VIDEO}`;
const RESULTS = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;
const pref = (context, f6) => context.addCookies([{ name: "PREF", value: `${f6 ? `${f6}&` : ""}hl=${TAG}&gl=US`, domain: ".youtube.com", path: "/", secure: true, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 }]);

if (TAG !== "en") setLang(LOC);
try {
  const { msg } = messages(TAG);
  const always = `${msg("brandName")} · ${msg("statusStrictAlways")}`;
  const ctx = await launch({ name: `qa-v05-strict-line-${TAG}`, locale: LOC, width: 1366, height: 768 });
  const { context } = ctx;
  await closeWelcome(ctx);
  const { set } = settingsApi(ctx);
  const page = context.pages()[0] || (await context.newPage());
  await pref(context, "f6=400");
  await set({ mode: "strict" });
  await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
  await consent(page);
  await page.goto(WATCH, { waitUntil: "domcontentloaded", referer: RESULTS });
  const note = () =>
    page.evaluate(() => {
      const n = document.getElementById("er-strict-note");
      if (!n) return { present: false, reveal: Boolean(document.getElementById("er-reveal")), comments: Boolean(document.getElementById("er-comments")) };
      return {
        present: true,
        count: document.querySelectorAll("#er-strict-note").length,
        text: n.textContent,
        tag: n.tagName,
        tabindex: n.getAttribute("tabindex"),
        links: n.querySelectorAll("a,button,[tabindex]").length,
        tabIndexProp: n.tabIndex,
        beforeComments: n.nextElementSibling?.matches("ytd-comments#comments") ?? false,
        reveal: Boolean(document.getElementById("er-reveal")),
        comments: Boolean(document.getElementById("er-comments")),
      };
    });
  const { value: a } = await until(note, (x) => x.present, 25000, 300);
  const nameA = `U1 ${TAG} strict Always, watch page: one #er-strict-note "${always}", plain <p>, before ytd-comments, no reveal/comments buttons`;
  if (!a.present) check(nameA, null, `precondition: no strict note mounted (no comments section?) ${JSON.stringify(a)}`);
  else check(nameA, a.count === 1 && a.text === always && a.tag === "P" && a.tabindex === null && a.links === 0 && a.tabIndexProp === -1 && a.beforeComments && !a.reveal && !a.comments, a);

  // Tab never lands on the note.
  if (a.present) {
    await page.evaluate(() => document.getElementById("er-strict-note").scrollIntoView({ block: "center" }));
    await page.evaluate(() => document.activeElement?.blur());
    let hit = false;
    for (let i = 0; i < 60 && !hit; i++) {
      await page.keyboard.press("Tab");
      hit = await page.evaluate(() => document.activeElement?.id === "er-strict-note" || Boolean(document.activeElement?.closest?.("#er-strict-note")));
    }
    check(`U1 ${TAG} Tab ×60 never focuses the strict line`, !hit, { hit });
    await page.screenshot({ path: join(OUTDIR, `strict-line-watch-${TAG}.png`) });
  }

  // Live: Always → relaxed (as after the 10 s exit) → line gone, reveal back, no reload.
  const loadsBefore = await page.evaluate(() => performance.getEntriesByType("navigation")[0]?.startTime ?? 0);
  await page.evaluate(() => (window.__qaSame = true));
  await set({ mode: "relaxed" });
  const { value: b } = await until(note, (x) => !x.present && x.reveal, 8000, 200);
  const same = await page.evaluate(() => window.__qaSame === true);
  check(`U1 ${TAG} strict → Never live: line removed, reveal button back, same document`, !b.present && b.reveal && same, { ...b, same, loadsBefore });

  // Live: Never → Always → line appears without reload.
  await set({ mode: "strict" });
  const { value: c } = await until(note, (x) => x.present && !x.reveal, 8000, 200);
  check(`U1 ${TAG} Never → Always live: line appears, buttons go, no reload`, c.present && c.text === always && !c.reveal && !c.comments && (await page.evaluate(() => window.__qaSame === true)), c);

  // Schedule covering now → "until <end>".
  const now = new Date();
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const start = hhmm(new Date(now.getTime() - 60 * 60000));
  const end = hhmm(new Date(now.getTime() + 2 * 60 * 60000));
  const startsToday = now.getHours() >= 1;
  await set({ mode: "auto", strictStart: start, strictEnd: end, strictDays: [0, 1, 2, 3, 4, 5, 6] });
  const uiLang = await page.evaluate(() => chrome?.i18n?.getUILanguage?.() ?? null).catch(() => null);
  const clock = await ctx.worker.evaluate(([t]) => globalThis.ErrandLib.clockOf(t, chrome.i18n.getUILanguage()), [end]);
  const until1 = `${msg("brandName")} · ${msg("statusStrictUntil", clock)}`;
  const { value: d } = await until(note, (x) => x.present && x.text === until1, 8000, 200);
  check(`U1 ${TAG} schedule covering now (${start}-${end}): "${until1}"`, startsToday || d.present ? d.present && d.text === until1 : null, { ...d, want: until1, uiLang });

  // Popup status for the same profile uses the same time.
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${ctx.extId}/popup.html`);
  await sleep(1200);
  const status = await popup.evaluate(() => document.getElementById("status")?.textContent ?? null);
  check(`U1 ${TAG} the popup status shows the same time as the line`, status?.includes(clock), { status, clock });
  await popup.close();

  // Skip the window → no line.
  await set({ strictSkipUntil: now.getTime() + 2 * 60 * 60000 });
  const { value: e } = await until(note, (x) => !x.present, 8000, 200);
  check(`U1 ${TAG} strict "off until the end of this window" (strictSkipUntil) → no line, reveal back`, !e.present && e.reveal, e);

  // Question page under strict: footnote replaced; outside strict: the browser hint.
  await set({ mode: "strict", strictSkipUntil: null });
  await page.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#er-intent .er-footnote", { timeout: 15000 }).catch(() => {});
  await sleep(1000);
  const foot = () => page.evaluate(() => document.querySelector("#er-intent .er-footnote")?.textContent ?? null);
  const f1 = await foot();
  check(`U1 ${TAG} question page under strict: footnote reads "${always}"`, f1 === always, { f1 });
  await set({ mode: "relaxed" });
  const { value: f2 } = await until(foot, (x) => x && x !== always, 6000, 200);
  check(`U1 ${TAG} question page outside strict (live): footnote back to the browser hint`, Boolean(f2) && f2 !== always && !f2.includes(msg("statusStrictAlways")), { f2 });
  await page.screenshot({ path: join(OUTDIR, `strict-line-question-relaxed-${TAG}.png`) });

  await finish(ctx, check);
  await context.close();

  if (TAG === "en" && process.env.SCROLL !== "0") {
    const rows = [];
    for (const theme of ["dark", "light"]) {
      for (const arm of ["ext", "none"]) {
        const c2 = await launch({ name: `qa-v05-overflow-${theme}-${arm}`, width: 1366, height: 768, extension: arm === "ext" });
        if (arm === "ext") {
          await closeWelcome(c2);
          await settingsApi(c2).set({ mode: "strict" });
        }
        const p = c2.context.pages()[0] || (await c2.context.newPage());
        await pref(c2.context, theme === "dark" ? "f6=400" : "f6=80000");
        if (theme === "light") await p.emulateMedia({ colorScheme: "light" });
        await p.goto(RESULTS, { waitUntil: "domcontentloaded" });
        await consent(p);
        await p.goto(WATCH, { waitUntil: "domcontentloaded", referer: RESULTS });
        await p.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
        await sleep(6000);
        const measure = () =>
          p.evaluate(() => {
            const d = document.documentElement;
            const wide = [...document.querySelectorAll("body *")]
              .map((n) => ({ n, r: n.getBoundingClientRect() }))
              .filter(({ r }) => r.right > d.clientWidth + 1 && r.width > 0)
              .slice(0, 6)
              .map(({ n, r }) => `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${n.className && typeof n.className === "string" ? "." + n.className.split(" ").slice(0, 2).join(".") : ""} r=${Math.round(r.right)}`);
            return { dark: d.hasAttribute("dark"), scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, innerWidth: innerWidth, overflowX: getComputedStyle(d).overflowX, bodyScrollWidth: document.body.scrollWidth, wide };
          });
        const top = await measure();
        await p.evaluate(() => scrollTo(0, 900));
        await sleep(2500);
        const scrolled = await measure();
        await p.screenshot({ path: join(OUTDIR, `overflow-${theme}-${arm}.png`) });
        rows.push({ theme, arm, top, scrolled });
        console.log(`INFO overflow ${theme} ${arm}: ${JSON.stringify({ top, scrolled })}`);
        await c2.context.close();
      }
    }
    writeFileSync(join(OUTDIR, "overflow.json"), JSON.stringify(rows, null, 2));
    const of = (theme, arm) => rows.find((r) => r.theme === theme && r.arm === arm);
    for (const theme of ["dark", "light"]) {
      const on = of(theme, "ext");
      const off = of(theme, "none");
      const over = (r) => Math.max(r.top.scrollWidth - r.top.clientWidth, r.scrolled.scrollWidth - r.scrolled.clientWidth);
      const themed = on.top.dark === (theme === "dark") && off.top.dark === (theme === "dark");
      check(`overflow strict ${theme} 1366×768: Errand adds no horizontal overflow (scrollWidth − clientWidth on ≤ off)`, themed ? over(on) <= over(off) : null, { on: over(on), off: over(off), onWide: on.scrolled.wide, offWide: off.scrolled.wide, themed });
    }
  }
} finally {
  if (TAG !== "en") console.log("AppleLanguages reset:", resetLang());
}
save(`qa-v05-strict-line-${TAG}.json`);
process.exit();
