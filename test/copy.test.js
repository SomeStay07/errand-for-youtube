const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const locales = fs
  .readdirSync(path.join(root, "_locales"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);
const messages = (locale) => JSON.parse(fs.readFileSync(path.join(root, "_locales", locale, "messages.json"), "utf8"));

const FOOTERS = ["intentFooter", "intentFooterOpera", "intentFooterYandex", "intentFooterAny"];

test("every question-page footer ends with the popup's Choose another look label, in straight quotes", () => {
  assert.ok(locales.length >= 5, `found locales: ${locales.join(", ")}`);
  for (const locale of locales) {
    const m = messages(locale);
    const label = m.lookAgain?.message;
    assert.ok(label, `${locale}: lookAgain is missing`);
    for (const key of FOOTERS) {
      const text = m[key]?.message;
      assert.ok(text, `${locale}: ${key} is missing`);
      assert.ok(text.endsWith(`"${label}".`), `${locale}: ${key} must end with "${label}". Got: ${text}`);
    }
  }
});
