import { launch, reporter, consent, sleep, until, closeWelcome, finish } from "./harness.mjs";

const { check } = reporter();
const ctx = await launch({ name: "v05-pill-fit", width: 1366, height: 600 });
const { context } = ctx;
await closeWelcome(ctx);
const page = context.pages()[0] || (await context.newPage());
const VIDEO = "dQw4w9WgXcQ";
const WATCH = `https://www.youtube.com/watch?v=${VIDEO}`;
const RESULTS = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;
const setIntent = () => ctx.worker.evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 60 * 1000 } }));

const fit = () =>
  page
    .evaluate(() => {
      const pill = document.getElementById("er-pill");
      const player = document.getElementById("movie_player");
      const p = pill?.getBoundingClientRect();
      const v = player?.getBoundingClientRect();
      const laid = Boolean(v && v.width > 0 && v.height > 0);
      const near = p && laid ? Math.min(p.right, v.right + 8) - Math.max(p.left, v.left - 8) >= 1 && Math.min(p.bottom, v.bottom + 8) - Math.max(p.top, v.top - 8) >= 1 : null;
      return {
        at: Date.now(),
        page: document.documentElement.dataset.erPage ?? null,
        theatre: Boolean(document.querySelector("ytd-watch-flexy[theater]")),
        player: laid,
        pill: Boolean(pill),
        shown: pill ? getComputedStyle(pill).visibility === "visible" : null,
        near,
        focusIn: Boolean(pill?.contains(document.activeElement)),
        pillRect: p ? [p.left, p.top, p.right, p.bottom].map(Math.round) : null,
        playerRect: laid ? [v.left, v.top, v.right, v.bottom].map(Math.round) : null,
      };
    })
    .catch(() => null);
const theater = async () => (await fit())?.theatre === true;
const toggleTheatre = async (on) => {
  if ((await theater()) !== on) await page.evaluate(() => document.querySelector("#movie_player .ytp-size-button")?.click());
  return (await until(theater, (x) => x === on, 5000, 250)).ok;
};

await setIntent();
await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
await consent(page);
await page.goto(WATCH, { waitUntil: "domcontentloaded", referer: RESULTS });
await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
await page.waitForSelector("#er-pill", { timeout: 10000 }).catch(() => {});
await sleep(2000);
const theatreOn = await toggleTheatre(true);
await sleep(1500);
const wide = (await context.cookies("https://www.youtube.com")).find((c) => c.name === "wide")?.value ?? null;
console.log(`INFO theatre on: ${theatreOn}, wide cookie: ${wide}`);

const freshName = "E1 fresh load of a watch page in theatre at 1366×513 (no resize after): the pill is never shown within 8 px of the player once the player has been laid out for 2 s";
if (!theatreOn) check(freshName, null, "precondition: theatre mode did not turn on (.ytp-size-button)");
else {
  await page.setViewportSize({ width: 1366, height: 513 });
  await sleep(500);
  await setIntent();
  const samples = [];
  const navDone = page.goto(WATCH, { waitUntil: "commit", referer: RESULTS }).catch(() => null);
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    const s = await fit();
    if (s) samples.push(s);
    await sleep(200);
  }
  await navDone;
  const laidAt = samples.find((s) => s.player)?.at ?? null;
  const settled = laidAt === null ? [] : samples.filter((s) => s.at - laidAt >= 2000);
  const bad = settled.filter((s) => s.pill && s.shown && s.near);
  const end = samples.at(-1) ?? null;
  const ready = end && end.page === "watch" && end.theatre && end.pill && laidAt !== null && settled.length > 0;
  if (!ready) check(freshName, null, `precondition: ${!end ? "no samples" : end.page !== "watch" ? `not on a watch page (${end.page})` : !end.theatre ? "theatre not kept after the reload" : !end.pill ? "no pill" : "player never laid out"}; ${JSON.stringify(end)}`);
  else check(freshName, bad.length === 0 && (end.shown ? !end.near : end.near === true), { laidAfterMs: laidAt - t0, settled: settled.length, bad: bad.length, firstBad: bad[0] ?? null, end });
}

const focusName = "E1 the pill keeps showing while it holds focus (× focused, theatre 1366×600 → 513), and hides within 1 s once focus leaves it";
const innerName = "E1 moving focus inside the pill (× → link by Shift+Tab) at 1366×513 keeps it shown";
if (!theatreOn || !(await theater())) {
  check(focusName, null, "precondition: theatre mode is off");
  check(innerName, null, "precondition: theatre mode is off");
} else {
  await page.setViewportSize({ width: 1366, height: 600 });
  await sleep(1500);
  const before = await fit();
  if (!before?.pill || !before.shown || before.near) {
    check(focusName, null, `precondition: the pill is not shown clear of the player at 1366×600; ${JSON.stringify(before)}`);
    check(innerName, null, "precondition: see above");
  } else {
    await page.locator("#er-pill button").focus();
    await page.setViewportSize({ width: 1366, height: 513 });
    await sleep(1500);
    const focused = await fit();
    await page.keyboard.press("Shift+Tab");
    await sleep(600);
    const inner = await fit();
    const onLink = await page.evaluate(() => document.activeElement === document.querySelector("#er-pill a"));
    check(innerName, inner?.shown === true && inner.focusIn && onLink, { inner, onLink });
    await page.evaluate(() => document.activeElement?.blur());
    const blurredAt = Date.now();
    const { value: after, ok: hid } = await until(fit, (s) => s?.shown === false, 1000, 100);
    check(focusName, focused?.shown === true && focused.focusIn && focused.near === true && hid && after.near === true, { focused, after, hideMs: Date.now() - blurredAt });
  }
}

await finish(ctx, check);
await context.close();
