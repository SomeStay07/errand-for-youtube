// qa-tester probe: timeline of YouTube's autoplay toggle and Errand's autoplayOff flag across watch loads (default mode).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, consent, sleep, closeWelcome, storage, OUT } from "./harness.mjs";

const IDS = (process.env.IDS || "jNQXAC9IVRw,9bZkp7q19f0,jNQXAC9IVRw").split(",");
const ctx = await launch({ name: "qa-flag-probe", width: 1280, height: 800 });
await closeWelcome(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
const runs = [];
for (const [i, id] of IDS.entries()) {
  await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: "commit" });
  const t0 = Date.now();
  const tl = [];
  let lastKey = "";
  while (Date.now() - t0 < 10000) {
    const s = await page
      .evaluate(() => ({
        checked: document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"] .ytp-autonav-toggle-button')?.getAttribute("aria-checked") ?? null,
        visible: Boolean(document.querySelector('button[data-tooltip-target-id="ytp-autonav-toggle-button"]:not([style*="none"])')),
      }))
      .catch(() => ({ nav: true }));
    const flag = (await storage(ctx, ["autoplayOff"]).catch(() => ({}))).autoplayOff ?? null;
    const key = JSON.stringify({ ...s, flag });
    if (key !== lastKey) tl.push({ ms: Date.now() - t0, ...s, flag });
    lastKey = key;
    await sleep(50);
  }
  if (i === 0) await consent(page);
  runs.push({ id, tl });
  console.log(id, JSON.stringify(tl));
}
writeFileSync(join(OUT, "autoplay-flag-probe.json"), JSON.stringify(runs, null, 2));
await ctx.context.close();
