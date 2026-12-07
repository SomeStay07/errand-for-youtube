const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const locales = fs
  .readdirSync(path.join(root, "_locales"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);
const CHANGES = { en: "docs/changes", ru: "docs/ru/changes", es: "docs/es/changes", pt_BR: "docs/pt-br/changes", de: "docs/de/changes" };

function sandbox(extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "errand-gates-"));
  const paths = ["_locales", "store/listing", "store/captions.json", "store/publish-chrome.html", "docs", "README.md", "PRIVACY.md", "lib.js", "manifest.json", "package.json", "scripts", ...extra];
  for (const rel of paths) {
    const from = path.join(root, rel);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(dir, rel), { recursive: true, filter: (src) => !src.endsWith(".DS_Store") });
  }
  fs.mkdirSync(path.join(dir, "store/images/en"), { recursive: true });
  return dir;
}
const run = (dir, script, ...args) => {
  const res = spawnSync(process.execPath, [path.join(dir, "scripts", script), ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, CHECK_RELEASE_OFFLINE: "1" } });
  return { code: res.status, out: res.stdout + res.stderr };
};
const json = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"));
const writeJson = (dir, rel, value) => fs.writeFileSync(path.join(dir, rel), JSON.stringify(value, null, 2));
const seedMessage = (dir, lang, key, message) => {
  const file = `_locales/${lang}/messages.json`;
  const msgs = json(dir, file);
  msgs[key] = { message };
  writeJson(dir, file, msgs);
};
const addToNewest = (dir, lang, li) => {
  const file = path.join(dir, CHANGES[lang], "index.html");
  const html = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, html.replace(/(<section id="v[\d.]+">[\s\S]*?<ul>)/, `$1\n        <li>${li}</li>`));
};
const lineFor = (out, source) => out.split("\n").find((line) => line.slice(5).startsWith(`${source} `)) || "";

test("check:copy: every locale folder has a slop list, ru goes through the text gate", async () => {
  const { WORD_LISTS } = await import("../scripts/check-copy.mjs");
  for (const loc of locales) {
    if (loc === "ru") continue;
    assert.ok(WORD_LISTS[loc]?.length, `scripts/check-copy.mjs has no word list for ${loc}`);
  }
  assert.ok(fs.existsSync(path.join(root, ".claude/text-gate/check-text.mjs")) || !locales.includes("ru"), "ru needs .claude/text-gate");
});

test("check:copy: a language without a slop list is reported as format only", () => {
  const dir = sandbox();
  fs.cpSync(path.join(dir, "_locales/en"), path.join(dir, "_locales/fr"), { recursive: true });
  const { out } = run(dir, "check-copy.mjs");
  assert.match(lineFor(out, "_locales/fr"), /format only/);
  assert.match(lineFor(out, "_locales/ru"), /format only/, "without the text gate, ru is format only");
  assert.doesNotMatch(lineFor(out, "_locales/en"), /format only/);
  fs.rmSync(dir, { recursive: true });
});

test("check:copy: flags a seeded bad line per language", () => {
  const dir = sandbox(fs.existsSync(path.join(root, ".claude/text-gate")) ? [".claude/text-gate"] : []);
  const seeds = {
    en: ["A powerful way to unlock your evening.", /cliche "(powerful|unlock)"/],
    es: ["Mira el vídeo y cierra la pestaña.", /Spain-only "vídeo"/],
    pt_BR: ["O Errand não para o próximo vídeo.", /double reading "não para o"/],
    de: ["Mühelos und nahtlos zum Ziel.", /cliche "Mühelos"/],
  };
  for (const [lang, [text]] of Object.entries(seeds)) seedMessage(dir, lang, "zzSeed", text);
  const gate = fs.existsSync(path.join(dir, ".claude/text-gate/check-text.mjs"));
  if (gate) seedMessage(dir, "ru", "zzSeed", "Данный функционал является уникальным.");
  const { code, out } = run(dir, "check-copy.mjs");
  assert.equal(code, 1, out);
  for (const [lang, [, label]] of Object.entries(seeds)) {
    assert.match(lineFor(out, `_locales/${lang}`), /^FAIL/, `${lang}\n${out}`);
    assert.match(out, label, lang);
  }
  if (gate) assert.match(out.split("\n").filter((line) => line.startsWith("FAIL _locales/ru")).pop() || "", /^FAIL/, "ru text gate");
  fs.rmSync(dir, { recursive: true });
});

test("check:copy: warns on a scope word the translation adds and on a long sentence, without failing", () => {
  const dir = sandbox();
  seedMessage(dir, "en", "zzScope", "Errand hides Shorts on the home page.");
  for (const lang of locales) if (lang !== "en") seedMessage(dir, lang, "zzScope", lang === "de" ? "Errand blendet nur Shorts auf der Startseite aus." : "Errand hides Shorts on the home page.");
  const long = Array.from({ length: 34 }, (_, i) => `word${i}`).join(" ");
  seedMessage(dir, "es", "zzLong", `${long}.`);
  const { code, out } = run(dir, "check-copy.mjs");
  assert.match(out, /warn _locales zzScope: de adds "nur" \(only\)/, out);
  assert.match(out, /warn \d+: long sentence \(34 words\)/, out);
  assert.equal(code, 0, out);
  fs.rmSync(dir, { recursive: true });
});

test("check:copy: a changes page quoting a UI label fails once the label changes, passes when the page follows", () => {
  const dir = sandbox();
  for (const lang of Object.keys(CHANGES)) addToNewest(dir, lang, `The menu link "${json(dir, `_locales/${lang}/messages.json`).lookAgain.message}" is back.`);
  let res = run(dir, "check-copy.mjs");
  for (const lang of Object.keys(CHANGES)) assert.doesNotMatch(lineFor(res.out, `${CHANGES[lang]} quotes`), /^FAIL/, res.out);
  for (const lang of Object.keys(CHANGES)) {
    const msgs = json(dir, `_locales/${lang}/messages.json`);
    msgs.lookAgain.message = `${msgs.lookAgain.message} now`;
    writeJson(dir, `_locales/${lang}/messages.json`, msgs);
  }
  res = run(dir, "check-copy.mjs");
  assert.equal(res.code, 1);
  for (const lang of Object.keys(CHANGES)) assert.match(lineFor(res.out, `${CHANGES[lang]} quotes`), /^FAIL/, `${lang}\n${res.out}`);
  assert.match(res.out, /not in _locales\/en: "Choose another look"/);
  for (const lang of Object.keys(CHANGES)) {
    const value = json(dir, `_locales/${lang}/messages.json`).lookAgain.message;
    const file = path.join(dir, CHANGES[lang], "index.html");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll(`"${value.replace(/ now$/, "")}"`, `"${value}"`));
  }
  res = run(dir, "check-copy.mjs");
  for (const lang of Object.keys(CHANGES)) assert.match(lineFor(res.out, `${CHANGES[lang]} quotes`), /^ok/, `${lang}\n${res.out}`);
  fs.rmSync(dir, { recursive: true });
});

test("check:copy: a label with a placeholder matches its text part, an unpaired quote fails", () => {
  const dir = sandbox();
  const pill = json(dir, "_locales/en/messages.json").pillLabel.message.split(":")[0];
  addToNewest(dir, "en", `The "${pill}" label stays.`);
  let res = run(dir, "check-copy.mjs");
  assert.match(lineFor(res.out, "docs/changes quotes"), /^ok/, res.out);
  addToNewest(dir, "en", `A stray "quote here.`);
  res = run(dir, "check-copy.mjs");
  assert.match(res.out, /unpaired straight quote/, res.out);
  fs.rmSync(dir, { recursive: true });
});

const python = spawnSync("python3", ["--version"]).status === 0;
test("check:release: fails when store/publish-chrome.html is out of date with the listing, passes after the kit is rebuilt", { skip: !python && "python3 not found" }, () => {
  const dir = sandbox();
  const kitLine = (out) => out.split("\n").find((line) => line.includes("store/publish-chrome.html")) || "";
  fs.appendFileSync(path.join(dir, "store/listing/de.md"), "\nEine absichtlich geänderte Zeile.\n");
  let res = run(dir, "check-release.mjs", "--offline");
  assert.match(kitLine(res.out), /^FAIL .*Deutsch/, res.out);
  assert.equal(res.code, 1);
  assert.equal(spawnSync("python3", ["-I", path.join(dir, "scripts/publish-kit.py")], { cwd: dir }).status, 0);
  res = run(dir, "check-release.mjs", "--offline");
  assert.match(kitLine(res.out), /^PASS/, res.out);
  assert.doesNotMatch(res.out, /update2|store serves/, "--offline makes no network request");
  fs.rmSync(dir, { recursive: true });
});

const EN_BLOCKING = {
  "seamless\\p{L}*": "A seamless start.", "unlock\\p{L}*": "It unlocks your evening.", "elevat\\p{L}*": "It elevates your evening.", "supercharg\\p{L}*": "Supercharges your study.",
  "take control": "Take control of YouTube.", "take back control": "Take back control of YouTube.", "reclaim\\p{L}*": "It reclaims your time.", "say goodbye": "Say goodbye.",
  "in today['’]s": "In today’s world.", "effortless\\p{L}*": "Focus effortlessly.", powerful: "A powerful extension.", "designed to": "Designed to help you focus.",
  "game.?changer": "A game changer.", journey: "Your focus journey.", "transform\\p{L}*": "It transforms YouTube.", "empower\\p{L}*": "It empowers you.", "boost\\p{L}*": "It boosts your focus.",
  ultimate: "The ultimate blocker.", amazing: "An amazing tool.", "focus on what matters": "Focus on what matters.", "peace of mind": "Peace of mind.",
  truly: "Truly calm.", literally: "It literally hides Shorts.",
};
const EN_PATTERNS = ["Not a blocker, but a helper.", "Not Shorts, but focus.", "Hide Shorts today!", "It works!"];
const EN_OLD_REGEX = ["Whether you’re a student or a developer, it helps.", "It’s not just a blocker.", "Seamlessly hidden.", "Transforms your feed.", "Delve into it.", "Revolutionize YouTube.", "Harness your time.", "Look no further.", "Whether you're a student or a developer, it helps.", "More than just a blocker.", "It's not just a blocker."];
const EN_ADVISORY = {
  simply: "Simply open YouTube.", "helps you": "It helps you leave.", perfect: "A perfect evening.", enjoy: "Enjoy YouTube.", clutter: "Less clutter.",
  "no more": "No more Shorts.", really: "It really hides them.", actually: "It actually works.", "whether you": "It shows whether you can read the code.",
};
const EN_CLEAN = ["Errand does not block ads, but it works with uBlock Origin.", "It's not on by default, but you can turn it on.", "A distraction-free YouTube extension.", "It just works.", "Close tab is right there.", "Every switch in one place.", 'The "!" now waits for a second failed check.', "Shorts are hidden on home, search, subscriptions and channels."];

test("check:copy EN list: blocking is copy-en's 23, warnings its 9, its own words never seeded", async () => {
  const { EN_SLOP, EN_SLOP_WARN, EN_OWN_WORDS } = await import("../scripts/check-copy.mjs");
  assert.deepEqual([...EN_SLOP].sort(), Object.keys(EN_BLOCKING).sort());
  assert.deepEqual([...EN_SLOP_WARN].sort(), Object.keys(EN_ADVISORY).sort());
  for (const own of EN_OWN_WORDS) for (const entry of [...EN_SLOP, ...EN_SLOP_WARN]) assert.ok(!new RegExp(entry, "i").test(own), `${entry} matches our own word ${own}`);
});

test("check:copy EN list: every blocking phrase and pattern fails a sample sentence", async () => {
  const { lineHits } = await import("../scripts/check-copy.mjs");
  for (const [entry, line] of Object.entries(EN_BLOCKING)) assert.ok(lineHits("en", line).some((h) => h.startsWith("cliche")), `${entry} not caught: ${line}`);
  assert.equal(lineHits("en", "A seamless start.").length, 1, "one cliche is reported once");
  for (const line of [...EN_PATTERNS, ...EN_OLD_REGEX]) assert.ok(lineHits("en", line).length, `not caught: ${line}`);
});

test("check:copy EN list: our own words pass, advisory words only warn", async () => {
  const { lineHits, lineWarnings } = await import("../scripts/check-copy.mjs");
  for (const line of EN_CLEAN) assert.deepEqual(lineHits("en", line), [], line);
  for (const [entry, line] of Object.entries(EN_ADVISORY)) {
    assert.deepEqual(lineHits("en", line), [], line);
    assert.ok(lineWarnings("en", line).length, `${entry} gives no warning: ${line}`);
  }
});

test("check:copy SCOPE de: alle, allen, aller, alles, allem count as 'all'; allein and allerdings don't", async () => {
  const { SCOPE } = await import("../scripts/check-copy.mjs");
  for (const w of ["alle", "allen", "aller", "alles", "allem", "Alle"]) assert.ok(SCOPE.de.all.test(`Errand blendet ${w} Shorts aus.`), w);
  for (const w of ["allein", "allerdings", "Allerdings", "Allein"]) assert.ok(!SCOPE.de.all.test(`${w} bleibt die Suche.`), w);
});

const hasGate = fs.existsSync(path.join(root, ".claude/text-gate/check-text.mjs"));
test("check:copy --file --lang: runs that language's lists on one draft, not the whole repo", () => {
  const dir = sandbox(hasGate ? [".claude/text-gate"] : []);
  const draft = path.join(dir, "draft.md");
  const write = (text, name = draft) => fs.writeFileSync(name, text);
  write("# Notes for the RU agent\n\nA powerful way to unlock your evening.\nДанный функционал является уникальным.\n");
  let res = run(dir, "check-copy.mjs", "--file", draft, "--lang", "en");
  assert.equal(res.code, 1, res.out);
  assert.match(res.out, /^FAIL .*draft\.md \(format, cliche/m, res.out);
  assert.match(res.out, /cliche "(powerful|unlock)"/, res.out);
  assert.doesNotMatch(res.out, /_locales\/|store\/listing|docs\/changes|канцеляр|✕/, "only the draft, only the en lists");
  write("Errand hides Shorts.\nSimply open YouTube.\n");
  res = run(dir, "check-copy.mjs", "--file", draft, "--lang", "en");
  assert.equal(res.code, 0, res.out);
  assert.match(res.out, /^ok   .*draft\.md/m, res.out);
  assert.match(res.out, /often slop, reread: "Simply"/, res.out);
  write("Mühelos und nahtlos zum Ziel.\n");
  res = run(dir, "check-copy.mjs", "--file", draft, "--lang", "de");
  assert.equal(res.code, 1, res.out);
  assert.match(res.out, /cliche "Mühelos"/, res.out);
  const html = path.join(dir, "draft.html");
  write('<p class="x">Mira el vídeo y cierra la pestaña.</p>\n', html);
  res = run(dir, "check-copy.mjs", "--file", html, "--lang", "es");
  assert.equal(res.code, 1, res.out);
  assert.match(res.out, /Spain-only "vídeo"/, res.out);
  assert.doesNotMatch(res.out, /class=/, "html is stripped to text");
  if (hasGate) {
    write("Данный функционал является уникальным.\n");
    res = run(dir, "check-copy.mjs", "--file", draft, "--lang", "ru");
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /^FAIL .*draft\.md \(text gate\)/m, res.out);
  }
  res = run(dir, "check-copy.mjs", "--file", draft, "--lang", "fr");
  assert.equal(res.code, 2, res.out);
  assert.match(res.out, /--lang must be one of en, es, pt_BR, de, ru/, res.out);
  res = run(dir, "check-copy.mjs", "--file", path.join(dir, "nope.md"), "--lang", "en");
  assert.equal(res.code, 2, res.out);
  assert.match(res.out, /not found/, res.out);
  fs.rmSync(dir, { recursive: true });
});

test("check:copy --count: prints the count per locale listing and the regex it used", () => {
  const dir = sandbox();
  fs.appendFileSync(path.join(dir, "store/listing/de.md"), "\nZählwort, zählwort und ZÄHLWORT. Zählwörter und Vorzählwort nicht.\n");
  let res = run(dir, "check-copy.mjs", "--count", "Zählwort");
  assert.equal(res.code, 0, res.out);
  assert.match(res.out, /regex \/\(\?<!\[\\p\{L\}\\p\{N\}\]\)\(Zählwort\)\(\?!\[\\p\{L\}\\p\{N\}\]\)\/giu/, res.out);
  const row = (lang) => res.out.split("\n").find((line) => line.startsWith(`${lang} `)) || "";
  assert.match(row("de"), /description 3 .*cws total 3/, res.out);
  for (const lang of ["en", "es", "pt_BR", "ru"]) assert.match(row(lang), /cws total 0/, `${lang}\n${res.out}`);
  res = run(dir, "check-copy.mjs", "--count", "Shorts");
  const listing = fs.readFileSync(path.join(dir, "store/listing/en.md"), "utf8");
  const body = listing.split(/\n## [^\n]*\n/)[1];
  const tokens = body.split(/[^\p{L}\p{N}]+/u).filter((t) => t.toLowerCase() === "shorts").length;
  assert.ok(tokens > 0);
  assert.match(row("en"), new RegExp(`description ${tokens} `), `token count ${tokens}\n${res.out}`);
  res = run(dir, "check-copy.mjs", "--count");
  assert.equal(res.code, 2, res.out);
  fs.rmSync(dir, { recursive: true });
});

const git = (dir, ...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd: dir, encoding: "utf8" });
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const roadmapWith = (dir, lines) => {
  fs.mkdirSync(path.join(dir, "notes/release"), { recursive: true });
  const version = json(dir, "manifest.json").version;
  fs.writeFileSync(path.join(dir, "notes/roadmap.md"), `# Roadmap\n\n## Status\n\n${lines.join("\n")}\n- **v${version}** — собрана.\n\n## Next\n`);
};

test("check:release: prints the branch and ahead/behind origin/main", () => {
  const dir = sandbox();
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), "errand-remote-"));
  git(remote, "init", "--bare", "-q");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "one");
  git(dir, "remote", "add", "origin", remote);
  git(dir, "push", "-q", "origin", "HEAD:main");
  git(dir, "fetch", "-q", "origin");
  fs.writeFileSync(path.join(dir, "extra.txt"), "x");
  git(dir, "add", "extra.txt");
  git(dir, "commit", "-qm", "two");
  const res = run(dir, "check-release.mjs", "--offline");
  assert.match(res.out, /^(INFO|WARN) branch main, 1 ahead, 0 behind origin\/main/m, res.out);
  git(dir, "checkout", "-qb", "side");
  assert.match(run(dir, "check-release.mjs", "--offline").out, /^WARN branch side, 1 ahead, 0 behind origin\/main/m);
  fs.rmSync(dir, { recursive: true });
  fs.rmSync(remote, { recursive: true });
});

test("check:release: warns on a published version without a v tag, quiet once it is tagged", () => {
  const dir = sandbox();
  roadmapWith(dir, [`- **v9.8.0** — опубликована ${daysAgo(1)} (кабинет).`, `- **v9.7.0** — published ${daysAgo(30)}.`, "- **Shoo for YouTube 0.1.0 — опубликована 2026-11-25**"]);
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "one");
  git(dir, "tag", "v9.7.0");
  let res = run(dir, "check-release.mjs", "--offline");
  assert.match(res.out, /^WARN v9\.8\.0 is published .* no git tag v9\.8\.0/m, res.out);
  assert.doesNotMatch(res.out, /no git tag v9\.7\.0|no git tag v0\.1\.0/, res.out);
  git(dir, "tag", "v9.8.0");
  res = run(dir, "check-release.mjs", "--offline");
  assert.doesNotMatch(res.out, /no git tag/, res.out);
  assert.match(res.out, /^PASS published versions are tagged \(v9\.8\.0, v9\.7\.0\)/m, res.out);
  fs.rmSync(dir, { recursive: true });
});

test("check:release: warns when the newest published version is past day 7 without notes/release/<ver>/day7.md", () => {
  const dir = sandbox();
  roadmapWith(dir, [`- **v9.8.0** — опубликована ${daysAgo(9)}.`, `- **v9.7.0** — опубликована ${daysAgo(40)}.`]);
  let res = run(dir, "check-release.mjs", "--offline");
  assert.match(res.out, /^WARN v9\.8\.0 published 9 days ago, notes\/release\/9\.8\.0\/day7\.md missing/m, res.out);
  assert.doesNotMatch(res.out, /9\.7\.0\/day7/, "only the newest published version");
  fs.mkdirSync(path.join(dir, "notes/release/9.8.0"), { recursive: true });
  fs.writeFileSync(path.join(dir, "notes/release/9.8.0/day7.md"), "count 0\n");
  res = run(dir, "check-release.mjs", "--offline");
  assert.doesNotMatch(res.out, /day7\.md missing/, res.out);
  assert.match(res.out, /^PASS v9\.8\.0 day-7 record: notes\/release\/9\.8\.0\/day7\.md/m, res.out);
  roadmapWith(dir, [`- **v9.9.0** — опубликована ${daysAgo(2)}.`]);
  res = run(dir, "check-release.mjs", "--offline");
  assert.doesNotMatch(res.out, /day7\.md missing/, res.out);
  fs.rmSync(dir, { recursive: true });
});

const runAsync = (dir, script, env, ...args) =>
  new Promise((resolve) => {
    const child = require("node:child_process").spawn(process.execPath, [path.join(dir, "scripts", script), ...args], { cwd: dir, env: { ...process.env, CHECK_RELEASE_OFFLINE: "1", ...env } });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => resolve({ code, out }));
  });

test("check:release: FAILs when PRIVACY.md on GitHub main differs from the local file", async () => {
  const dir = sandbox();
  let served = fs.readFileSync(path.join(dir, "PRIVACY.md"), "utf8");
  const server = require("node:http").createServer((req, res) => res.end(served));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const env = { CHECK_RELEASE_PRIVACY_URL: `http://127.0.0.1:${server.address().port}/PRIVACY.md` };
  const privacyLine = (out) => out.split("\n").find((line) => line.includes("PRIVACY.md on")) || "";
  let res;
  try {
    res = await runAsync(dir, "check-release.mjs", env, "--offline");
    assert.match(privacyLine(res.out), /^PASS PRIVACY\.md on .* matches the local file/, res.out);
    served = served.replace("Last updated", "Last changed");
    res = await runAsync(dir, "check-release.mjs", env, "--offline");
    assert.match(privacyLine(res.out), /^FAIL PRIVACY\.md on .* differs from the local file/, res.out);
    assert.equal(res.code, 1);
  } finally {
    server.close();
  }
  res = run(dir, "check-release.mjs", "--offline");
  assert.match(res.out, /^INFO PRIVACY\.md on GitHub main NOT checked/m, res.out);
  fs.rmSync(dir, { recursive: true });
});

test("check:release online: a failed git fetch warns and marks ahead/behind as of the last fetch", () => {
  const dir = sandbox();
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), "errand-remote-"));
  try {
    const lib = path.join(dir, "lib.js");
    fs.writeFileSync(lib, fs.readFileSync(lib, "utf8").replace(/SITE_URL = "[^"]+"/, 'SITE_URL = "http://127.0.0.1:9"').replace(/STORE_URL = "[^"]+"/, 'STORE_URL = "http://127.0.0.1:9/detail/none"'));
    git(remote, "init", "--bare", "-q");
    git(dir, "init", "-q");
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "one");
    git(dir, "remote", "add", "origin", remote);
    git(dir, "push", "-q", "origin", "HEAD:main");
    git(dir, "fetch", "-q", "origin");
    const online = () => {
      const res = spawnSync(process.execPath, [path.join(dir, "scripts/check-release.mjs")], {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, CHECK_RELEASE_OFFLINE: "0", CHECK_RELEASE_PRIVACY_URL: "http://127.0.0.1:9/PRIVACY.md", GIT_TERMINAL_PROMPT: "0" },
      });
      return res.stdout + res.stderr;
    };
    let out = online();
    assert.match(out, /^INFO branch main, 0 ahead, 0 behind origin\/main$/m, out);
    assert.doesNotMatch(out, /git fetch origin main failed/, out);
    git(dir, "remote", "set-url", "origin", path.join(remote, "missing"));
    out = online();
    assert.match(out, /^WARN git fetch origin main failed: ahead\/behind as of the last fetch/m, out);
    assert.match(out, /^INFO branch main, 0 ahead, 0 behind origin\/main \(as of the last fetch\)$/m, out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(remote, { recursive: true, force: true });
  }
});
