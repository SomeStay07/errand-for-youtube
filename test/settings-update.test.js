const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const L = require("../lib.js");

const root = path.join(__dirname, "..");

const STORED_0_4 = {
  ask: {"mode":"relaxed","strictStart":"09:00","strictEnd":"18:00","strictDays":[1,2,3,4,5],"hide":{"related":true,"endscreen":true,"comments":true,"chat":false,"notifications":false,"metrics":false,"thumbs":false},"homeTarget":"ask","shortsMode":"watch","stopAutoplay":true,"endPrompt":true,"revealSeconds":10},
  shorts: {"mode":"relaxed","strictStart":"09:00","strictEnd":"18:00","strictDays":[1,2,3,4,5],"hide":{"related":false,"endscreen":false,"comments":false,"chat":false,"notifications":false,"metrics":false,"thumbs":false},"homeTarget":"feed","shortsMode":"watch","stopAutoplay":false,"endPrompt":false,"revealSeconds":10},
  subs: {"mode":"relaxed","strictStart":"09:00","strictEnd":"18:00","strictDays":[1,2,3,4,5],"hide":{"related":true,"endscreen":true,"comments":true,"chat":false,"notifications":false,"metrics":false,"thumbs":false},"homeTarget":"subs","shortsMode":"watch","stopAutoplay":true,"endPrompt":true,"revealSeconds":10},
  custom: {"mode":"auto","strictStart":"22:00","strictEnd":"07:00","strictDays":[1,3,5],"hide":{"related":true,"endscreen":true,"comments":true,"chat":true,"notifications":false,"metrics":true,"thumbs":false},"homeTarget":"wl","shortsMode":"block","stopAutoplay":true,"endPrompt":false,"revealSeconds":30,"strictSkipUntil":1794002400000},
};

const DEFAULTS_0_4 = {"mode":"relaxed","strictStart":"09:00","strictEnd":"18:00","strictDays":[1,2,3,4,5],"hide":{"related":true,"endscreen":true,"comments":true,"chat":false,"notifications":false,"metrics":false,"thumbs":false},"homeTarget":"ask","shortsMode":"watch","stopAutoplay":true,"endPrompt":true,"revealSeconds":10};

const PRESETS_0_4 = {"ask":{"homeTarget":"ask","shortsMode":"watch","stopAutoplay":true,"endPrompt":true,"hide":{"related":true,"endscreen":true,"comments":true}},"shorts":{"homeTarget":"feed","shortsMode":"watch","stopAutoplay":false,"endPrompt":false,"hide":{"related":false,"endscreen":false,"comments":false}},"subs":{"homeTarget":"subs","shortsMode":"watch","stopAutoplay":true,"endPrompt":true,"hide":{"related":true,"endscreen":true,"comments":true}}};

test("settings saved by 0.4 read back unchanged, twice over", () => {
  for (const [name, stored] of Object.entries(STORED_0_4)) {
    const copy = structuredClone(stored);
    assert.deepEqual(L.mergeSettings(copy), stored, name);
    assert.deepEqual(L.mergeSettings(L.mergeSettings(copy)), stored, name);
    assert.deepEqual(copy, stored, `${name}: mergeSettings must not touch what it reads`);
  }
});

test("the three 0.4 presets are still recognised and the custom setup matches none", () => {
  for (const id of ["ask", "shorts", "subs"]) assert.equal(L.presetOf(STORED_0_4[id]), id);
  assert.equal(L.presetOf(STORED_0_4.custom), null);
  assert.equal(L.endModeOf(STORED_0_4.custom), "stop");
});

test("defaults and presets are the ones 0.4 shipped (a change here needs a line on the What changed page)", () => {
  assert.deepEqual(L.DEFAULTS, DEFAULTS_0_4);
  assert.deepEqual(L.PRESETS, PRESETS_0_4);
});

test("an update from 0.4.0 to 0.5.0 adds only the update note", () => {
  assert.deepEqual(L.updateNote("0.4.0", "0.5.0"), { version: "0.5", shown: 0 });
  for (const stored of [undefined, ...Object.values(STORED_0_4)]) assert.equal(L.autoplayOffOnUpdate("0.4.0", stored), false);
});

function runBackground({ now, local }) {
  const store = { local: structuredClone(local), session: {} };
  const writes = [];
  const listeners = {};
  const event = (name) => ({ addListener: (fn) => (listeners[name] = fn) });
  const area = (name) => ({
    get: async (keys) => {
      const list = keys === undefined || keys === null ? Object.keys(store[name]) : [].concat(keys);
      return Object.fromEntries(list.filter((k) => k in store[name]).map((k) => [k, structuredClone(store[name][k])]));
    },
    set: async (items) => {
      for (const [k, v] of Object.entries(JSON.parse(JSON.stringify(items)))) {
        writes.push({ area: name, op: "set", key: k });
        store[name][k] = v;
      }
    },
    remove: async (keys) => {
      for (const k of [].concat(keys)) {
        writes.push({ area: name, op: "remove", key: k });
        delete store[name][k];
      }
    },
  });
  const noop = async () => {};
  const chrome = {
    runtime: {
      onMessage: event("message"),
      onInstalled: event("installed"),
      onStartup: event("startup"),
      setUninstallURL: () => {},
      getManifest: () => ({ version: "0.5.0" }),
      getURL: (p) => `chrome-extension://id/${p}`,
    },
    storage: { local: area("local"), session: area("session"), onChanged: event("changed") },
    tabs: { onRemoved: event("removed"), onUpdated: event("updated"), onActivated: event("activated"), create: noop, get: noop, remove: noop },
    windows: { onFocusChanged: event("focus") },
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop, setTitle: noop, getTitle: async () => "" },
    i18n: { getMessage: (k) => k, getUILanguage: () => "en" },
  };
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const sandbox = { chrome, Date: FixedDate, setTimeout: () => 0, clearTimeout: () => {}, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "lib.js"), "utf8"), sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "background.js"), "utf8"), sandbox);
  return { store, writes, listeners };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test("background: the 0.4.0 → 0.5.0 update writes the update note and leaves settings byte-identical", async () => {
  const insideSkip = STORED_0_4.custom.strictSkipUntil - 2 * 60 * 60 * 1000;
  for (const [name, settings] of Object.entries(STORED_0_4)) {
    const local = { settings, stats: { "2026-11-20": { done: 2 } }, errandLast: { done: 1, closed: null } };
    const before = JSON.stringify(local.settings);
    const { store, writes, listeners } = runBackground({ now: insideSkip, local });
    listeners.installed({ reason: "update", previousVersion: "0.4.0" });
    await settle();
    assert.deepEqual(writes, [{ area: "local", op: "set", key: "updateNote" }], name);
    assert.deepEqual(store.local.updateNote, { version: "0.5", shown: 0 }, name);
    assert.equal(JSON.stringify(store.local.settings), before, name);
  }
});

test("background: an expired strict skip is the one thing a start-up tidies, and only that key goes", async () => {
  const after = STORED_0_4.custom.strictSkipUntil + 60 * 60 * 1000;
  const { store, writes, listeners } = runBackground({ now: after, local: { settings: STORED_0_4.custom } });
  listeners.installed({ reason: "update", previousVersion: "0.4.0" });
  await settle();
  assert.deepEqual(writes.map((w) => w.key).sort(), ["settings", "updateNote"]);
  const { strictSkipUntil, ...rest } = STORED_0_4.custom;
  assert.deepEqual(store.local.settings, rest);
});
