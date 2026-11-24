import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GUIDES = join(ROOT, "scripts", "guides.py");
const ISO = /^\d{4}-\d\d-\d\d$/;
const today = new Date().toLocaleDateString("sv-SE");
const [live, published = today] = process.argv.slice(2);

if (!ISO.test(live || "") || !ISO.test(published) || Number.isNaN(Date.parse(live)) || Number.isNaN(Date.parse(published))) {
  console.log("usage: node scripts/shoo-live.mjs <Shoo live date YYYY-MM-DD> [<site publish date YYYY-MM-DD, default today>]");
  process.exit(2);
}

let src = readFileSync(GUIDES, "utf8");
const swaps = [
  [/^SHOO_LIVE = "[^"]*"$/m, `SHOO_LIVE = "${live}"`],
  [/^SHOO_PUBLISHED = "[^"]*"$/m, `SHOO_PUBLISHED = "${published}"`],
];
for (const [re, line] of swaps) {
  if (!re.test(src)) {
    console.log(`FAIL ${re} not found in scripts/guides.py`);
    process.exit(1);
  }
  src = src.replace(re, line);
}
writeFileSync(GUIDES, src);
execFileSync("python3", ["-I", GUIDES], { stdio: "inherit" });

const left = readdirSync(join(ROOT, "docs"), { recursive: true })
  .map(String)
  .filter((f) => /\.(html|xml)$/.test(f))
  .flatMap((f) => (readFileSync(join(ROOT, "docs", f), "utf8").match(/\{\{[A-Z_]+\}\}/g) || []).map((t) => `docs/${f} ${t}`));
if (left.length) {
  console.log(`FAIL tokens still in docs/: ${left.join(", ")}`);
  process.exit(1);
}
console.log(`ok: Shoo live ${live}, pages dated ${published}, no {{TOKEN}} left in docs/`);
