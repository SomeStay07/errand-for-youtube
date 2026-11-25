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
      const player = document.getElementById("movie_player") || document.getElementById("qa-held-player");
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

const heldName = "E1 the player shows up after the pill was measured without it (fixture: #movie_player renamed for 2.5 s, longer than the 1 s poll, while the errand is redrawn): the pill hides within 2 s, with no resize or scroll";
if (!theatreOn || !(await theater())) check(heldName, null, "precondition: theatre mode is off");
else {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await sleep(1500);
  const start = await fit();
  await page.evaluate(() => {
    document.getElementById("movie_player").id = "qa-held-player";
  });
  await ctx.worker.evaluate(() => chrome.storage.local.set({ intent: { text: "rust ownership", ts: Date.now() - 30 * 1000 } }));
  await sleep(2500);
  const held = await fit();
  await page.evaluate(() => {
    const node = document.getElementById("qa-held-player");
    if (node) node.id = "movie_player";
  });
  const restoredAt = Date.now();
  const { value: after, ok } = await until(fit, (s) => s?.shown === false, 2000, 100);
  const hideMs = Date.now() - restoredAt;
  await sleep(Math.max(0, 3000 - hideMs));
  const later = await fit();
  if (!start?.pill || !start.near || held?.shown !== true) check(heldName, null, `precondition: ${!start?.pill ? "no pill" : !start.near ? "the pill is not within 8 px of the player at 1366×513" : "renaming the player did not bring the pill back"}; ${JSON.stringify({ start, held })}`);
  else check(heldName, ok && after.near === true && later?.shown === false, { held: { shown: held.shown }, after, hideMs, later: { shown: later?.shown, near: later?.near } });
}

for (const [height, want] of [[588, "hidden"], [592, "shown"]]) {
  const gapName = `E1 theatre 1366×${height}: the pill ${want === "hidden" ? "a few px below the player (no overlap) is hidden" : "8 px or more below the player is shown"}`;
  if (!theatreOn || !(await theater())) {
    check(gapName, null, "precondition: theatre mode is off");
    continue;
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.setViewportSize({ width: 1366, height });
  await sleep(1500);
  const g = await fit();
  const gap = g?.pillRect && g.playerRect ? g.pillRect[1] - g.playerRect[3] : null;
  const fits = want === "hidden" ? gap !== null && gap >= 0 && gap < 8 : gap !== null && gap >= 8;
  if (!g?.pill || !fits) check(gapName, null, `precondition: gap between player bottom and pill top is ${gap} px, the case needs ${want === "hidden" ? "0–7" : "≥ 8"}; ${JSON.stringify(g)}`);
  else check(gapName, g.shown === (want === "shown"), { gap, g });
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
    // Keyboard focus, as a Tab user gets it: Shift+Tab then Tab lands back on × with :focus-visible.
    await page.locator("#er-pill button").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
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

// Code review r2 #1: focus left by a mouse click (Cmd-click opens the search in a new tab, the video stays)
// must not keep the pill over the player; only keyboard focus does.
const mouseName = "E1 after a mouse Cmd-click on the pill (theatre 1366×600 → 513), the pill still hides over the player";
if (!theatreOn || !(await theater())) check(mouseName, null, "precondition: theatre mode is off");
else {
  await page.setViewportSize({ width: 1366, height: 600 });
  await sleep(1500);
  const before = await fit();
  if (!before?.pill || !before.shown || before.near) check(mouseName, null, `precondition: the pill is not shown clear of the player at 1366×600; ${JSON.stringify(before)}`);
  else {
    const opened = context.waitForEvent("page", { timeout: 5000 }).catch(() => null);
    await page.locator("#er-pill a").click({ modifiers: ["Meta"] });
    const extra = await opened;
    await extra?.close().catch(() => {});
    await page.bringToFront();
    await sleep(300);
    const focusIn = (await fit())?.focusIn;
    await page.setViewportSize({ width: 1366, height: 513 });
    await sleep(1500);
    const after = await fit();
    if (!focusIn) check(mouseName, null, `precondition: the click left no focus in the pill (nothing to test); ${JSON.stringify(after)}`);
    else check(mouseName, after?.near === true && after.shown === false, { after, newTab: Boolean(extra) });
  }
}

await finish(ctx, check);
await context.close();
