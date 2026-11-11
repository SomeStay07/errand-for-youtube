import { launch, reporter, searchVideoUrls, sleep, until, closeWelcome, healthOf, newTab, openRealPopup, finish } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "host-health" });
const { context } = ctx;
await closeWelcome(ctx);

const hostGranted = await ctx.worker.evaluate(() => (chrome.runtime.getManifest().host_permissions ?? []).includes("https://www.youtube.com/*"));
console.log("host_permissions for www.youtube.com:", hostGranted);
const DELAY = await ctx.worker.evaluate(() => globalThis.ErrandLib.HEALTH_DELAY_MS);
const W = context.pages()[0] || (await context.newPage());
const urls = await searchVideoUrls(W, undefined, 4);
if (urls.length < 2) throw new Error(`search returned ${urls.length} watch URLs, need 2`);

const { page, tabId } = await newTab(ctx);
await page.addInitScript(() => {
  if (sessionStorage.getItem("qaBreak") === "0") return;
  setInterval(() => {
    const r = document.querySelector("ytd-watch-flexy #related");
    if (r) r.id = "related-renamed";
  }, 100);
});

const GRACE_MS = 600;
const stale = (rows, before = Infinity) => rows.filter((r) => r.missing && r.missing !== "ok" && r.at >= GRACE_MS && r.at < before);
const waitBang = () => until(() => healthOf(ctx, tabId), (h) => h.entry?.missing.includes("related") && h.badge === "!", 5 * DELAY, 250);

async function samplesAfter(action, ms = 3000) {
  const t0 = Date.now();
  await action();
  const rows = [];
  while (Date.now() - t0 < ms) {
    const h = await healthOf(ctx, tabId);
    rows.push({ at: Date.now() - t0, missing: h.entry ? h.entry.missing.join(",") || "ok" : null, badge: h.badge });
    await sleep(150);
  }
  return rows;
}

await page.goto(urls[0], { waitUntil: "domcontentloaded" });
const { value: first } = await waitBang();
check("precondition: forced leak shows \"!\" on the tab", first.entry?.missing.includes("related") && first.badge === "!", first);

const stillBroken = await samplesAfter(() => page.reload({ waitUntil: "commit" }));
const staleWhileBroken = stale(stillBroken, DELAY - 1000);
check(
  "H1 a reload drops the old health entry before the new check (no stale \"!\" from the last page load)",
  staleWhileBroken.length === 0,
  { hostGranted, staleSamples: staleWhileBroken.length, samples: stillBroken },
);
const { value: again } = await waitBang();
check("H2 still broken after the reload: \"!\" comes back from the new check", again.entry?.missing.includes("related") && again.badge === "!", again);

await page.evaluate(() => sessionStorage.setItem("qaBreak", "0"));
const reloadedAt = Date.now();
const healed = await samplesAfter(() => page.reload({ waitUntil: "commit" }), 1500);
const popup = await openRealPopup(ctx, page);
const shown = await popup.eval(() => {
  const n = document.getElementById("health");
  return { cls: n.className, hidden: n.hidden, text: n.textContent };
});
const popupAt = Date.now() - reloadedAt;
await popup.close();
const staleAfterFix = stale(healed);
check(
  "H3 cause gone + reload: the popup and badge never show the old \"!\" while the new check runs",
  staleAfterFix.length === 0 && healed.every((r) => r.badge !== "!") && !(shown.cls === "warn" && !shown.hidden),
  { hostGranted, popupAt, popup: shown, staleSamples: staleAfterFix.length, samples: healed },
);
const { value: clean } = await until(() => healthOf(ctx, tabId), (h) => h.entry && !h.entry.missing.length, 5 * DELAY, 250);
check("H4 cause gone: a clean entry arrives, no \"!\"", clean.entry?.missing.length === 0 && clean.badge !== "!", clean);

await page.evaluate(() => sessionStorage.removeItem("qaBreak"));
await page.reload({ waitUntil: "domcontentloaded" });
await waitBang();
const spa = await samplesAfter(() => page.evaluate((u) => {
  const a = document.createElement("a");
  a.href = new URL(u).pathname + new URL(u).search;
  document.querySelector("ytd-app").append(a);
  a.click();
}, urls[1]), 2500);
const staleAfterSpa = stale(spa);
check("H6 in-app navigation to another video drops the old page's \"!\" entry", staleAfterSpa.length === 0, { hostGranted, staleSamples: staleAfterSpa.length, samples: spa });

const leave = await samplesAfter(() => page.goto("data:text/html,<p>away</p>"), 1500);
const last = leave.at(-1);
check("H5 leaving YouTube drops the entry and the \"!\"", last.missing === null && last.badge !== "!", { hostGranted, samples: leave });

await finish(ctx, check);
save("v04-host-health.json");
await context.close();
