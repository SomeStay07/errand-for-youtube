import { existsSync, openSync, readSync, closeSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shoot } from "./render.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.SHOTS || join(ROOT, "store/shots");
const OUT = process.env.OUT ? resolve(process.env.OUT) : join(ROOT, "store/images");
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const mark = readFileSync(join(ROOT, "assets/mark.svg"), "utf8");

const COPY = JSON.parse(readFileSync(process.env.CAPTIONS ? resolve(process.env.CAPTIONS) : join(ROOT, "store/captions.json"), "utf8"));

export const MAX_SCREENSHOTS = 5;
export const CROP_LIMIT = 30;
export const MAX_CAPTION_LINES = 2;

export function planScreens(screens, exists, max = MAX_SCREENSHOTS) {
  const render = [];
  const missing = [];
  const dropped = [];
  for (const [file, caption] of screens) {
    if (!exists(file)) missing.push(file);
    else if (render.length >= max) dropped.push(file);
    else render.push({ file, caption, out: `screenshot-${render.length + 1}.png` });
  }
  return { render, missing, dropped };
}

export function coverCrop(image, box) {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  const side = Math.max(0, Math.round((image.width - box.width / scale) / 2));
  const bottom = Math.max(0, Math.round(image.height - box.height / scale));
  return { top: 0, right: side, bottom, left: side };
}

export function cropWarnings(crop, limit = CROP_LIMIT) {
  return ["left", "right"].filter((side) => crop[side] > limit).map((side) => ({ side, px: crop[side] }));
}

export function captionFail({ locale, file, lines, slot }, max = MAX_CAPTION_LINES) {
  return lines > max ? `FAIL ${locale} ${file}: caption wraps to ${lines} lines (slot ${slot})` : null;
}

export function pngSize(file) {
  const head = Buffer.alloc(24);
  const fd = openSync(file, "r");
  readSync(fd, head, 0, 24, 0);
  closeSync(fd);
  if (head.toString("latin1", 1, 4) !== "PNG") throw new Error(`${file} is not a PNG`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; }
  body {
    background: #16302B;
    color: #F4EBD9;
    font-family: -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
`;

function screenshotPage(caption, image) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
    .frame { width: 1280px; height: 800px; padding: 56px 80px 0; display: flex; flex-direction: column; gap: 40px; }
    h1 { font-size: 46px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.15; max-width: 1040px; }
    .shot { flex: 1; min-height: 0; border-radius: 14px 14px 0 0; overflow: hidden;
      box-shadow: 0 -2px 0 rgba(244,235,217,0.08), 0 24px 60px rgba(0,0,0,0.35); }
    .shot img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
  </style></head><body><div class="frame">
    <h1>${caption}</h1>
    <div class="shot"><img src="${pathToFileURL(image).href}"></div>
  </div></body></html>`;
}

const MEASURE = `<script>
  const s = document.querySelector(".shot");
  const h = document.querySelector("h1");
  document.body.dataset.box = s.clientWidth + "x" + s.clientHeight;
  document.body.dataset.lines = Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight));
</script></body>`;

function measure(html, width, height) {
  const dom = execFileSync(
    CHROME,
    [
      "--headless=new",
      "--use-mock-keychain",
      "--password-store=basic",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${width},${height}`,
      "--dump-dom",
      `data:text/html;base64,${Buffer.from(html.replace("</body>", MEASURE)).toString("base64")}`,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000 },
  );
  const box = dom.match(/data-box="(\d+)x(\d+)"/);
  const lines = dom.match(/data-lines="(\d+)"/);
  if (!box || !lines) throw new Error("could not measure the screenshot box and caption");
  return { box: { width: Number(box[1]), height: Number(box[2]) }, lines: Number(lines[1]) };
}

export function captionLines(caption) {
  return measure(screenshotPage(caption, join(ROOT, "store/shots/en/home.png")), 1280, 800).lines;
}

const BG = pathToFileURL(join(ROOT, "store/art/bg-v1.png")).href;

function tile(width, height, text, o) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
    .tile { position: relative; width: ${width}px; height: ${height}px; background: #14342E url(${BG}) no-repeat;
      background-size: auto 100%; background-position: ${o.bgX} center; }
    .tile::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, #14342E 0%, #14342E 45%, rgba(20,52,46,0) 70%); }
    .text { position: absolute; left: ${o.pad}px; top: 0; bottom: 0; width: ${o.textW}px; display: flex; flex-direction: column; justify-content: center; }
    .brand { display: flex; align-items: center; gap: ${o.icon * 0.3}px; margin-bottom: ${o.gap}px; }
    svg { width: ${o.icon}px; height: ${o.icon}px; flex: none; border-radius: 22%; box-shadow: 0 0 0 ${o.icon / 40}px rgba(244,235,217,0.14); }
    .name { font-size: ${o.name}px; font-weight: 700; letter-spacing: -0.02em; }
    .slogan { white-space: ${o.sub ? "normal" : "nowrap"}; font-size: ${o.slogan}px; font-weight: 650; line-height: 1.15; letter-spacing: -0.015em; }
    .sub { white-space: nowrap; font-size: ${o.sub}px; opacity: 0.78; margin-top: ${o.gap * 0.8}px; line-height: 1.3; }
  </style></head><body><div class="tile"><div class="text">
    <div class="brand">${mark}<div class="name">Errand</div></div>
    <div class="slogan">${text.slogan}</div>
    ${text.sub ? `<div class="sub">${text.sub}</div>` : ""}
  </div></div></body></html>`;
}

const SMALL = { pad: 24, textW: 290, icon: 32, name: 22, slogan: 23, sub: 0, gap: 12, bgX: "-150px" };
const LARGE = { pad: 96, textW: 760, icon: 84, name: 54, slogan: 58, sub: 30, gap: 28, bgX: "right" };

let warnings = 0;
let failures = 0;
function warn(text) {
  warnings += 1;
  console.warn(`WARNING ${text}`);
}

function checkCaption(row) {
  const fail = captionFail(row);
  if (!fail) return false;
  failures += 1;
  process.exitCode = 1;
  console.log(`${fail}; the caption area holds ${MAX_CAPTION_LINES}, shorten the caption in store/captions.json${row.slot === "-" ? "" : `; ${row.target} not written`}`);
  return true;
}

export function renderScreens(locale, screens, io = {}) {
  const { shots = SHOTS, out: outDir = OUT, exists = existsSync, measure: measureHtml = measure, shoot: shootHtml = shoot, pngSize: sizeOf = pngSize } = io;
  const plan = planScreens(screens, (file) => exists(join(shots, locale, file)));
  for (const file of plan.missing) console.log(`skip ${locale}/${file} (no screenshot)`);
  for (const file of plan.dropped) warn(`${locale}/${file} dropped: the store takes ${MAX_SCREENSHOTS} screenshots`);
  for (const [file, caption] of screens) {
    if (plan.render.some((s) => s.file === file)) continue;
    const { lines } = measureHtml(screenshotPage(caption, join(shots, locale, file)), 1280, 800);
    console.log(`caption ${locale}/${file} (not rendered): ${lines} line(s)`);
    checkCaption({ locale, file, lines, slot: "-" });
  }
  for (const { file, caption, out } of plan.render) {
    const image = join(shots, locale, file);
    const html = screenshotPage(caption, image);
    const { box, lines } = measureHtml(html, 1280, 800);
    const slot = Number(out.match(/\d+/)[0]);
    const size = sizeOf(image);
    const crop = coverCrop(size, box);
    const target = join(outDir, locale, out);
    if (checkCaption({ locale, file, lines, slot, target })) continue;
    shootHtml(html, 1280, 800, target);
    console.log(`${target} <- ${locale}/${file} ${size.width}x${size.height} in ${box.width}x${box.height}, cut px: left ${crop.left} right ${crop.right} bottom ${crop.bottom}, caption ${lines} line(s)`);
    const cut = cropWarnings(crop);
    if (cut.length) {
      const sides = cut.map(({ side, px }) => `${px} px off the ${side}`).join(", ");
      warn(`${locale}/${file}: cover crop cuts ${sides} (limit ${CROP_LIMIT}); recapture at ${Math.round((size.height * box.width) / box.height)}x${size.height} or change the caption length`);
    }
  }
  const dir = join(outDir, locale);
  if (!exists(dir)) return;
  for (const name of readdirSync(dir)) {
    const n = Number(name.match(/^screenshot-(\d+)\.png$/)?.[1]);
    if (n > plan.render.length) warn(`${join(dir, name)} is left from an older set (this one has ${plan.render.length}); delete it before upload`);
  }
}

function renderTiles(copy) {
  const small = join(OUT, "en", "promo-small-440x280.png");
  const marquee = join(OUT, "en", "promo-marquee-1400x560.png");
  shoot(tile(440, 280, { slogan: copy.tile }, SMALL), 440, 280, small);
  shoot(tile(1400, 560, { slogan: copy.marquee, sub: copy.marqueeSub }, LARGE), 1400, 560, marquee);
  console.log(small);
  console.log(marquee);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMain) {
  const tiles = Boolean(process.env.TILES || process.env.TILES_ONLY);
  for (const [locale, copy] of Object.entries(COPY)) {
    if (process.env.ONLY && process.env.ONLY !== locale) continue;
    if (!process.env.TILES_ONLY) renderScreens(locale, copy.screens);
    if (locale === "en" && tiles) renderTiles(copy);
  }
  if (!tiles) console.log("promo tiles not touched (TILES=1 renders them, TILES_ONLY=1 renders only them)");
  console.log(`${warnings} warning(s), ${failures} caption failure(s)`);
}
