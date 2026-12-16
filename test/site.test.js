const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const docs = path.join(__dirname, "..", "docs");
const SITE = "https://somestay07.github.io/errand-for-youtube";
const ERRAND_STORE = "https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg";
const SHOO_STORE = "https://chromewebstore.google.com/detail/pcihlbcfalicbiclgcfndjhigpeffbcl";
// Shoo pages in five languages: [en, ru, es, pt-br, de]. The /shoo/ landing exists in en and ru only.
const SHOO_FAMILIES = {
  blocktube: ["blocktube-alternative", "ru/zamena-blocktube", "es/alternativa-blocktube", "pt-br/alternativa-blocktube", "de/blocktube-alternative"],
  channelBlocker: ["channel-blocker-alternative", "ru/zamena-channel-blocker", "es/alternativa-channel-blocker", "pt-br/alternativa-channel-blocker", "de/channel-blocker-alternative"],
  search: ["block-youtube-channel-from-search", "ru/kak-ubrat-kanal-iz-poiska-youtube", "es/bloquear-canal-youtube-busqueda", "pt-br/bloquear-canal-youtube-pesquisa", "de/youtube-kanal-in-der-suche-blockieren"],
  keyword: ["block-youtube-videos-by-keyword", "ru/kak-zablokirovat-video-po-slovam-youtube", "es/bloquear-videos-youtube-por-palabras-clave", "pt-br/bloquear-videos-youtube-por-palavras-chave", "de/youtube-videos-nach-stichwoertern-blockieren"],
};
const SHOO_PAGES = ["shoo", "ru/shoo", ...Object.values(SHOO_FAMILIES).flat()];
const SHOO_QUESTIONS = Object.fromEntries(SHOO_FAMILIES.search.map((slug, i) => [slug, SHOO_FAMILIES.keyword[i]]));
const leaf = (slug) => slug.replace(/^(ru|es|pt-br|de)\//, "");
const prefix = (slug) => (/^(ru|es|pt-br|de)\//.exec(slug) || [""])[0];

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
    const langs = leaf(slug) === "shoo" ? ["en", "ru", "x-default"] : ["en", "ru", "es", "pt-BR", "pt", "de", "x-default"];
    assert.deepEqual(Object.keys(alternates(page.html)).sort(), langs.sort(), `${slug}: hreflang languages`);
    const visible = [...page.html.matchAll(/<a href="[^"]+" hreflang="(en|ru|es|pt-BR|de)"[^>]*>(English|Русский|EN|RU|ES|PT|DE)<\/a>/g)].length;
    assert.equal(visible, langs.filter((l) => !["x-default", "pt"].includes(l)).length - 1, `${slug}: ${visible} visible language links`);
    assert.doesNotMatch(page.html, /Errand for YouTube" ?>|og-(en|ru)\.png/, `${slug}: Errand identity in OG`);
    const own = Object.entries(alternates(page.html)).find(([l, u]) => l !== "x-default" && u === url)?.[0];
    assert.match(page.html, new RegExp(`<html lang="${own}">`), `${slug}: <html lang> is not its hreflang ${own}`);
  }
  assert.match(byUrl[`${SITE}/shoo/`].html, /href="\.\.\/blocktube-alternative\/"/);
  assert.match(byUrl[`${SITE}/ru/shoo/`].html, /href="\.\.\/zamena-blocktube\/"/);
  assert.match(byUrl[`${SITE}/shoo/`].html, /href="\.\.\/channel-blocker-alternative\/"/);
  assert.match(byUrl[`${SITE}/ru/shoo/`].html, /href="\.\.\/zamena-channel-blocker\/"/);
  assert.match(byUrl[`${SITE}/alternatives/`].html, /href="\.\.\/shoo\/"/);
  for (const [a, b] of Object.entries(SHOO_QUESTIONS)) {
    const [la, lb] = [a, b].map(leaf);
    const landing = byUrl[`${SITE}/${prefix(a)}shoo/`];
    if (["", "ru/"].includes(prefix(a))) for (const slug of [la, lb]) assert.match(landing.html, new RegExp(`href="\\.\\./${slug}/"`), `/${prefix(a)}shoo/ does not link ${slug}`);
    assert.match(byUrl[`${SITE}/${a}/`].html, new RegExp(`href="\\.\\./${lb}/"`), `${a} does not link ${b}`);
    assert.match(byUrl[`${SITE}/${b}/`].html, new RegExp(`href="\\.\\./${la}/"`), `${b} does not link ${a}`);
  }
  for (const slug of SHOO_PAGES.filter((s) => leaf(s) !== "shoo")) {
    const { html } = byUrl[`${SITE}/${slug}/`];
    const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(ld["@type"], "TechArticle", `${slug}: JSON-LD`);
    assert.equal(ld.about.name, "Shoo for YouTube", `${slug}: JSON-LD about`);
    assert.ok(ld.dateModified >= ld.datePublished, `${slug}: dateModified ${ld.dateModified} before datePublished ${ld.datePublished}`);
    assert.ok(ld.datePublished >= "2026-11-25", `${slug}: datePublished ${ld.datePublished} is before Shoo went live`);
    assert.doesNotMatch(html, /Errand (makes|не делает)|FAQPage/, `${slug}: Errand FAQ tail on a Shoo page`);
    assert.match(fs.readFileSync(path.join(docs, "sitemap.xml"), "utf8"), new RegExp(`<loc>${SITE}/${slug}/</loc><lastmod>${ld.dateModified}</lastmod>`), `${slug}: sitemap lastmod`);
  }
  for (const rel of ["index.html", "ru/index.html"]) assert.match(fs.readFileSync(path.join(docs, rel), "utf8"), /<a href="shoo\/">Shoo/);
});

const newShooGuides = ["hide-youtube-spoilers", "hide-youtube-comments-by-keyword", "skip-shorts-by-channel"];
const newErrandGuides = ["youtube-subscriptions-only", "stop-youtube-after-one-video"];

const campaigns = new Set(["alternatives"]);
for (const slug of [...newShooGuides, ...newErrandGuides]) {
  const page = byUrl[SITE + "/" + slug + "/"];
  for (const url of Object.values(alternates(page.html))) campaigns.add(new URL(url).pathname.split("/").at(-2));
}

test("all five guide languages use the right store, campaign and sitemap", () => {
  const sitemap = fs.readFileSync(path.join(docs, "sitemap.xml"), "utf8");
  const urls = fs.readFileSync(path.join(docs, "sitemap.txt"), "utf8").trim().split("\n");
  assert.deepEqual(urls, [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]));
  for (const slug of [...newShooGuides, ...newErrandGuides]) {
    const shoo = newShooGuides.includes(slug);
    const landing = byUrl[shoo ? SITE + "/shoo/" : SITE + "/"];
    assert.ok(landing.html.includes('href="' + (shoo ? "../" : "") + slug + '/"'), slug);
    const translations = alternates(byUrl[SITE + "/" + slug + "/"].html);
    assert.deepEqual(Object.keys(translations).sort(), ["de", "en", "es", "pt", "pt-BR", "ru", "x-default"]);
    assert.equal(new Set(Object.values(translations)).size, 5);
    for (const lang of ["en", "ru", "es", "pt-BR", "de"]) {
      const url = translations[lang];
      const {html} = byUrl[url];
      assert.ok(urls.includes(url), url);
      assert.ok(html.includes('<html lang="' + lang + '">'), url);
      const store = shoo ? SHOO_STORE : ERRAND_STORE;
      const campaign = new URL(url).pathname.split("/").at(-2);
      assert.ok(html.includes(store + "?utm_source=errand_site&amp;utm_medium=referral&amp;utm_campaign=" + campaign + '"'), url);
    }
  }
});

test("install buttons: Errand's go to Errand's store page, Shoo's to Shoo's", () => {
  let errand = 0;
  let shoo = 0;
  for (const { rel, html } of pages) {
    for (const m of html.matchAll(/<a class="(button primary[^"]*)" href="([^"]+)"/g)) {
      if (m[2].includes("docs.google.com/forms")) continue;
      const isShoo = m[1].split(" ").includes("shoo");
      const destination = isShoo ? SHOO_STORE : ERRAND_STORE;
      const slug = rel.split("/").at(-2);
      const tagged = campaigns.has(slug);
      const campaign = tagged ? "?utm_source=errand_site&amp;utm_medium=referral&amp;utm_campaign=" + slug : "";
      assert.equal(m[2], destination + campaign, `${rel}: ${m[1]} → ${m[2]}`);
      isShoo ? shoo++ : errand++;
    }
  }
  const comparison = pages.find(page => page.rel === "alternatives/index.html");
  assert.match(comparison.html, /utm_campaign=alternatives">Add Errand to Chrome/);
  assert.ok(errand >= 8, `${errand} Errand buttons`);
  assert.equal(shoo, SHOO_PAGES.length + newShooGuides.length * 5, `${shoo} Shoo buttons`);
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
