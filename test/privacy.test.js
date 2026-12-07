const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const DISCLOSED = {
  "local:settings": { en: "Your settings, your answer", ru: "Настройки, ваш ответ" },
  "local:intent": { en: 'your answer to "What are you here for?" on the home page', ru: 'ваш ответ на вопрос "Что ищете?" на главной' },
  "local:stats": { en: "daily counts of errands done and tabs closed for the last 30 days", ru: "счётчики сделанных дел и закрытых вкладок по дням за последние 30 дней" },
  "local:errandLast": { en: "the id of the last counted errand", ru: "метка последнего засчитанного дела" },
  "local:pausedUntil": { en: "the end time of a pause", ru: "время окончания паузы" },
  "local:strictOffAt": { en: "when a 10-second turn-off wait ends", ru: "когда закончится 10-секундное ожидание перед выключением" },
  "local:pauseStartsAt": { en: "when a 10-second wait before a pause ends", ru: "Для паузы хранится, когда закончится 10-секундное ожидание" },
  "local:updateNote": { en: "which version's update note you saw and how often", ru: "о какой версии была заметка об обновлении и сколько раз она показывалась" },
  "local:rateNote": { en: "how many times the rating note was shown and whether it is finished", ru: "сколько раз показывалась просьба об оценке и закрыта ли она" },
  "local:autoplayOff": { en: "whether it turned YouTube's autoplay switch off", ru: "выключал ли он переключатель автовоспроизведения YouTube" },
  "local:log": { en: "Errand keeps a short list of recent breakages in your browser", ru: "Errand хранит в браузере список последних поломок" },
  "session:health": { en: "Until the browser closes, Errand keeps in its extension storage, for each open YouTube tab", ru: "До закрытия браузера Errand держит в хранилище расширения для каждой открытой вкладки YouTube" },
  "sessionStorage:errandLanding": { en: "Errand saves that video's id in youtube.com's storage for that tab (sessionStorage)", ru: "Errand сохраняет id этого видео в хранилище вкладки на youtube.com (sessionStorage)" },
  "sessionStorage:errandShorts": { en: "it saves a record in the same tab storage", ru: "он делает запись в том же хранилище вкладки" },
};

const BUILD_FILES = [...(/const FILES = \[([^\]]*)\]/.exec(read("scripts/build.mjs"))?.[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const SHIPPED_JS = BUILD_FILES.filter((f) => f.endsWith(".js"));

const lineOf = (src, index) => src.slice(0, index).split("\n").length;

function objectKeys(src, open) {
  const keys = [];
  let depth = 0;
  let quote = null;
  let token = "";
  let expectKey = true;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      else if (depth === 1 && expectKey) token += c;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      continue;
    }
    if ("{[(".includes(c)) {
      depth++;
      continue;
    }
    if ("}])".includes(c)) {
      depth--;
      if (depth === 0) {
        if (expectKey && token.trim()) keys.push(token.trim());
        return { keys, end: i };
      }
      continue;
    }
    if (depth !== 1) continue;
    if (c === ":" && expectKey) {
      keys.push(token.trim());
      token = "";
      expectKey = false;
    } else if (c === ",") {
      if (expectKey && token.trim()) keys.push(token.trim());
      token = "";
      expectKey = true;
    } else if (expectKey) token += c;
  }
  return { keys, end: src.length };
}

function resolveObject(src, name) {
  const keys = [];
  for (const m of src.matchAll(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*\\{`, "g"))) keys.push(...objectKeys(src, m.index + m[0].length - 1).keys);
  for (const m of src.matchAll(new RegExp(`(?<![\\w.])${name}\\.(\\w+)\\s*=[^=]`, "g"))) keys.push(m[1]);
  return keys;
}

function storageWrites(file, src) {
  const out = [];
  for (const m of src.matchAll(/chrome\.storage\.(\w+)\.set\(\s*/g)) {
    const at = m.index + m[0].length;
    const where = `${file}:${lineOf(src, m.index)}`;
    let keys;
    if (src[at] === "{") keys = objectKeys(src, at).keys;
    else {
      const id = /^[A-Za-z_$][\w$]*(?=\s*\))/.exec(src.slice(at))?.[0];
      keys = id ? resolveObject(src, id) : [];
    }
    if (!keys.length || keys.some((k) => !/^[A-Za-z_$][\w$]*$/.test(k))) out.push({ id: `${m[1]}:?`, where, raw: src.slice(m.index, m.index + 80) });
    else for (const key of keys) out.push({ id: `${m[1]}:${key}`, where });
  }
  for (const m of src.matchAll(/(sessionStorage|localStorage)\.setItem\(\s*([^,]+),/g)) {
    const where = `${file}:${lineOf(src, m.index)}`;
    const arg = m[2].trim();
    const key = /^["'`]([^"'`]+)["'`]$/.exec(arg)?.[1] || new RegExp(`(?:const|let|var)\\s+${arg.replace(/\W/g, "")}\\s*=\\s*["'\`]([^"'\`]+)["'\`]`).exec(src)?.[1];
    out.push(key ? { id: `${m[1]}:${key}`, where } : { id: `${m[1]}:?`, where, raw: m[0] });
  }
  return out;
}

function uncovered(file, src) {
  const out = [];
  const add = (m, why) => out.push(`${file}:${lineOf(src, m.index)} ${why}: ${m[0]}`);
  for (const m of src.matchAll(/chrome\.storage(?:\.(\w+))?(?:\.(\w+))?/g)) {
    if (m[1] === "onChanged") continue;
    if (!["local", "session", "sync"].includes(m[1]) || !["get", "set", "remove", "clear", "getBytesInUse"].includes(m[2])) add(m, "storage used in a way this test can't read");
  }
  for (const m of src.matchAll(/\b(sessionStorage|localStorage)\b(?:\.(\w+))?/g)) if (!["getItem", "setItem", "removeItem"].includes(m[2])) add(m, "web storage used in a way this test can't read");
  for (const m of src.matchAll(/\bindexedDB\b|document\.cookie\s*=(?!=)|\bcaches\.open\b|\bstorage\.sync\b/g)) add(m, "storage this test doesn't cover");
  return out;
}

const privacy = read("PRIVACY.md");
const [privacyEn, privacyRu = ""] = privacy.split(/\n---\n/);
const hasRu = /[а-яё]/i.test(privacyRu);

function check(sources) {
  const writes = sources.flatMap(([file, src]) => storageWrites(file, src));
  const problems = [];
  for (const w of writes.filter((x) => x.id.endsWith(":?"))) problems.push(`${w.where}: can't tell which key is written (${w.raw.trim()}); write an object literal or a const`);
  const written = new Map();
  for (const w of writes.filter((x) => !x.id.endsWith(":?"))) written.set(w.id, [...(written.get(w.id) || []), w.where]);
  for (const [id, where] of written) {
    const entry = DISCLOSED[id];
    if (!entry) problems.push(`${id} written at ${where.join(", ")} is not in DISCLOSED (test/privacy.test.js): add a PRIVACY.md line (en${hasRu ? " and ru" : ""}) and point DISCLOSED at it`);
    else {
      if (!privacyEn.includes(entry.en)) problems.push(`${id}: PRIVACY.md (en) has no "${entry.en}"`);
      if (hasRu && !privacyRu.includes(entry.ru || "\u0000")) problems.push(`${id}: PRIVACY.md (ru) has no "${entry.ru}"`);
    }
  }
  for (const id of Object.keys(DISCLOSED)) if (!written.has(id)) problems.push(`${id} is in DISCLOSED but no shipped JS writes it: remove it and check that PRIVACY.md still matches the code`);
  problems.push(...sources.flatMap(([file, src]) => uncovered(file, src)));
  return { problems, written };
}

const shipped = () => SHIPPED_JS.map((f) => [f, read(f)]);

test("privacy: the shipped JS list comes from scripts/build.mjs", () => {
  for (const f of ["content.js", "background.js", "popup.js", "welcome.js", "lib.js"]) assert.ok(SHIPPED_JS.includes(f), `${f} not in FILES`);
});

test("privacy: every storage key written in shipped JS is disclosed in PRIVACY.md", () => {
  const { problems, written } = check(shipped());
  assert.ok(written.size >= 10, `only ${written.size} keys found: the scanner broke`);
  assert.deepEqual(problems, []);
});

test("privacy: a new key, an unreadable write or an unscanned storage API fails", () => {
  const base = shipped();
  const withExtra = (snippet) => check([...base, ["seed.js", snippet]]).problems.join("\n");
  assert.match(withExtra("chrome.storage.local.set({ zzNew: 1, settings });"), /local:zzNew written at seed\.js:1 is not in DISCLOSED/);
  assert.match(withExtra("const next = { a: 1 };\nnext.zzLater = 2;\nchrome.storage.local.set(next);"), /local:zzLater written at seed\.js:3/);
  assert.match(withExtra('const K = "zzKey";\nsessionStorage.setItem(K, "1");'), /sessionStorage:zzKey written at seed\.js:2/);
  assert.match(withExtra('localStorage.setItem("zzLocal", "1");'), /localStorage:zzLocal/);
  assert.match(withExtra("chrome.storage.local.set(makePatch());"), /can't tell which key is written/);
  assert.match(withExtra("chrome.storage.session.set({ ...spread });"), /can't tell which key is written/);
  assert.match(withExtra("const s = chrome.storage.local; s.set({ zz: 1 });"), /storage used in a way this test can't read/);
  assert.match(withExtra("indexedDB.open('x');"), /storage this test doesn't cover/);
  assert.match(withExtra("chrome.storage.session.set({ settings: 1 });"), /session:settings written at seed\.js:1 is not in DISCLOSED/, "same key, other area is a new disclosure");
});
