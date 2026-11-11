// qa-tester probe (v0.4 playback QA): which videos actually play in Chrome for Testing.
// No bypass of YouTube's bot check: harness defaults only, muted. Output: OUT/probe.json
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, consent, sleep, closeWelcome, OUT } from "./harness.mjs";

const IDS = (process.env.IDS || "jNQXAC9IVRw,dQw4w9WgXcQ,aqz-KE-bpKQ,9bZkp7q19f0").split(",");
const ctx = await launch({ name: "play-probe", width: 1280, height: 800 });
await closeWelcome(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
const out = [];
for (const id of IDS) {
  await page.goto(id.startsWith("http") ? id : `https://www.youtube.com/watch?v=${id}`, { waitUntil: "domcontentloaded" });
  await consent(page);
  await sleep(8000);
  const r = await page.evaluate(() => {
    const v = document.querySelector("video.html5-main-video");
    if (v) v.muted = true;
    const err = document.querySelector(".ytp-error, yt-playability-error-supported-renderers");
    return {
      duration: v?.duration ?? null,
      t: v?.currentTime ?? null,
      paused: v?.paused ?? null,
      readyState: v?.readyState ?? null,
      error: err && err.getClientRects().length ? (err.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140) : null,
      title: document.querySelector("ytd-watch-metadata h1")?.textContent.trim().slice(0, 60) ?? null,
    };
  });
  out.push({ id, ...r });
  console.log(id, JSON.stringify(r));
}
writeFileSync(join(OUT, "probe.json"), JSON.stringify(out, null, 2));
await ctx.context.close();
