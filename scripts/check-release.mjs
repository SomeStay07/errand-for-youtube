import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const L = createRequire(import.meta.url)("../lib.js");
const OFFLINE = process.argv.includes("--offline") || process.env.CHECK_RELEASE_OFFLINE === "1";
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const walk = (dir) => readdirSync(join(ROOT, dir), { recursive: true }).map((f) => join(dir, String(f)));
const git = (...args) => {
  try {
    return execFileSync("git", args, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"], timeout: 20000 }).toString().trim();
  } catch {
    return "";
  }
};
const PRIVACY_URL_SET = process.env.CHECK_RELEASE_PRIVACY_URL;
const PRIVACY_URL = PRIVACY_URL_SET || "https://raw.githubusercontent.com/SomeStay07/errand-for-youtube/main/PRIVACY.md";
const DAY = 864e5;

let failed = 0;
const fail = (msg) => {
  failed++;
  console.log(`FAIL ${msg}`);
};
const pass = (msg) => console.log(`PASS ${msg}`);
const warn = (msg) => console.log(`WARN ${msg}`);
const info = (msg) => console.log(`INFO ${msg}`);

const branch = git("rev-parse", "--abbrev-ref", "HEAD");
if (!branch) info("branch: not a git repository, ahead/behind and tags not checked");
else {
  let fetched = false;
  if (!OFFLINE) {
    try {
      execFileSync("git", ["fetch", "--quiet", "origin", "main"], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"], timeout: 20000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
      fetched = true;
    } catch (e) {
      warn(`git fetch origin main failed: ahead/behind as of the last fetch (${String(e.stderr || e.message).trim().split("\n").pop()})`);
    }
  }
  const counts = git("rev-list", "--left-right", "--count", "origin/main...HEAD");
  if (!counts) warn(`branch ${branch}, no origin/main to compare with`);
  else {
    const [behind, ahead] = counts.split(/\s+/).map(Number);
    const line = `branch ${branch}, ${ahead} ahead, ${behind} behind origin/main${fetched ? "" : " (as of the last fetch)"}`;
    const why = [branch !== "main" && "release from main", behind && "pull first", ahead && "the site and PRIVACY.md on GitHub don't have these commits until pushed"].filter(Boolean);
    if (why.length) warn(`${line}: ${why.join("; ")}`);
    else info(line);
  }
}

const version = JSON.parse(read("manifest.json")).version;
const versions = { "manifest.json": version, "package.json": JSON.parse(read("package.json")).version };
for (const file of walk("docs").filter((f) => f.endsWith(".html"))) {
  // Shoo has its own manifest and release cycle.
  if (file === "docs/shoo/index.html" || file === "docs/ru/shoo/index.html") continue;
  for (const m of read(file).matchAll(/"softwareVersion":\s*"([^"]+)"/g)) versions[file] = m[1];
}
const off = Object.entries(versions).filter(([, v]) => v !== version);
if (off.length) fail(`version ${version} in manifest.json, but ${off.map(([f, v]) => `${f}=${v}`).join(", ")}`);
else pass(`version ${version} in ${Object.keys(versions).join(", ")}`);

const STORE_URL = /STORE_URL\s*=\s*"([^"]+)"/.exec(read("lib.js"))?.[1];
const SHOO_STORE_URL = "https://chromewebstore.google.com/detail/pcihlbcfalicbiclgcfndjhigpeffbcl";
if (!STORE_URL) fail("STORE_URL not found in lib.js");
else {
  const bad = [];
  let checked = 0;
  let shoo = 0;
  for (const file of walk("docs").filter((f) => f.endsWith(".html"))) {
    for (const m of read(file).matchAll(/<a class="(button primary(?: [^"]*)?)" href="([^"]+)"[^>]*>([^<]*)</g)) {
      if (m[2].includes("docs.google.com/forms")) continue;
      const isShoo = m[1].split(" ").includes("shoo");
      const want = isShoo ? SHOO_STORE_URL : STORE_URL;
      isShoo ? shoo++ : checked++;
      const [base, query] = m[2].split("?");
      const validTag = /^utm_source=errand_site&amp;utm_medium=referral&amp;utm_campaign=[a-z0-9-]+$/.test(query);
      if (base !== want || !validTag || m[2] !== base + "?" + query) bad.push(`${file}: ${isShoo ? "Shoo " : ""}"${m[3]}" → ${m[2]}`);
    }
  }
  for (const m of read("README.md").matchAll(/\[([^\]]*)\]\(([^)]+)\)/g)) {
    if (!/chrome web store|install|установить/i.test(m[1])) continue;
    checked++;
    if (m[2] !== STORE_URL) bad.push(`README.md: "${m[1]}" → ${m[2]}`);
  }
  if (bad.length) bad.forEach((b) => fail(`install link not STORE_URL: ${b}`));
  else if (!checked) fail("no install buttons found in docs/ or README.md");
  else pass(`${checked} install links point to ${STORE_URL}${shoo ? `, ${shoo} Shoo buttons (class "shoo") to ${SHOO_STORE_URL}` : ""}`);
}

const tokens = ["README.md", ...walk("docs").filter((f) => /\.(html|xml|txt)$/.test(f))].flatMap((file) => [...new Set(read(file).match(/\{\{[A-Z_]+\}\}/g) || [])].map((t) => `${file} ${t}`));
if (tokens.length) fail(`publish-day tokens left in the site: ${tokens.join(", ")}: run node scripts/shoo-live.mjs <Shoo live date> on publish day`);
else pass("no {{TOKEN}} placeholders in docs/ or README.md");

const strayTiles = walk("store/images").filter((f) => /(^|\/)promo-[^/]*$/.test(f) && !f.startsWith(join("store", "images", "en") + "/"));
if (strayTiles.length) fail(`promo tiles outside store/images/en/: ${strayTiles.join(", ")}`);
else pass("promo tiles only in store/images/en/");

const roadmap = join(ROOT, "notes/roadmap.md");
const roadmapStatus = (() => {
  if (!existsSync(roadmap)) return null;
  const text = readFileSync(roadmap, "utf8");
  const start = text.indexOf("## Status");
  if (start < 0) return "";
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end < 0 ? undefined : end);
})();
const semver = (v) => v.split(".").map(Number);
const newer = (a, b) => semver(a).reduce((d, n, i) => d || n - semver(b)[i], 0) > 0;
const published = [...(roadmapStatus || "").matchAll(/^- \*\*v(\d+\.\d+\.\d+)\*\*\s*[—–-]\s*(?:опубликована|published)[^\n]*?(\d{4}-\d{2}-\d{2})/gm)].map((m) => ({ ver: m[1], date: m[2] }));
const latest = published.reduce((best, p) => (!best || newer(p.ver, best.ver) ? p : best), null);
const tags = new Set(git("tag", "--list", "v*").split("\n").filter(Boolean));
if (roadmapStatus === null) info("notes/roadmap.md not present (private notes): published versions, tags and the day-7 record not checked");
else if (!published.length) warn("roadmap Status has no version marked «опубликована» / published: tags and the day-7 record not checked");
else {
  if (branch) {
    const untagged = published.filter((p) => !tags.has(`v${p.ver}`));
    for (const p of untagged) warn(`v${p.ver} is published (roadmap Status, ${p.date}) but has no git tag v${p.ver}: tag the commit the store package was built from and push the tag with Timur's OK; until then "UI changed since" compares with an older tag`);
    if (!untagged.length) pass(`published versions are tagged (${published.map((p) => `v${p.ver}`).join(", ")})`);
    if (!OFFLINE && !untagged.length) {
      const remote = git("ls-remote", "--tags", "origin");
      const unpushed = published.filter((p) => remote && !remote.includes(`refs/tags/v${p.ver}`)).map((p) => `v${p.ver}`);
      if (!remote) info("tags on origin: git ls-remote failed, not checked");
      else if (unpushed.length) warn(`tags not on origin: ${unpushed.join(", ")} (push with Timur's OK)`);
      else pass("published version tags are on origin");
    }
  }
  const days = Math.floor((Date.now() - Date.parse(latest.date)) / DAY);
  const day7 = `notes/release/${latest.ver}/day7.md`;
  if (existsSync(join(ROOT, day7))) pass(`v${latest.ver} day-7 record: ${day7}`);
  else if (days > 7) warn(`v${latest.ver} published ${days} days ago, ${day7} missing: run the day-7 pass (support-triage, metrics) and write the file even at zero`);
  else info(`v${latest.ver} published ${days} days ago: day-7 pass due ${new Date(Date.parse(latest.date) + 7 * DAY).toISOString().slice(0, 10)}, then ${day7}`);
}

const UI = ["popup.html", "popup.css", "popup.js", "welcome.html", "welcome.css", "welcome.js", "content.js", "hide.css"];
const tag = latest && tags.has(`v${latest.ver}`) ? `v${latest.ver}` : git("describe", "--tags", "--match", "v*", "--abbrev=0");
const since = tag ? [`${tag}..HEAD`] : [];
const changed = new Set([...git("diff", "--name-only", ...since, "--", ...UI).split("\n"), ...git("diff", "--name-only", "HEAD", "--", ...UI).split("\n")].filter(Boolean));
if (!changed.size) pass(`no UI files changed since ${tag || "the first commit"}`);
else {
  const dirty = git("status", "--porcelain", "--", ...UI);
  const uiTime = dirty ? Math.floor(Date.now() / 1000) : Number(git("log", "-1", "--format=%ct", ...since, "--", ...changed));
  const shotsTime = Number(git("log", "-1", "--format=%ct", "--", "store/shots")) || 0;
  if (shotsTime >= uiTime) pass(`store/shots newer than changed UI files (${[...changed].join(", ")})`);
  else warn(`UI changed since ${tag || "start"} (${[...changed].join(", ")}) after the last store/shots commit; recapture screenshots if the change is visible`);
}

const [major, minor] = version.split(".");
const anchor = `id="v${major}.${minor}"`;
const changesPages = Object.values(L.CHANGES_PATHS).map((path) => [path, `docs${path}index.html`]);
const localOff = changesPages.flatMap(([, file]) => (!existsSync(join(ROOT, file)) ? [`${file} missing`] : read(file).includes(anchor) ? [] : [`${file} has no ${anchor}`]));
if (localOff.length) fail(`changes pages: ${localOff.join("; ")}: the update note for ${version} would link to a missing page or anchor`);
else pass(`all ${changesPages.length} changes pages have the #v${major}.${minor} anchor the update note links to`);
if (OFFLINE) info(`live changes pages NOT checked (--offline / CHECK_RELEASE_OFFLINE=1): check ${changesPages.length} URLs under ${L.SITE_URL} before submitting to the store`);
else {
  const liveOff = await Promise.all(
    changesPages.map(async ([path]) => {
      const url = `${L.SITE_URL}${path}`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(10000), cache: "no-store" });
        if (res.status !== 200) return `${url} HTTP ${res.status}`;
        return (await res.text()).includes(anchor) ? null : `${url} has no ${anchor}`;
      } catch (e) {
        return `${url} unreachable (${e.name})`;
      }
    }),
  );
  const bad = liveOff.filter(Boolean);
  if (bad.length) fail(`live changes pages: ${bad.join("; ")}: push the site before submitting to the store`);
  else pass(`live changes pages: ${changesPages.length} URLs return 200 with ${anchor}`);
}

const KIT = "store/publish-chrome.html";
const KIT_PY = `import io, sys
path = sys.argv[1]
out = []
class Sink(io.StringIO):
    def write(self, s):
        out.append(s)
        return len(s)
real = open
def capture(file, mode="r", *args, **kwargs):
    return Sink() if "w" in mode else real(file, mode, *args, **kwargs)
exec(compile(real(path).read(), path, "exec"), {"__file__": path, "__name__": "__main__", "open": capture, "print": lambda *a, **k: None})
sys.stdout.buffer.write("".join(out).encode("utf-8"))`;
const cards = (page) => Object.fromEntries([...page.matchAll(/<b>([^<]*)<\/b>[\s\S]*?<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map((m) => [m[1], m[2]]));
if (!existsSync(join(ROOT, "scripts/publish-kit.py"))) fail("scripts/publish-kit.py missing: the store kit can't be checked");
else {
  let fresh = null;
  try {
    fresh = execFileSync("python3", ["-I", "-c", KIT_PY, join(ROOT, "scripts/publish-kit.py")], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }).toString("utf8");
  } catch (e) {
    fail(`${KIT} not checked: scripts/publish-kit.py failed (${String(e.stderr || e.message).trim().split("\n").pop()})`);
  }
  if (fresh !== null) {
    const kit = existsSync(join(ROOT, KIT)) ? read(KIT) : null;
    if (kit === null) fail(`${KIT} missing: run npm run build`);
    else if (kit === fresh) pass(`${KIT} matches store/listing/*.md and scripts/publish-kit.py`);
    else {
      const [now, want] = [cards(kit), cards(fresh)];
      const diff = [...new Set([...Object.keys(now), ...Object.keys(want)])].filter((k) => now[k] !== want[k]);
      fail(`${KIT} is out of date (${diff.length ? `differs in: ${diff.join(", ")}` : "page layout differs"}): run npm run build, the store kit would paste old text`);
    }
  }
}

const DIST = join(ROOT, "dist/chrome");
const BUILD_FILES = [...(/const FILES = \[([^\]]*)\]/.exec(read("scripts/build.mjs"))?.[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const files = (rel) => {
  const full = join(ROOT, rel);
  if (!existsSync(full)) return [];
  return statSync(full).isDirectory() ? readdirSync(full, { recursive: true }).map((f) => join(rel, String(f))).filter((f) => statSync(join(ROOT, f)).isFile() && !f.endsWith(".DS_Store")) : [rel];
};
const digest = (path, rel) => {
  const raw = readFileSync(path);
  return createHash("sha256").update(rel.endsWith(".json") ? JSON.stringify(JSON.parse(raw)) : raw).digest("hex");
};
if (!BUILD_FILES.length) fail("FILES list not found in scripts/build.mjs");
else if (!existsSync(DIST)) fail("dist/chrome missing: run npm run build");
else {
  const stale = BUILD_FILES.flatMap(files).filter((rel) => !existsSync(join(DIST, rel)) || digest(join(ROOT, rel), rel) !== digest(join(DIST, rel), rel));
  if (stale.length) fail(`dist/chrome differs from the sources (${stale.join(", ")}): run npm run build before packing`);
  else pass(`dist/chrome matches the sources (${BUILD_FILES.flatMap(files).length} files)`);
  const built = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));
  const refs = new Set([`_locales/${built.default_locale}/messages.json`]);
  const add = (v) => (typeof v === "string" ? refs.add(v) : Array.isArray(v) ? v.forEach(add) : v && typeof v === "object" ? Object.values(v).forEach(add) : null);
  add([built.icons, built.action?.default_icon, built.action?.default_popup, built.background?.service_worker, built.background?.scripts, built.options_page, built.options_ui?.page]);
  for (const cs of built.content_scripts || []) add([cs.js, cs.css]);
  for (const w of built.web_accessible_resources || []) add(w.resources);
  for (const html of readdirSync(DIST).filter((f) => f.endsWith(".html"))) for (const [, ref] of readFileSync(join(DIST, html), "utf8").matchAll(/(?:src|href)="([^"]+)"/g)) refs.add(ref);
  const missing = [...refs].map((r) => r.split(/[?#]/)[0]).filter((r) => r && !/^[a-z]+:|^\/\//i.test(r) && !existsSync(join(DIST, r)));
  if (missing.length) fail(`dist/chrome references files it does not ship: ${missing.join(", ")}`);
  else pass(`every manifest path and HTML src/href in dist/chrome is shipped (${refs.size})`);
  const zip = join(ROOT, "dist", `errand-chrome-${version}.zip`);
  if (!existsSync(zip)) fail(`dist/errand-chrome-${version}.zip missing`);
  else {
    const entries = execFileSync("unzip", ["-Z1", zip]).toString().split("\n").filter(Boolean);
    const dot = entries.filter((e) => e.split("/").some((part) => part.startsWith(".")));
    const zipped = new Set(entries.filter((e) => !e.endsWith("/")));
    const absent = BUILD_FILES.flatMap(files).filter((rel) => !zipped.has(rel));
    if (dot.length || absent.length) fail(`zip ${dot.length ? `ships hidden files (${dot.join(", ")})` : ""}${absent.length ? ` misses ${absent.join(", ")}` : ""}`);
    else if (statSync(zip).mtimeMs < statSync(join(DIST, "manifest.json")).mtimeMs - 5000) fail("zip is older than dist/chrome: run npm run build");
    else pass(`zip has ${zipped.size} files, no hidden files`);
  }
}

if (roadmapStatus === null) info("notes/roadmap.md not present (private notes), Status not checked");
else if (roadmapStatus.includes(version)) pass(`roadmap Status mentions ${version}`);
else fail(`roadmap Status does not mention ${version} (${relative(ROOT, roadmap)})`);

if (OFFLINE && !PRIVACY_URL_SET) info("PRIVACY.md on GitHub main NOT checked (--offline / CHECK_RELEASE_OFFLINE=1): the store dashboard links blob/main/PRIVACY.md, check it before submitting");
else {
  try {
    const res = await fetch(PRIVACY_URL, { signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (res.status !== 200) fail(`PRIVACY.md on ${PRIVACY_URL} HTTP ${res.status}`);
    else {
      const [live, local] = [await res.text(), read("PRIVACY.md")].map((t) => t.replace(/\r\n/g, "\n").split("\n"));
      const at = live.findIndex((line, i) => line !== local[i]);
      if (at < 0 && live.length === local.length) pass(`PRIVACY.md on ${PRIVACY_URL} matches the local file`);
      else fail(`PRIVACY.md on ${PRIVACY_URL} differs from the local file (first at line ${(at < 0 ? Math.min(live.length, local.length) : at) + 1}): push it before submitting, the store links the GitHub copy (raw can lag ~5 min after a push)`);
    }
  } catch (e) {
    fail(`PRIVACY.md on ${PRIVACY_URL} unreachable (${e.name})`);
  }
}

const id = /detail\/(?:[^/]+\/)?([a-p]{32})/.exec(STORE_URL || "")?.[1];
if (id && OFFLINE) info("store version NOT checked (--offline / CHECK_RELEASE_OFFLINE=1)");
else if (id) {
  try {
    const url = `https://clients2.google.com/service/update2/crx?response=updatecheck&prodversion=130&acceptformat=crx3&x=id%3D${id}%26uc`;
    const xml = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).text();
    const store = /<updatecheck[^>]*\sversion="([^"]+)"/.exec(xml)?.[1];
    if (!store) info("store version: not in update2 response");
    else info(`store serves ${store}, repo is ${version}${store === version ? "" : " (not uploaded or still in review)"}`);
  } catch (e) {
    info(`store version: update2 unreachable (${e.name})`);
  }
}

console.log(failed ? `check:release: ${failed} failed` : "check:release: ok");
process.exitCode = failed ? 1 : 0;
