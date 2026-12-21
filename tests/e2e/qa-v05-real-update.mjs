import { fileURLToPath } from "node:url";
// qa-tester 0.5.0: T2 with the real code. Installs the 0.4.0 files (git d759dcb, extracted to
// .e2e-out/qa-050/ext040), changes settings through the 0.4.0 popup UI, then swaps in dist/chrome (0.5.0)
// at the same path and reloads it as an update (Extensions.loadUnpacked). Compares all of storage.local.
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, consent, sleep, until, finish, EXT } from "./harness.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OLD = join(ROOT, ".e2e-out/qa-050/ext040");
const DIR = join(ROOT, ".e2e-out/qa-050/ext-update");
const { check, save } = reporter();
rmSync(DIR, { recursive: true, force: true });
cpSync(OLD, DIR, { recursive: true });

const ctx = await launch({ name: "qa-v05-real-update", ext: DIR, args: ["--enable-unsafe-extension-debugging"] });
const { context } = ctx;
const read = async () => {
  const [w] = context.serviceWorkers().filter((x) => x.url().includes(ctx.extId)).slice(-1);
  return w.evaluate(() => chrome.storage.local.get(null).then((d) => ({ v: chrome.runtime.getManifest().version, d })));
};
await until(async () => context.pages().some((p) => p.url().endsWith("/welcome.html")), Boolean, 10000, 200);
for (const p of context.pages()) if (p.url().includes("welcome.html")) await p.close();
const v0 = await read();
check("precondition: 0.4.0 installed from git d759dcb", v0.v === "0.4.0", { v: v0.v });

const popup = await context.newPage();
await popup.setViewportSize({ width: 340, height: 900 });
await popup.goto(`chrome-extension://${ctx.extId}/popup.html`);
await popup.waitForSelector("#homeTarget", { timeout: 5000 }).catch(() => {});
const options = await popup.evaluate(() => Object.fromEntries(["homeTarget", "shortsMode", "endMode", "mode"].map((id) => [id, [...(document.getElementById(id)?.querySelectorAll("option,input[type=radio]") || [])].map((o) => o.value)])));
console.log("INFO 0.4 popup options", JSON.stringify(options));
const pick = async (id, want) => {
  const tag = await popup.evaluate((i) => document.getElementById(i)?.tagName, id);
  if (tag === "SELECT") await popup.selectOption(`#${id}`, want);
  else await popup.check(`#${id} input[value="${want}"]`, { force: true }).catch(async () => popup.evaluate(([i, v]) => document.querySelector(`#${i} input[value="${v}"]`)?.click(), [id, want]));
  await sleep(400);
};
const other = (id, cur) => options[id]?.find((v) => v !== cur);
const s0 = (await read()).d.settings || {};
await pick("homeTarget", options.homeTarget.includes("subs") ? "subs" : other("homeTarget", s0.homeTarget));
await pick("shortsMode", options.shortsMode.includes("block") ? "block" : other("shortsMode", s0.shortsMode));
if (options.endMode?.length) await pick("endMode", options.endMode.includes("stop") ? "stop" : other("endMode", "ask"));
const boxes = await popup.evaluate(() => [...document.querySelectorAll("#hide input[type=checkbox]")].map((b) => ({ name: b.name || b.value || b.id, checked: b.checked })));
console.log("INFO 0.4 hide boxes", JSON.stringify(boxes));
await popup.evaluate(() => {
  const box = [...document.querySelectorAll("#hide input[type=checkbox]")].filter((b) => !b.disabled);
  box[0]?.click();
  box.at(-1)?.click();
});
await sleep(800);
await popup.evaluate(() => {
  const more = document.getElementById("more");
  if (more && "open" in more) more.open = true;
});
if (options.mode?.includes("auto")) await pick("mode", "auto");
await sleep(500);
await popup.evaluate(() => {
  for (const [id, v] of [["strictStart", "07:30"], ["strictEnd", "08:15"]]) {
    const n = document.getElementById(id);
    if (n) {
      n.value = v;
      n.dispatchEvent(new Event("input", { bubbles: true }));
      n.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
});
await sleep(1000);
await popup.close();
// Add the rest of a lived-in 0.4 profile the popup can't produce in a few clicks.
const [w04] = context.serviceWorkers().filter((x) => x.url().includes(ctx.extId)).slice(-1);
await w04.evaluate(() => chrome.storage.local.set({ stats: { "2026-11-20": { done: 4, closed: 2 } }, errandLast: { text: "rust ownership", ts: Date.now() - 3600000 }, rateNote: { shown: 1, done: false } }));
const page = await context.newPage();
await page.goto("https://www.youtube.com/watch?v=dQw4w9WgXcQ", { waitUntil: "domcontentloaded" });
await consent(page);
await sleep(3000);
const before = await read();
console.log("INFO 0.4 storage before", JSON.stringify(before.d));

rmSync(DIR, { recursive: true, force: true });
cpSync(EXT, DIR, { recursive: true });
const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${ctx.port}/json/version`)).json();
const ws = new WebSocket(webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
const reply = await new Promise((r) => {
  ws.addEventListener("message", (e) => r(JSON.parse(e.data)));
  ws.send(JSON.stringify({ id: 1, method: "Extensions.loadUnpacked", params: { path: DIR } }));
});
ws.close();
if (reply.error) console.log("INFO loadUnpacked error", JSON.stringify(reply.error));
const { value: after, ok } = await until(() => read().catch(() => null), (x) => x?.v === "0.5.0", 20000, 500);
await sleep(2000);
const final = await read();
const keys = [...new Set([...Object.keys(before.d), ...Object.keys(final.d)])];
const changed = keys.filter((k) => JSON.stringify(before.d[k]) !== JSON.stringify(final.d[k]));
check("T2 real 0.4.0 → 0.5.0 update (same path): version 0.5.0", ok, { v: after?.v, reply: reply.error ?? "ok" });
check("T2 real update: settings written by the 0.4.0 popup are byte-identical after the update", JSON.stringify(before.d.settings) === JSON.stringify(final.d.settings), { before: before.d.settings, after: final.d.settings });
check("T2 real update: storage keys changed only by updateNote (plus 0.5 health/session keys none in local)", changed.every((k) => k === "updateNote"), { changed, updateNote: final.d.updateNote });

const tabsNow = (await (await fetch(`http://127.0.0.1:${ctx.port}/json/list`)).json()).filter((t) => t.type === "page").map((t) => t.url);
check("T2 real update opens no new tab (no welcome)", !tabsNow.some((u) => u.includes("welcome.html")), tabsNow);
// 0.5 popup reads the same choices.
const p5 = await context.newPage();
await p5.goto(`chrome-extension://${ctx.extId}/popup.html`);
await sleep(1500);
const shown = await p5.evaluate(() => Object.fromEntries(["homeTarget", "shortsMode", "endMode", "mode"].map((id) => {
  const n = document.getElementById(id);
  return [id, n?.tagName === "SELECT" ? n.value : n?.querySelector("input:checked")?.value ?? null];
})));
const merged = await ctx.worker.evaluate((st) => globalThis.ErrandLib.mergeSettings(st), final.d.settings);
check("T2 real update: the 0.5 popup shows the 0.4 choices", shown.homeTarget === merged.homeTarget && shown.shortsMode === merged.shortsMode && shown.mode === merged.mode, { shown, merged: { homeTarget: merged.homeTarget, shortsMode: merged.shortsMode, mode: merged.mode, strict: [merged.strictStart, merged.strictEnd] } });
await finish(ctx, check);
save("qa-v05-real-update.json");
await context.close();
process.exit();
