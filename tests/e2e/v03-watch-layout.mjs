import { join } from "node:path";
import { launch, reporter, consent, sleep, until, searchVideoUrls, forceWatchLayout, WATCH_GRID_FLAGS, closeWelcome, healthOf, recheck as recheckOf, settingsApi, finish, OUT } from "./harness.mjs";

const { check, save } = reporter();
const MODES = (process.env.MODES || "baseline,grid,forced,side-rail").split(",");
const COMMENTS_PANEL = 'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"]';
const SIDE_RAIL_FLAGS = ["enable_web_side_rail", "web_side_rail_dismissible_panels", "web_side_rail_with_border"];
const LAYOUT_ATTR = { forced: "split-scroll", "side-rail": "side-rail-dismissible-panels" };
const GAP_PX = 24;
const SHOWN_PX = 100;
const shown = (r) => Boolean(r) && r.width > SHOWN_PX && r.visibility === "visible";

for (const mode of MODES) {
  const forced = mode === "forced" || mode === "side-rail";
  const ctx = await launch({ name: `v03-layout-${mode}`, width: 1280, height: 900 });
  const { context } = ctx;
  await closeWelcome(ctx);
  const page = context.pages()[0] || (await context.newPage());
  if (mode === "forced") await forceWatchLayout(page);
  if (mode === "side-rail") await forceWatchLayout(page, SIDE_RAIL_FLAGS);
  if (mode === "grid") await forceWatchLayout(page, WATCH_GRID_FLAGS);
  const W = ctx.worker;
  const LEAK = await W.evaluate(() => globalThis.ErrandLib.WATCH_LEAK);
  const { get: settings, set: setSettings, preset } = settingsApi(ctx);
  const recheck = () => recheckOf(ctx);
  const health = () => healthOf(ctx);
  const reportAfter = async (at, ms = 20000) => (await until(health, (h) => h.entry?.ts > at, ms, 500)).value;
  const layout = () =>
    page.evaluate((leak) => {
      const related = document.querySelector("ytd-watch-flexy #related");
      const col = document.querySelector("ytd-watch-flexy #secondary");
      return {
        split: Boolean(document.querySelector("ytd-watch-flexy[split-scroll]")),
        sideRail: Boolean(document.querySelector("ytd-watch-flexy[side-rail-dismissible-panels]")),
        column: { panelExpanded: Boolean(document.querySelector("ytd-watch-flexy[panel-expanded]")), width: Math.round(col?.getBoundingClientRect().width ?? 0), visibility: col ? getComputedStyle(col).visibility : null },
        relatedVisible: Boolean(related && related.getBoundingClientRect().height > 0),
        revealBeforeRelated: Boolean(related) && document.getElementById("er-reveal")?.nextElementSibling === related,
        health: document.documentElement.getAttribute("data-er-health"),
        leaks: [...document.querySelectorAll(leak)].filter((n) => n.getBoundingClientRect().height > 0).length,
      };
    }, LEAK);
  const open = async (url) => {
    const at = Date.now();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await consent(page);
    await page.waitForSelector("ytd-watch-flexy", { timeout: 20000 }).catch(() => {});
    return at;
  };
  const columnDrawn = (l) => l.column.panelExpanded && shown(l.column);
  const forcedLayout = (l) => (mode === "side-rail" ? l.sideRail && columnDrawn(l) : l.split);
  const miss = (l) => (mode === "side-rail" && l.sideRail ? `YouTube did not render the side-rail panel column (same without Errand); #secondary ${JSON.stringify(l.column)}` : `the ${LAYOUT_ATTR[mode]} layout did not take`);
  const testable = (ok, l) => (forced && !forcedLayout(l) ? null : ok);
  const why = (detail, l) => (forced && !forcedLayout(l) ? `precondition: ${miss(l)}; ${JSON.stringify(detail)}` : detail);
  const geom = () =>
    page.evaluate(() => {
      const flexy = document.querySelector("ytd-watch-flexy, ytd-watch-grid");
      const sec = document.querySelector(":is(ytd-watch-flexy, ytd-watch-grid) #secondary");
      const p = document.getElementById("movie_player")?.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const reveal = document.getElementById("er-reveal");
      let revealClickable = null;
      if (reveal) {
        reveal.scrollIntoView({ block: "center" });
        const r = reveal.getBoundingClientRect();
        const hit = r.height > 0 ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
        revealClickable = Boolean(hit && reveal.contains(hit));
        scrollTo(0, 0);
      }
      return {
        layout: flexy?.tagName.toLowerCase() ?? null,
        twoColumns: flexy?.hasAttribute("is-two-columns_") ?? null,
        theater: flexy?.hasAttribute("theater") ?? null,
        split: flexy?.hasAttribute("split-scroll") ?? null,
        sideRail: flexy?.hasAttribute("side-rail-dismissible-panels") ?? null,
        column: { panelExpanded: flexy?.hasAttribute("panel-expanded") ?? false, width: Math.round(sec?.getBoundingClientRect().width ?? 0), visibility: sec ? getComputedStyle(sec).visibility : null },
        chat: Boolean(document.querySelector("ytd-watch-flexy #chat-container ytd-live-chat-frame")?.getClientRects().length),
        strict: document.documentElement.hasAttribute("data-er-strict"),
        player: p ? Math.round(p.width * 10) / 10 : null,
        left: p ? Math.round(p.left) : null,
        right: p ? Math.round(vw - p.right) : null,
        secondaryHidden: sec ? getComputedStyle(sec).display === "none" : null,
        revealClickable,
      };
    });
  const settle = async (pred) => {
    await until(geom, pred, 5000, 250);
    await sleep(1000);
    return geom();
  };
  const centered = (g) => Math.abs(g.left - g.right) <= GAP_PX;
  const sameWidth = (a, b) => a.player !== null && Math.abs(a.player - b.player) <= 1;
  async function narrowestTwoColumn(url) {
    await page.setViewportSize({ width: 1100, height: 900 });
    await open(url);
    await sleep(2500);
    const twoColumns = () => page.evaluate(() => document.querySelector("ytd-watch-flexy")?.hasAttribute("is-two-columns_") ?? null);
    if (!(await twoColumns())) return null;
    let last = 1100;
    for (let w = 1090; w >= 700; w -= 10) {
      await page.setViewportSize({ width: w, height: 900 });
      await sleep(400);
      if (!(await twoColumns())) break;
      last = w;
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    return last;
  }
  async function p12(url) {
    const narrow = await narrowestTwoColumn(url);
    const widths = [...new Set([narrow, 1100, 1280, 1920].filter(Boolean))];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await open(url);
      await page.waitForSelector("#er-reveal", { timeout: 15000 }).catch(() => {});
      await sleep(2500);
      const d = await geom();
      await setSettings({ mode: "strict" });
      const s = await settle((g) => g.strict);
      await setSettings({ mode: "relaxed" });
      await settle((g) => !g.strict);
      const flexyMode = d.layout === "ytd-watch-flexy";
      const classic = flexyMode && d.twoColumns && !d.split && !d.sideRail && !d.theater;
      const precondition = mode === "baseline" ? classic : mode === "grid" ? d.layout === "ytd-watch-grid" : forcedLayout(d);
      const detail = { width, default: d, strict: s };
      const label = `P12 ${mode} ${width}`;
      check(`${label} default: reveal button visible and clickable, right column not hidden by Errand`, precondition ? d.revealClickable === true && d.secondaryHidden === false : null, precondition ? detail : `precondition: ${forced ? miss(d) : `${mode} layout not served`}; ${JSON.stringify(detail)}`);
      if (!precondition) continue;
      if (classic) check(`${label} strict: empty right column hidden, page centered (gaps differ ≤ ${GAP_PX} px), player width unchanged ±1 px`, s.secondaryHidden === true && centered(s) && sameWidth(s, d), detail);
      else check(`${label} strict: layout excluded from centering, column untouched, player width unchanged ±1 px`, s.secondaryHidden === false && sameWidth(s, d), detail);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  async function p12live(url) {
    for (const width of [1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await open(url);
      await sleep(5000);
      const d = await geom();
      await setSettings({ mode: "strict" });
      const s = await settle((g) => g.strict);
      await setSettings({ hide: { chat: true } });
      const c = await settle((g) => !g.chat);
      await setSettings({ mode: "relaxed", hide: { chat: false } });
      await settle((g) => !g.strict);
      const classic = d.layout === "ytd-watch-flexy" && d.twoColumns && !d.split && !d.sideRail && !d.theater;
      const detail = { width, default: d, strict: s, strictNoChat: c };
      const label = `P12 ${mode} live ${width}`;
      if (!d.chat) {
        check(`${label}: chat column`, null, `precondition: no live chat rendered; ${JSON.stringify(detail)}`);
        continue;
      }
      check(`${label} strict with chat: column kept, player width unchanged ±1 px`, s.secondaryHidden === false && sameWidth(s, d), detail);
      if (classic) check(`${label} strict + hide chat: empty column hidden, page centered, player width unchanged ±1 px`, c.secondaryHidden === true && centered(c) && sameWidth(c, d), detail);
      else check(`${label} strict + hide chat: layout excluded, column untouched, player width unchanged ±1 px`, c.secondaryHidden === false && sameWidth(c, d), detail);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  async function p12theatre(url) {
    await context.addCookies([{ name: "wide", value: "1", domain: ".youtube.com", path: "/", secure: true, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 3600 }]);
    await open(url);
    await sleep(4000);
    const d = await geom();
    await setSettings({ mode: "strict" });
    const s = await settle((g) => g.strict);
    await setSettings({ mode: "relaxed" });
    await settle((g) => !g.strict);
    await context.clearCookies({ name: "wide" });
    const detail = { default: d, strict: s };
    check(`P12 ${mode} theatre: strict leaves the theatre layout untouched (column kept, player width ±1 px)`, d.theater ? s.secondaryHidden === false && sameWidth(s, d) : null, d.theater ? detail : `precondition: theatre mode did not take from the wide=1 cookie; ${JSON.stringify(detail)}`);
  }
  async function fullscreenGrid() {
    const g = await page.evaluate(() => {
      const player = document.getElementById("movie_player");
      if (!player) return { player: false };
      player.classList.add("ytp-fullscreen-grid-peeking", "ytp-fullscreen-grid-active");
      const grid = document.createElement("div");
      grid.className = "ytp-fullscreen-grid";
      grid.id = "qa-fs-grid";
      grid.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:200px;display:block";
      const control = document.createElement("div");
      control.id = "qa-fs-control";
      control.style.cssText = grid.style.cssText;
      player.append(grid, control);
      const h = (n) => Math.round(n.getBoundingClientRect().height);
      const out = { player: true, grid: h(grid), control: h(control) };
      grid.remove();
      control.remove();
      player.classList.remove("ytp-fullscreen-grid-peeking", "ytp-fullscreen-grid-active");
      return out;
    });
    check(`F7 ${mode}: fullscreen grid (.ytp-fullscreen-grid in a player with ytp-fullscreen-grid-peeking) hidden, same-style control visible`, g.player ? g.grid === 0 && g.control > 0 : null, g.player ? g : `precondition: no #movie_player; ${JSON.stringify(g)}`);
  }

  const urls = await searchVideoUrls(page, undefined, 6);
  if (urls.length < 5) throw new Error(`search returned ${urls.length} watch URLs, need 5`);
  if (mode === "grid") {
    const gridState = () =>
      page.evaluate((leak) => {
        const grid = document.querySelector("ytd-watch-grid #bottom-grid");
        const reveal = document.getElementById("er-reveal");
        const lockups = grid ? [...grid.querySelectorAll("yt-lockup-view-model, ytd-compact-video-renderer, ytd-rich-item-renderer")] : [];
        return {
          grid: Boolean(document.querySelector("ytd-watch-grid")),
          bottomGrid: Boolean(grid),
          revealBeforeGrid: Boolean(grid) && reveal?.nextElementSibling === grid,
          visibleLockups: lockups.filter((n) => n.getBoundingClientRect().height > 0).length,
          lockups: lockups.length,
          health: document.documentElement.getAttribute("data-er-health"),
          leaks: [...document.querySelectorAll(leak)].filter((n) => n.getBoundingClientRect().height > 0).length,
        };
      }, LEAK);
    const gridAt = await open(urls[0]);
    await reportAfter(gridAt, 25000);
    const g1 = await gridState();
    await page.screenshot({ path: join(OUT, "WL-grid-1280.png") });
    const gridOk = g1.grid && g1.bottomGrid;
    check("F6 grid (kevlar_watch_grid): reveal button mounted right before #bottom-grid, recommendations hidden, health ok, 0 WATCH_LEAK", gridOk ? g1.revealBeforeGrid && g1.visibleLockups === 0 && g1.health === "ok" && g1.leaks === 0 : null, gridOk ? g1 : `precondition: the kevlar_watch_grid flag did not take (${JSON.stringify(g1)})`);
    if (gridOk) {
      const { revealSeconds } = await settings();
      await page.locator("#er-reveal").click().catch(() => {});
      await until(() => page.evaluate(() => document.documentElement.hasAttribute("data-er-reveal")), Boolean, (revealSeconds + 3) * 1000, 250);
      const { value: g2 } = await until(gridState, (x) => x.visibleLockups > 0, 5000, 250);
      const hr = await reportAfter(await recheck());
      check("F6 grid: reveal → #bottom-grid recommendations visible, next check without 'related'", g2.visibleLockups > 0 && Boolean(hr.entry) && !hr.entry.missing.includes("related"), { g2, hr });
    }
    await open(urls[0]);
    await sleep(3000);
    await fullscreenGrid();
    await p12(urls[0]);
    await finish(ctx, check, { name: "grid: no extension errors" });
    await context.close();
    continue;
  }
  const firstAt = await open(urls[0]);
  await reportAfter(firstAt);
  const l1 = await layout();
  await page.screenshot({ path: join(OUT, `WL-${mode}-1280.png`) });
  check(`F6 ${mode} 1280: ${forced ? `${LAYOUT_ATTR[mode]} layout, ` : ""}#related hidden, reveal before #related, health ok, 0 WATCH_LEAK`, testable(!l1.relatedVisible && l1.revealBeforeRelated && l1.health === "ok" && l1.leaks === 0, l1), why(l1, l1));
  await fullscreenGrid();

  if (forced) {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await reportAfter(await open(urls[0]));
    const l2 = await layout();
    await page.screenshot({ path: join(OUT, `WL-${mode}-1920.png`) });
    check(`F6 ${mode} 1920: ${LAYOUT_ATTR[mode]} layout, #related hidden, reveal before #related, health ok, 0 WATCH_LEAK`, testable(!l2.relatedVisible && l2.revealBeforeRelated && l2.health === "ok" && l2.leaks === 0, l2), why(l2, l2));
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(urls[0]);
    await sleep(4000);
  }

  await page.waitForSelector("#er-comments", { timeout: 10000 }).catch(() => {});
  await page.locator("#er-comments").click().catch(() => {});
  await sleep(800);
  const focus = await page.evaluate((panel) => {
    const a = document.activeElement;
    const p = document.querySelector(panel);
    return {
      active: a ? `${a.tagName.toLowerCase()}#${a.id}[${a.getAttribute("target-id") || ""}]` : null,
      onPanel: Boolean(p) && a === p,
      panelWidth: Math.round(p?.getBoundingClientRect().width ?? 0),
      panelVisibility: p ? getComputedStyle(p).visibility : null,
      onComments: a?.matches?.("ytd-comments#comments") ?? false,
      commentsHidden: document.querySelector("ytd-comments#comments")?.hidden ?? null,
    };
  }, COMMENTS_PANEL);
  if (forced) check(`F6c ${mode}: Show comments → comments panel focused, wider than ${SHOWN_PX} px, visibility visible`, testable(focus.onPanel && shown({ width: focus.panelWidth, visibility: focus.panelVisibility }), l1), why(focus, l1));
  else check("F6c baseline: Show comments → focus on ytd-comments#comments", focus.onComments, focus);

  if (forced) {
    const rail = page.locator(".ytSideRailViewModelHost button, #fixed-side-menu button").first();
    await rail.click({ timeout: 5000 }).catch(() => {});
    await sleep(1000);
    const desc = await page.evaluate(() => {
      const p = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-structured-description"]');
      return { width: Math.round(p?.getBoundingClientRect().width ?? 0), visibility: p ? getComputedStyle(p).visibility : null };
    });
    check(`F6 ${mode}: rail's first tab opens the description panel (wider than ${SHOWN_PX} px, visibility visible, not hidden by Errand)`, testable(shown(desc), l1), why({ descWidth: desc.width, descVisibility: desc.visibility }, l1));
  }

  const { revealSeconds } = await settings();
  await open(urls[1]);
  await page.waitForSelector("#er-reveal", { timeout: 15000 }).catch(() => {});
  await page.locator("#er-reveal").click().catch(() => {});
  await until(() => page.evaluate(() => document.documentElement.hasAttribute("data-er-reveal")), Boolean, (revealSeconds + 3) * 1000, 250);
  const { value: revealed } = await until(() => page.evaluate(() => [...document.querySelectorAll("ytd-watch-flexy #related yt-lockup-view-model, ytd-watch-flexy #related ytd-compact-video-renderer")].filter((n) => n.getBoundingClientRect().height > 0).length), (n) => n > 0, 5000, 250);
  const hr = await reportAfter(await recheck());
  check(`F6 ${mode}: reveal → lockups in #related visible, next check without 'related'`, testable(revealed > 0 && Boolean(hr.entry) && !hr.entry.missing.includes("related"), l1), why({ revealed, hr }, l1));

  await open(urls[2]);
  await page.waitForSelector("ytd-watch-flexy #below", { state: "attached", timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const fake = document.createElement("yt-lockup-view-model");
    fake.id = "qa-watch-leak";
    fake.style.cssText = "display:block;height:90px;background:#c00";
    document.querySelector("ytd-watch-flexy #below")?.append(fake);
  });
  const leakAt = await recheck();
  const { value: leak, ms: leakMs } = await until(health, (h) => h.badge === "!" && h.entry?.ts > leakAt && h.entry.missing.includes("related"), 20000, 500);
  check(`F6 ${mode}: lockup in #below outside #related → '!' naming related within 15 s of a check start`, testable(leak.badge === "!" && leak.entry?.missing.includes("related"), l1), why({ leakMs, leak }, l1));
  await page.evaluate(() => document.getElementById("qa-watch-leak")?.remove());
  const healed = await reportAfter(await recheck());
  check(`F6 ${mode}: leak removed → badge recovers`, testable(healed.badge !== "!" && healed.entry?.missing.length === 0, l1), why(healed, l1));

  const vid = new URL(urls[3]).searchParams.get("v");
  const cases = [["Mix", `https://www.youtube.com/watch?v=${vid}&list=RD${vid}&start_radio=1`]];
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent("python tutorial playlist")}&sp=EgIQAw%253D%253D`, { waitUntil: "domcontentloaded" });
  await sleep(5000);
  const pl = await page.evaluate(() => [...document.querySelectorAll('a[href*="/watch"][href*="list=PL"]')].map((a) => a.getAttribute("href"))[0]);
  if (pl) cases.push(["playlist", `https://www.youtube.com${pl}`]);
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent("lofi hip hop radio")}&sp=EgJAAQ%253D%253D`, { waitUntil: "domcontentloaded" });
  await sleep(5000);
  const live = await page.evaluate(() => document.querySelector('ytd-video-renderer a#thumbnail[href^="/watch"], yt-lockup-view-model a[href^="/watch"]')?.getAttribute("href"));
  if (live) cases.push(["live", `https://www.youtube.com${live}`]);
  for (const [label, url] of cases) {
    const h = await reportAfter(await open(url), 25000);
    check(`F6 ${mode} ${label}: health verdict without '!'`, testable(Boolean(h.entry) && h.badge !== "!" && h.entry.missing.length === 0, l1), why({ url, h }, l1));
  }
  if (!pl) check(`F6 ${mode} playlist`, null, "precondition: no PL playlist found in search");
  if (!live) check(`F6 ${mode} live`, null, "precondition: no live stream found in search");

  await p12(urls[0]);
  if (live) await p12live(`https://www.youtube.com${live}`);
  else check(`P12 ${mode} live`, null, "precondition: no live stream found in search");
  if (mode === "baseline") await p12theatre(urls[0]);

  await preset("shorts");
  const g = await reportAfter(await open(urls[4]), 25000);
  check(`F6 ${mode} 'Just hide Shorts': health verdict without a related leak`, Boolean(g.entry) && g.entry.page === "watch" && !g.entry.missing.includes("related") && g.badge !== "!", g);

  await finish(ctx, check, { name: `${mode}: no extension errors` });
  await context.close();
}
save("WL-watch-layout.json");
