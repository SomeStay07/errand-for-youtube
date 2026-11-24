const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const build = () => import(path.join(root, "scripts", "build.mjs"));

test("every locale copy comes from a source locale, and nobody hand-writes the copy", async () => {
  const { LOCALE_COPIES } = await build();
  assert.deepEqual(LOCALE_COPIES, { es_419: "es" });
  for (const [target, source] of Object.entries(LOCALE_COPIES)) {
    assert.ok(fs.existsSync(path.join(root, "_locales", source, "messages.json")), `${source} exists`);
    assert.ok(!fs.existsSync(path.join(root, "_locales", target)), `_locales/${target} must not exist in the source tree`);
  }
});

test("the build ships es_419 as a byte copy of es, in the folder and in the zip", () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), "errand-build-"));
  try {
    execFileSync("node", [path.join(root, "scripts", "build.mjs"), "chrome"], { env: { ...process.env, DIST: dist }, stdio: "pipe" });
    const out = path.join(dist, "chrome", "_locales");
    assert.deepEqual(fs.readFileSync(path.join(out, "es_419", "messages.json")), fs.readFileSync(path.join(out, "es", "messages.json")));
    assert.deepEqual(fs.readdirSync(path.join(out, "es_419")), ["messages.json"]);
    const zip = fs.readdirSync(dist).find((f) => /^errand-chrome-.*\.zip$/.test(f));
    const listing = execFileSync("unzip", ["-Z1", path.join(dist, zip)]).toString().split("\n");
    assert.ok(listing.includes("_locales/es_419/messages.json"), "zip contains _locales/es_419/messages.json");
  } finally {
    fs.rmSync(dist, { recursive: true, force: true });
  }
});

test("the store kit has a Spanish (Latin America) card with the es description and es screenshots", () => {
  const kit = fs.readFileSync(path.join(root, "store", "publish-chrome.html"), "utf8");
  const card = (name) => {
    const at = kit.indexOf(`<h3>${name}</h3>`);
    assert.ok(at >= 0, `${name} card`);
    const section = kit.slice(at, kit.indexOf("</p>", at));
    return { text: /<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(section)[1], shots: /store\/images\/([\w-]+)\//.exec(section)[1] };
  };
  const es = card("Español");
  const latam = card("Español (Latinoamérica)");
  assert.equal(latam.text, es.text);
  assert.equal(latam.shots, "es");
});
