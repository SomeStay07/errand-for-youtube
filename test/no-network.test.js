const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const shippedJs = ["lib.js", "content.js", "background.js", "popup.js", "welcome.js"];

// Principle 6: no network requests. npm test used to let a diff with fetch() and a hardcoded
// English button through (extension-code-reviewer eval, 2026-12-07); these checks make it fail.
const NETWORK = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+WebSocket|new\s+EventSource|importScripts\s*\(\s*["'`]https?:|\.src\s*=\s*["'`]https?:/;
const LITERAL_UI = /\.(?:textContent|innerText|title|placeholder)\s*=\s*["'`][^"'`$]*[A-Za-zА-Яа-яЁё]{2,}/;

for (const file of shippedJs) {
  const src = fs.readFileSync(path.join(root, file), "utf8");
  test(`${file} makes no network requests`, () => {
    const hit = src.split("\n").findIndex((line) => NETWORK.test(line));
    assert.equal(hit, -1, `${file}:${hit + 1} looks like a network call`);
  });
  test(`${file} has no hardcoded user-facing text`, () => {
    const hit = src.split("\n").findIndex((line) => LITERAL_UI.test(line));
    assert.equal(hit, -1, `${file}:${hit + 1} sets UI text from a string literal; use t("key") and all five _locales`);
  });
}

test("the network check catches what the eval diff added", () => {
  assert.ok(NETWORK.test('fetch("https://errand-stats.example.com/ping")'));
  assert.ok(NETWORK.test("navigator.sendBeacon(url, data)"));
  assert.ok(NETWORK.test("importScripts(\"https://cdn.example.com/x.js\")"));
  assert.ok(!NETWORK.test("importScripts(\"lib.js\")"));
  assert.ok(LITERAL_UI.test('b.textContent = "Hide this";'));
  assert.ok(!LITERAL_UI.test("b.textContent = t(\"hideThis\");"));
});
