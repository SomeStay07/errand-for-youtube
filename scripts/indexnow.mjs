// Tell Bing (and the other IndexNow engines: Yandex, Seznam, Naver, Yep) which site pages changed,
// so Copilot and Bing-backed answers pick them up within hours instead of on the next crawl.
// Google does not take IndexNow; use Search Console for it.
//
//   node scripts/indexnow.mjs                 dry run: pages under docs/ changed since origin/main@{1}
//   node scripts/indexnow.mjs --since <ref>   dry run: pages changed since a git ref
//   node scripts/indexnow.mjs --all           dry run: every URL in docs/sitemap.xml
//   add --send to submit (run it after the push, once GitHub Pages has deployed)
//
// Only URLs listed in docs/sitemap.xml are sent. The key file docs/<key>.txt sits under
// /errand-for-youtube/, so it covers exactly the URLs under that path.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const BASE = "https://somestay07.github.io/errand-for-youtube/";
const args = process.argv.slice(2);
const send = args.includes("--send");
const all = args.includes("--all");
const sinceAt = args.indexOf("--since");
const since = sinceAt >= 0 ? args[sinceAt + 1] : "origin/main@{1}";

const keyFile = readdirSync("docs").find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("no IndexNow key file (docs/<32 hex>.txt)");
const key = keyFile.slice(0, -4);
if (readFileSync(`docs/${keyFile}`, "utf8").trim() !== key) throw new Error(`docs/${keyFile} must contain its own name`);

const listed = new Set([...readFileSync("docs/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));

const toUrl = (path) => {
  const rel = path.replace(/^docs\//, "");
  if (!rel.endsWith(".html")) return null;
  return BASE + rel.replace(/(^|\/)index\.html$/, "$1");
};

let urls;
if (all) urls = [...listed];
else {
  const changed = execFileSync("git", ["diff", "--name-only", since, "HEAD", "--", "docs"], { encoding: "utf8" }).split("\n").filter(Boolean);
  urls = [...new Set(changed.map(toUrl).filter((u) => u && listed.has(u)))];
}

if (!urls.length) {
  console.log(`indexnow: no sitemap pages changed${all ? "" : ` since ${since}`}`);
  process.exit(0);
}
console.log(`indexnow: ${urls.length} URL(s)${send ? "" : " (dry run, add --send to submit)"}`);
for (const u of urls) console.log(`  ${u}`);
if (!send) process.exit(0);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(BASE).host, key, keyLocation: `${BASE}${keyFile}`, urlList: urls }),
});
// 200 = accepted, 202 = accepted, key check pending; 403 = key not found at keyLocation; 422 = URLs don't match host/key.
console.log(`indexnow: HTTP ${res.status} ${res.statusText}`);
if (res.status >= 300) process.exit(1);
