const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.join(__dirname, "..");
const load = () => import(pathToFileURL(path.join(root, "scripts/store-images.mjs")).href);

const screens = [
  ["home.png", "a"],
  ["welcome-shorts.png", "b"],
  ["search.png", "c"],
  ["watch.png", "d"],
  ["end.png", "e"],
  ["popup.png", "f"],
];

test("numbering closes gaps left by missing shots", async () => {
  const { planScreens } = await load();
  const have = new Set(["home.png", "welcome-shorts.png", "search.png", "popup.png"]);
  const plan = planScreens(screens, (file) => have.has(file));
  assert.deepEqual(
    plan.render.map((s) => [s.file, s.out]),
    [
      ["home.png", "screenshot-1.png"],
      ["welcome-shorts.png", "screenshot-2.png"],
      ["search.png", "screenshot-3.png"],
      ["popup.png", "screenshot-4.png"],
    ],
  );
  assert.deepEqual(plan.missing, ["watch.png", "end.png"]);
  assert.deepEqual(plan.dropped, []);
});

test("at most 5 screenshots, the rest are reported as dropped", async () => {
  const { planScreens } = await load();
  const plan = planScreens(screens, () => true);
  assert.equal(plan.render.length, 5);
  assert.equal(plan.render.at(-1).out, "screenshot-5.png");
  assert.deepEqual(plan.dropped, ["popup.png"]);
});

test("cover crop: a wide capture in a tall box loses its sides", async () => {
  const { coverCrop, cropWarnings } = await load();
  const crop = coverCrop({ width: 1520, height: 784 }, { width: 1120, height: 651 });
  assert.equal(crop.left, crop.right);
  assert.ok(crop.left > 30);
  assert.equal(crop.top, 0);
  assert.deepEqual(cropWarnings(crop).map((w) => w.side), ["left", "right"]);
});

test("cover crop: a box-shaped capture keeps its sides, bottom is top-anchored", async () => {
  const { coverCrop, cropWarnings } = await load();
  const crop = coverCrop({ width: 1280, height: 800 }, { width: 1120, height: 598 });
  assert.equal(crop.left, 0);
  assert.equal(crop.right, 0);
  assert.equal(crop.top, 0);
  assert.equal(crop.bottom, 117);
  assert.deepEqual(cropWarnings(crop), []);
});

test("png size is read from the file header", async () => {
  const { pngSize } = await load();
  const file = path.join(root, "store/shots/en/popup.png");
  if (!fs.existsSync(file)) return;
  assert.deepEqual(pngSize(file), { width: 1520, height: 884 });
});

test("crop warning threshold: 0 and 30 px are silent, 31 px warns", async () => {
  const { coverCrop, cropWarnings, CROP_LIMIT } = await load();
  assert.equal(CROP_LIMIT, 30);
  const box = { width: 1120, height: 651 };
  const at = (width) => coverCrop({ width, height: 651 }, box);
  assert.equal(at(1120).left, 0);
  assert.deepEqual(cropWarnings(at(1120)), []);
  assert.equal(at(1180).left, 30);
  assert.deepEqual(cropWarnings(at(1180)), []);
  assert.equal(at(1182).left, 31);
  assert.deepEqual(cropWarnings(at(1182)), [
    { side: "left", px: 31 },
    { side: "right", px: 31 },
  ]);
});

const chrome = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

test("caption line check: the FAIL line names locale, image, line count and slot", async () => {
  const { captionFail, MAX_CAPTION_LINES } = await load();
  assert.equal(MAX_CAPTION_LINES, 2);
  assert.equal(captionFail({ locale: "ru", file: "watch.png", lines: 2, slot: 4 }), null);
  assert.equal(captionFail({ locale: "ru", file: "watch.png", lines: 3, slot: 4 }), "FAIL ru watch.png: caption wraps to 3 lines (slot 4)");
});

test("caption lines are measured in the rendered page: a long RU caption wraps past the slot, a short one does not", { skip: !fs.existsSync(chrome) && "no Chrome" }, async () => {
  const { captionLines, captionFail } = await load();
  const long = "Рекомендации справа больше не показываются: кнопка под видео возвращает их через десять секунд ожидания, если очень нужно.";
  const lines = captionLines(long);
  assert.ok(lines >= 3, `long RU caption measured ${lines} line(s)`);
  assert.match(captionFail({ locale: "ru", file: "watch.png", lines, slot: 4 }), /^FAIL ru watch\.png: caption wraps to \d+ lines \(slot 4\)$/);
  assert.equal(captionLines("Поиск без Shorts."), 1);
});

test("a caption that wraps past the slot never overwrites the image on disk; a fitting one is written", async () => {
  const { renderScreens } = await load();
  const shot = [];
  const io = {
    shots: "/shots",
    out: "/nowhere-out",
    exists: (p) => p.startsWith("/shots/"),
    measure: (html) => ({ box: { width: 1120, height: 651 }, lines: html.includes("LONG") ? 3 : 1 }),
    pngSize: () => ({ width: 1280, height: 800 }),
    shoot: (html, w, h, target) => shot.push(target),
  };
  const log = console.log;
  const printed = [];
  console.log = (line) => printed.push(String(line));
  const code = process.exitCode;
  try {
    renderScreens("ru", [["home.png", "short"], ["search.png", "LONG caption"]], io);
  } finally {
    console.log = log;
    process.exitCode = code;
  }
  assert.deepEqual(shot, [path.join("/nowhere-out", "ru", "screenshot-1.png")]);
  assert.ok(printed.some((l) => l.startsWith("FAIL ru search.png: caption wraps to 3 lines (slot 2)")), printed.join("\n"));
});
