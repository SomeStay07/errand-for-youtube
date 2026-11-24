import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, reporter, sleep, until, finish, distStale, searchVideoUrls, OUT, EXT } from "./harness.mjs";

if (!process.env.E2E_GATE && !process.env.E2E_ALLOW_STALE && distStale(EXT).length) throw new Error(`${EXT} is older than the sources (${distStale(EXT).join(", ")}); run npm run build`);

const { check, save } = reporter();
const copy = join(OUT, "ext-copy");
rmSync(copy, { recursive: true, force: true });
cpSync(EXT, copy, { recursive: true });
const bg = join(copy, "background.js");
writeFileSync(bg, readFileSync(bg, "utf8") + `\nchrome.runtime.onInstalled.addListener((d) => chrome.storage.local.get("__installs").then(({ __installs = [] }) => chrome.storage.local.set({ __installs: [...__installs, d.reason + ":" + (d.previousVersion || "")] })));\n`);
const manifestPath = join(copy, "manifest.json");
const setVersion = (version) => {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.version = version;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
};
const pageTargets = async (ctx) => (await (await fetch(`http://127.0.0.1:${ctx.port}/json/list`)).json()).filter((t) => t.type === "page").map((t) => t.url);
const opened = (tabs) => tabs.filter((u) => u.startsWith("chrome-extension://") || /^https?:/.test(u));
const read = async (ctx, keys) => {
  const [worker] = ctx.context.serviceWorkers().filter((w) => w.url().includes(ctx.extId)).slice(-1);
  return worker.evaluate((k) => chrome.storage.local.get(k).then((d) => ({ ...d, __version: chrome.runtime.getManifest().version })), keys);
};

setVersion("0.2.1");
let ctx = await launch({ name: "update", ext: copy, args: ["--enable-unsafe-extension-debugging"] });
const { value: first } = await until(async () => ctx.context.pages().filter((p) => p.url().endsWith("/welcome.html")), (w) => w.length > 0, 10000, 200);
await sleep(500);
check("A1 fresh install (0.2.1): one welcome tab", first.length === 1, `${first.length}`);
await first[0].locator('label.choice:has(input[value="subs"])').click();
const { value: fresh } = await until(() => read(ctx, ["updateNote", "settings"]), (d) => d.settings?.homeTarget === "subs", 5000, 200);
check("S6 fresh install stores no updateNote", fresh.updateNote === undefined, JSON.stringify(fresh));
await first[0].close();
const LEGACY_DAY = "2026-10-01";
const legacy = {
  settings: { mode: "auto", strictStart: "22:00", strictEnd: "06:00", homeTarget: "subs", shortsMode: "watch", hide: { related: true, endscreen: true, comments: false }, stopAutoplay: true, revealSeconds: 10, strictSkipUntil: Date.now() - 86400000, legacyFlag: true },
  stats: { [LEGACY_DAY]: { done: 3, closed: 2 } },
};
const seeder = await ctx.context.newPage();
await seeder.goto(`chrome-extension://${ctx.extId}/popup.html`);
await seeder.evaluate((d) => chrome.storage.local.set(d), legacy);
await seeder.close();

async function update(version, prev, note) {
  setVersion(version);
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${ctx.port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  const reply = await new Promise((r) => {
    ws.addEventListener("message", (e) => r(JSON.parse(e.data)));
    ws.send(JSON.stringify({ id: 1, method: "Extensions.loadUnpacked", params: { path: copy } }));
  });
  ws.close();
  if (reply.error) throw new Error(`Extensions.loadUnpacked: ${JSON.stringify(reply.error)}`);
  const probe = () => read(ctx, ["settings", "__installs", "updateNote"]).catch(() => null);
  const { value: back, ok } = await until(probe, (d) => d?.__version === version && d.__installs?.at(-1) === `update:${prev}`, 20000, 500);
  if (!ok) throw new Error(`extension did not come back as ${version} after update from ${prev}: ${JSON.stringify(back)}`);
  const { value: data } = note ? await until(probe, (d) => d?.updateNote !== undefined, 5000, 200) : { value: (await sleep(1500), await probe()) };
  const tabs = await pageTargets(ctx);
  console.log(`onInstalled reasons after ${version}:`, data.__installs);
  return { v: data.__version, tabs, data };
}

const patch = await update("0.2.2", "0.2.1", false);
check("A1 patch update 0.2.1 → 0.2.2 opens no tab", patch.v === "0.2.2" && patch.data.__installs?.at(-1) === "update:0.2.1" && opened(patch.tabs).length === 0, { version: patch.v, tabs: patch.tabs, reasons: patch.data.__installs });
const kept = (data) => ctx.worker.evaluate((st) => {
  const m = globalThis.ErrandLib.mergeSettings(st);
  return { homeTarget: m.homeTarget, mode: m.mode, window: `${m.strictStart}-${m.strictEnd}`, comments: m.hide.comments, chat: m.hide.chat, days: m.strictDays, legacyFlag: "legacyFlag" in m };
}, data.settings);
const keptPatch = await kept(patch.data);
check("A1 0.1-shaped settings (no hide.chat, no strictDays, stray key) survive the patch update", keptPatch.homeTarget === "subs" && keptPatch.mode === "auto" && keptPatch.window === "22:00-06:00" && keptPatch.comments === false && keptPatch.chat === false && Array.isArray(keptPatch.days) && keptPatch.days.length > 0 && !keptPatch.legacyFlag, keptPatch);
check("S6 patch update 0.2.1 → 0.2.2 stores no updateNote", patch.data.updateNote === undefined, JSON.stringify(patch.data.updateNote));

const minor = await update("0.3.0", "0.2.2", true);
check("A1 minor update 0.2.2 → 0.3.0 opens no tab", minor.v === "0.3.0" && minor.data.__installs?.at(-1) === "update:0.2.2" && opened(minor.tabs).length === 0, { version: minor.v, tabs: minor.tabs, reasons: minor.data.__installs });
const keptMinor = await kept(minor.data);
const statsMinor = await ctx.worker.evaluate(() => chrome.storage.local.get("stats").then((d) => d.stats));
check("A1 settings and stats from 0.1/0.2 survive the minor update", JSON.stringify(keptMinor) === JSON.stringify(keptPatch) && statsMinor?.[LEGACY_DAY]?.done === 3 && statsMinor[LEGACY_DAY].closed === 2, { keptMinor, stats: statsMinor?.[LEGACY_DAY] ?? null });
check("S6 minor update 0.2.2 → 0.3.0 stores updateNote { version: '0.3', shown: 0 }", minor.data.updateNote?.version === "0.3" && minor.data.updateNote?.shown === 0, JSON.stringify(minor.data.updateNote));
await ctx.worker.evaluate(() => chrome.storage.local.get("settings").then(({ settings }) => chrome.storage.local.remove("autoplayOff").then(() => chrome.storage.local.set({ settings: { ...settings, stopAutoplay: false, endPrompt: true } }))));
const f1 = await update("0.4.0", "0.3.0", true);
const raw = f1.data.settings;
const merged = await ctx.worker.evaluate((st) => globalThis.ErrandLib.mergeSettings(st), raw);
const { value: flagOff } = await until(() => read(ctx, ["autoplayOff"]), (d) => d?.autoplayOff !== undefined, 2000, 200);
check("F1 update 0.3.0 → 0.4.0 with autoplay left to YouTube (stopAutoplay false): no autoplayOff flag", flagOff?.autoplayOff === undefined, flagOff);
check("F1 a 0.3 profile with autoplay on and the prompt on updates to 0.4: read as (false, false), nothing rewritten at update", raw.stopAutoplay === false && raw.endPrompt === true && merged.stopAutoplay === false && merged.endPrompt === false && merged.homeTarget === "subs", { raw: [raw.stopAutoplay, raw.endPrompt], merged: [merged.stopAutoplay, merged.endPrompt] });

const yt = await ctx.context.newPage();
const [watchUrl] = await searchVideoUrls(yt, undefined, 2);
await yt.goto(watchUrl, { waitUntil: "domcontentloaded" });
await until(() => yt.evaluate(() => document.documentElement.dataset.erPage), (v) => v === "watch", 15000, 250);
await sleep(3000);
const ended = () => yt.evaluate(async () => {
  document.getElementById("er-end")?.remove();
  const v = document.querySelector("video.html5-main-video");
  if (!v) return null;
  v.dispatchEvent(new Event("ended"));
  await new Promise((r) => setTimeout(r, 1500));
  return Boolean(document.getElementById("er-end"));
});
const legacyPrompt = await ended();

const popup = await ctx.context.newPage();
await popup.goto(`chrome-extension://${ctx.extId}/popup.html`);
await sleep(600);
const shown = await popup.locator("#endMode").inputValue();
await popup.selectOption("#homeTarget", "wl");
await popup.selectOption("#homeTarget", "subs");
const { value: saved } = await until(() => ctx.worker.evaluate(() => chrome.storage.local.get("settings").then(({ settings }) => settings)), (st) => st?.homeTarget === "subs" && st.endPrompt === false, 3000, 100);
check("F1 after the update the popup shows Leave it to YouTube and the first save stores (false, false)", shown === "youtube" && saved?.stopAutoplay === false && saved?.endPrompt === false, { shown, stored: [saved?.stopAutoplay, saved?.endPrompt] });

await ctx.worker.evaluate(() => chrome.storage.local.get("settings").then(({ settings }) => chrome.storage.local.set({ settings: { ...settings, stopAutoplay: true, endPrompt: true } })));
await sleep(800);
const controlPrompt = await ended();
check("F1 content.js shows no end prompt on that profile (control: the same synthetic end shows it once the prompt is on)", controlPrompt === true ? legacyPrompt === false : null, { legacyPrompt, controlPrompt, url: watchUrl });

await yt.close();
await popup.close();
await ctx.worker.evaluate(() => chrome.storage.local.remove(["autoplayOff", "settings"]));
let defaultsCase = null;
try {
  await update("0.3.1", "0.4.0", false);
  await ctx.worker.evaluate(() => chrome.storage.local.remove(["autoplayOff", "settings"]));
  await update("0.4.1", "0.3.1", false);
  const { value } = await until(() => read(ctx, ["autoplayOff", "settings"]), (d) => d?.autoplayOff === true, 3000, 200);
  defaultsCase = value;
} catch (e) {
  defaultsCase = { error: String(e).slice(0, 200) };
}
check("F1 update 0.3.1 → 0.4.1 with default settings (none stored, stopAutoplay true): autoplayOff flag stored", defaultsCase?.error ? null : defaultsCase?.autoplayOff === true && defaultsCase.settings === undefined, defaultsCase?.error ? `precondition: could not load 0.3.1 over 0.4.0 to set up the case; ${defaultsCase.error}` : defaultsCase);

const STORED_0_4_CUSTOM = {"mode":"auto","strictStart":"22:00","strictEnd":"07:00","strictDays":[1,3,5],"hide":{"related":true,"endscreen":true,"comments":true,"chat":true,"notifications":false,"metrics":true,"thumbs":false},"homeTarget":"wl","shortsMode":"block","stopAutoplay":true,"endPrompt":false,"revealSeconds":30,"strictSkipUntil":1794002400000};
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const T2 = "T2 update 0.4.0 → 0.5.0: storage differs only by updateNote, settings byte-identical";
const everything = () => read(ctx, null).then(({ __installs, __version, ...rest }) => ({ version: __version, data: rest })).catch(() => null);
const seeded = { ...STORED_0_4_CUSTOM, strictSkipUntil: Date.now() + 6 * 3600000 };
let t2 = null;
try {
  await update("0.4.0", "0.4.1", false);
  const day = new Date().toISOString().slice(0, 10);
  await ctx.worker.evaluate((seed) => chrome.storage.local.clear().then(() => chrome.storage.local.set(seed)), {
    settings: seeded,
    autoplayOff: true,
    stats: { [day]: { done: 2, closed: 1 } },
    errandLast: { text: "rust ownership", ts: Date.now() - 3600000 },
    intent: { text: "rust ownership", ts: Date.now() - 60000 },
    updateNote: { version: "0.4", shown: 3 },
    rateNote: { shown: 1, done: false },
    log: [{ ts: Date.now() - 86400000, page: "watch", missing: ["related"] }],
  });
  await sleep(1500);
  const before = await everything();
  await update("0.5.0", "0.4.0", false);
  const { value: after } = await until(everything, (d) => d?.version === "0.5.0" && d.data.updateNote?.version === "0.5", 5000, 200);
  const keys = [...new Set([...Object.keys(before.data), ...Object.keys(after.data)])];
  const changed = keys.filter((k) => JSON.stringify(before.data[k]) !== JSON.stringify(after.data[k]));
  t2 = { before, after, changed, settingsSame: JSON.stringify(before.data.settings) === JSON.stringify(after.data.settings) && canon(after.data.settings) === canon(seeded) };
} catch (e) {
  t2 = { error: String(e).slice(0, 200) };
}
if (t2.error) check(T2, null, `precondition: could not load 0.4.0 and then 0.5.0 over it; ${t2.error}`);
else check(T2, t2.before.version === "0.4.0" && t2.settingsSame && JSON.stringify(t2.changed) === '["updateNote"]' && t2.after.data.updateNote.shown === 0, { changed: t2.changed, settingsSame: t2.settingsSame, note: [t2.before.data.updateNote, t2.after.data.updateNote], autoplayOff: [t2.before.data.autoplayOff, t2.after.data.autoplayOff], ...(t2.settingsSame ? {} : { seeded, before: t2.before.data.settings, after: t2.after.data.settings }) });

check("A1 plain browser restart opens no welcome tab", null, "Chrome for Testing reinstalls --load-extension on every launch (reason 'install'), so a restart cannot be simulated here; manual check");
await finish(ctx, check);
save("A-update-results.json");
await ctx.context.close();
