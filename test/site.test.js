const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const docs = path.join(__dirname, "..", "docs");
const SITE = "https://somestay07.github.io/errand-for-youtube";
const ERRAND_STORE = "https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg";
const SHOO_STORE = "https://chromewebstore.google.com/detail/pcihlbcfalicbiclgcfndjhigpeffbcl";
const SHOO_PAGES = ["shoo", "ru/shoo", "blocktube-alternative", "ru/zamena-blocktube", "block-youtube-channel-from-search", "ru/kak-ubrat-kanal-iz-poiska-youtube", "block-youtube-videos-by-keyword", "ru/kak-zablokirovat-video-po-slovam-youtube"];
const SHOO_QUESTIONS = { "block-youtube-channel-from-search": "block-youtube-videos-by-keyword", "ru/kak-ubrat-kanal-iz-poiska-youtube": "ru/kak-zablokirovat-video-po-slovam-youtube" };

const pages = fs
  .readdirSync(docs, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith("index.html"))
  .map((rel) => ({ rel, html: fs.readFileSync(path.join(docs, rel), "utf8") }));
const canonical = (html) => /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
const alternates = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
const byUrl = Object.fromEntries(pages.filter((p) => canonical(p.html)).map((p) => [canonical(p.html), p]));

test("every JSON-LD block on the site parses", () => {
  let n = 0;
  for (const { rel, html } of pages) {
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      n++;
      assert.doesNotThrow(() => JSON.parse(m[1]), `${rel}: JSON-LD does not parse`);
    }
  }
  assert.ok(n >= 10, `only ${n} JSON-LD blocks found`);
});

test("hreflang pairs are reciprocal, self-referencing and carry x-default", () => {
  for (const [url, { rel, html }] of Object.entries(byUrl)) {
    const alts = alternates(html);
    if (!Object.keys(alts).length) continue;
    assert.ok(Object.values(alts).includes(url), `${rel}: hreflang does not include its own URL`);
    assert.ok(alts["x-default"], `${rel}: no x-default`);
    for (const [lang, href] of Object.entries(alts)) {
      if (lang === "x-default") continue;
      const twin = byUrl[href];
      assert.ok(twin, `${rel}: hreflang ${lang} points to ${href}, which is not a page in docs/`);
      assert.deepEqual(alternates(twin.html), alts, `${rel} and ${twin.rel} disagree on hreflang`);
    }
  }
});

test("the Shoo pages exist, pair up, sit in the sitemap and link to each other", () => {
  const sitemap = fs.readFileSync(path.join(docs, "sitemap.xml"), "utf8");
  for (const slug of SHOO_PAGES) {
    const url = `${SITE}/${slug}/`;
    const page = byUrl[url];
    assert.ok(page, `${url} missing from docs/`);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${url} not in sitemap.xml`);
    assert.equal(Object.keys(alternates(page.html)).length, 3, `${slug}: expected en, ru and x-default`);
    assert.match(page.html, /<a href="[^"]+" hreflang="(en|ru)">(English|Русский)<\/a>/, `${slug}: no visible language link`);
    assert.doesNotMatch(page.html, /Errand for YouTube" ?>|og-(en|ru)\.png/, `${slug}: Errand identity in OG`);
  }
  assert.match(byUrl[`${SITE}/shoo/`].html, /href="\.\.\/blocktube-alternative\/"/);
  assert.match(byUrl[`${SITE}/ru/shoo/`].html, /href="\.\.\/zamena-blocktube\/"/);
  assert.match(byUrl[`${SITE}/alternatives/`].html, /href="\.\.\/shoo\/"/);
  for (const [a, b] of Object.entries(SHOO_QUESTIONS)) {
    const [la, lb] = [a, b].map((slug) => slug.replace(/^ru\//, ""));
    const shoo = byUrl[`${SITE}/${a.startsWith("ru/") ? "ru/" : ""}shoo/`].html;
    for (const slug of [la, lb]) assert.match(shoo, new RegExp(`href="\\.\\./${slug}/"`), `/shoo/ does not link ${slug}`);
    assert.match(byUrl[`${SITE}/${a}/`].html, new RegExp(`href="\\.\\./${lb}/"`), `${a} does not link ${b}`);
    assert.match(byUrl[`${SITE}/${b}/`].html, new RegExp(`href="\\.\\./${la}/"`), `${b} does not link ${a}`);
    for (const slug of [a, b]) {
      const { html } = byUrl[`${SITE}/${slug}/`];
      const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
      assert.equal(ld["@type"], "TechArticle", `${slug}: JSON-LD`);
      assert.equal(ld.about.name, "Shoo for YouTube", `${slug}: JSON-LD about`);
      assert.equal(ld.datePublished, ld.dateModified, `${slug}: dates`);
      assert.ok(ld.datePublished >= "2026-11-25", `${slug}: datePublished ${ld.datePublished} is before Shoo went live`);
      assert.doesNotMatch(html, /Errand (makes|не делает)|FAQPage/, `${slug}: Errand FAQ tail on a Shoo page`);
      assert.match(fs.readFileSync(path.join(docs, "sitemap.xml"), "utf8"), new RegExp(`<loc>${SITE}/${slug}/</loc><lastmod>${ld.dateModified}</lastmod>`), `${slug}: sitemap lastmod`);
    }
  }
  for (const rel of ["index.html", "ru/index.html"]) assert.match(fs.readFileSync(path.join(docs, rel), "utf8"), /<a href="shoo\/">Shoo/);
});

test("install buttons: Errand's go to Errand's store page, Shoo's to Shoo's", () => {
  let errand = 0;
  let shoo = 0;
  for (const { rel, html } of pages) {
    for (const m of html.matchAll(/<a class="(button primary[^"]*)" href="([^"]+)"/g)) {
      if (m[2].includes("docs.google.com/forms")) continue;
      const isShoo = m[1].split(" ").includes("shoo");
      assert.equal(m[2], isShoo ? SHOO_STORE : ERRAND_STORE, `${rel}: ${m[1]} → ${m[2]}`);
      isShoo ? shoo++ : errand++;
    }
  }
  assert.ok(errand >= 8, `${errand} Errand buttons`);
  assert.equal(shoo, SHOO_PAGES.length, `${shoo} Shoo buttons`);
});

test("relative links between site pages resolve to files in docs/", () => {
  const missing = [];
  for (const { rel, html } of pages) {
    for (const m of html.matchAll(/(?:href|src)="([^"#?:]+)(?:[#?][^"]*)?"/g)) {
      if (m[1].startsWith("/")) continue;
      const target = path.join(docs, path.dirname(rel), m[1]);
      const file = m[1].endsWith("/") || m[1] === "." || m[1] === ".." ? path.join(target, "index.html") : target;
      if (!fs.existsSync(file)) missing.push(`${rel} → ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});
