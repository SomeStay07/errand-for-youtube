import { fileURLToPath } from "node:url";
// qa-tester 0.5.0: which element overflows in strict + dark at 1366×768, and does relaxed mode do it too.
import { join } from "node:path";
import { launch, consent, sleep, closeWelcome, settingsApi } from "./harness.mjs";
const OUTDIR = join(fileURLToPath(new URL("../..", import.meta.url)), ".e2e-out/qa-050");
const RESULTS = `https://www.youtube.com/results?search_query=${encodeURIComponent("rick astley never gonna give you up")}`;
const VIDEOS = (process.env.VIDEOS || "dQw4w9WgXcQ").split(",");
const ctx = await launch({ name: "qa-v05-overflow-probe", width: 1366, height: 768 });
await closeWelcome(ctx);
const { set } = settingsApi(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
await ctx.context.addCookies([{ name: "PREF", value: "f6=400&hl=en&gl=US", domain: ".youtube.com", path: "/", secure: true, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 }]);
await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
await consent(page);
const probe = () => page.evaluate(() => {
  const d = document.documentElement;
  const chain = (n) => { const out = []; for (let x = n; x && x !== document.body; x = x.parentElement) out.push(`${x.tagName.toLowerCase()}${x.id ? "#" + x.id : ""}${typeof x.className === "string" && x.className ? "." + x.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}`); return out.slice(0, 7).join(" < "); };
  const wide = [...document.querySelectorAll("body *")].filter((n) => n.getBoundingClientRect().right > d.clientWidth + 1 && n.getBoundingClientRect().width > 0).slice(0, 3).map((n) => { const r = n.getBoundingClientRect(); return { chain: chain(n), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }; });
  const player = document.getElementById("movie_player")?.getBoundingClientRect();
  return { over: d.scrollWidth - d.clientWidth, dark: d.hasAttribute("dark"), cinematics: Boolean(document.querySelector("#cinematics canvas, #cinematics-container canvas")), player: player ? [Math.round(player.left), Math.round(player.right)] : null, wide };
});
for (const v of VIDEOS) {
  for (const mode of ["strict", "relaxed", "strict-nocinematics"]) {
    await set({ mode: mode.startsWith("strict") ? "strict" : "relaxed" });
    await page.goto(`https://www.youtube.com/watch?v=${v}`, { waitUntil: "domcontentloaded", referer: RESULTS });
    await page.waitForSelector("#movie_player", { state: "attached", timeout: 20000 }).catch(() => {});
    await sleep(7000);
    if (mode === "strict-nocinematics") await page.addStyleTag({ content: "#cinematics, #cinematics-container { display: none !important; }" });
    await sleep(800);
    const r = await probe();
    console.log(`INFO ${v} ${mode}: ${JSON.stringify(r)}`);
    if (mode === "strict") await page.screenshot({ path: join(OUTDIR, `overflow-probe-${v}-strict-dark.png`) });
  }
}
await ctx.context.close();
process.exit();
