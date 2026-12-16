import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GATE = join(ROOT, ".claude", "text-gate", "check-text.mjs");

export const strip = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\n\s*\n+/g, "\n");

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\p{N}])(${list.join("|")})(?![\\p{L}\\p{N}])`, flags);

const FORMAT = [
  [/[—–]/, "long dash"],
  [/[«»„“”]/, "typographic quotes"],
  [/→/, "arrow"],
];
export const EN_SLOP = [
  "seamless\\p{L}*", "unlock\\p{L}*", "elevat\\p{L}*", "supercharg\\p{L}*", "take control", "take back control", "reclaim\\p{L}*", "say goodbye", "in today['’]s",
  "effortless\\p{L}*", "powerful", "designed to", "game.?changer", "journey", "transform\\p{L}*", "empower\\p{L}*", "boost\\p{L}*", "ultimate", "amazing",
  "focus on what matters", "peace of mind", "truly", "literally",
];
export const EN_SLOP_WARN = ["simply", "helps you", "perfect", "enjoy", "clutter", "no more", "really", "actually", "whether you"];
export const EN_OWN_WORDS = ["distraction-free", "just works", "right there", "one place"];
export const WORD_LISTS = {
  en: [
    [/\b(seamless(ly)?|effortless(ly)?|unlock|supercharge|game[- ]changer|take back control|reclaim|elevate|empower|delve|journey|transform(s|ing)?|revolutioni[sz]e|harness|look no further|say goodbye to|whether you['’]re|in today['’]s|more than just|it['’]s not just)\b/i, "cliche"],
    [words(EN_SLOP), "cliche"],
  ],
  es: [
    [/(sin esfuerzo|revoluciona|desbloquea|potencia tu|siguiente nivel|recupera el control|transforma)/i, "cliche"],
    [words(["vídeos?", "puzles?", "cuenta atrás", "de serie", "ordenador(es)?", "vosotros", "vuestr[oa]s?", "coger"]), "Spain-only"],
  ],
  pt_BR: [
    [/(sem esforço|revoluciona|desbloqueie|potencialize|próximo nível|retome o controle|transforme)/i, "cliche"],
    [words(["não para o", "não para a", "somem com", "salvo no"]), "double reading"],
  ],
  de: [[/(nahtlos|mühelos|revolutionier|entfessel|nächste[ns]? Level|Kontrolle zurück|Reise)/i, "cliche"]],
};
WORD_LISTS.en.push([/\bnot (\w+ ){0,3}\w+, but (?!(it|you|i|we|they|he|she|there|that|this|errand|youtube)\b)/i, "not-X-but-Y"], [/(?<!["\w/])[\p{L}\p{N})]+!(?=\s|$)/u, "exclamation"]);
export const WORD_WARNINGS = {
  en: [[words(EN_SLOP_WARN), "often slop, reread"]],
  es: [[words(["(he|has|ha|hemos|han) \\p{L}+(ado|ido)"]), "present perfect, neutral es uses the simple past for a finished event"]],
};
export const LONG_SENTENCE = 30;
export const SCOPE = {
  en: {
    only: words(["only", "just", "solely"]),
    never: words(["never", "no longer", "anymore", "again", "stop\\p{L}*"]),
    none: words(["no", "none", "nothing", "nobody", "not", "\\p{L}+n't", "without", "neither", "nor", "never", "off"]),
    always: words(["always", "every time", "each time"]),
    all: words(["all", "every\\p{L}*", "each", "any\\p{L}*", "whole"]),
  },
  de: {
    only: words(["nur", "bloß", "lediglich"]),
    never: words(["nie", "niemals", "nicht mehr", "kein\\p{L}* mehr"]),
    none: words(["kein\\p{L}*", "nichts", "niemand"]),
    always: words(["immer", "stets", "jedes Mal"]),
    all: words(["alle[mnrs]?", "jede\\p{L}*", "sämtlich\\p{L}*"]),
  },
  es: {
    only: words(["solo", "sólo", "solamente", "únicamente"]),
    never: words(["nunca", "jamás", "ya no"]),
    none: words(["ningún", "ninguna", "ninguno", "nada", "nadie"]),
    always: words(["siempre", "cada vez"]),
    all: words(["todo", "toda", "todos", "todas", "cada", "cualquier\\p{L}*"]),
  },
  pt_BR: {
    only: words(["só", "somente", "apenas"]),
    never: words(["nunca", "jamais"]),
    none: words(["nenhum", "nenhuma", "nada", "ninguém"]),
    always: words(["sempre", "toda vez"]),
    all: words(["todo", "toda", "todos", "todas", "cada", "qualquer"]),
  },
};
// Shoo site pages in es, pt-BR and de (scripts/guides.py PAIRS): format, slop lists and long sentences per language.
export const SHOO_PAGES_I18N = [
  ...["es/ocultar-spoilers-youtube", "es/ocultar-comentarios-youtube-por-palabras", "es/saltar-shorts-de-un-canal", "es/youtube-solo-suscripciones", "es/detener-youtube-tras-un-video", "es/alternativa-blocktube", "es/alternativa-channel-blocker", "es/bloquear-canal-youtube-busqueda", "es/bloquear-videos-youtube-por-palabras-clave"].map((p) => ["es", p]),
  ...["pt-br/ocultar-spoilers-youtube", "pt-br/ocultar-comentarios-youtube-por-palavras", "pt-br/pular-shorts-de-um-canal", "pt-br/youtube-so-inscricoes", "pt-br/parar-youtube-apos-um-video", "pt-br/alternativa-blocktube", "pt-br/alternativa-channel-blocker", "pt-br/bloquear-canal-youtube-pesquisa", "pt-br/bloquear-videos-youtube-por-palavras-chave"].map((p) => ["pt_BR", p]),
  ...["de/youtube-spoiler-ausblenden", "de/youtube-kommentare-nach-woertern-filtern", "de/shorts-eines-kanals-ueberspringen", "de/youtube-nur-abos", "de/youtube-nach-einem-video-stoppen", "de/blocktube-alternative", "de/channel-blocker-alternative", "de/youtube-kanal-in-der-suche-blockieren", "de/youtube-videos-nach-stichwoertern-blockieren"].map((p) => ["de", p]),
];
export const CHANGES_PAGES = { en: "docs/changes", ru: "docs/ru/changes", es: "docs/es/changes", pt_BR: "docs/pt-br/changes", de: "docs/de/changes" };
export const QUOTE_ALLOW = {
  "*": ["!"],
  en: ["People also watched", "Latest from"],
  ru: ["Цель"],
};

export function lineHits(lang, line) {
  const hits = [];
  for (const [re, label] of FORMAT) if (re.test(line)) hits.push(label);
  const labels = new Set();
  for (const [re, label] of WORD_LISTS[lang] || []) {
    const m = !labels.has(label) && line.match(re);
    if (m) hits.push(`${label} "${m[0]}"`) && labels.add(label);
  }
  return hits;
}

export function lineWarnings(lang, line) {
  const out = [];
  for (const [re, label] of WORD_WARNINGS[lang] || []) {
    const m = line.match(re);
    if (m) out.push(`${label}: "${m[0]}"`);
  }
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    const count = sentence.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    if (count > LONG_SENTENCE) out.push(`long sentence (${count} words): ${sentence.trim().slice(0, 70)}`);
  }
  return out;
}

export function scopeAdds(lang, en, text) {
  const table = SCOPE[lang];
  if (!table || !text) return [];
  return Object.entries(table).flatMap(([kind, re]) => {
    const m = text.match(re);
    return m && !SCOPE.en[kind].test(en) ? [`"${m[0]}" (${kind})`] : [];
  });
}

const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export function newestQuotes(html) {
  const section = /<section id="v[\d.]+">([\s\S]*?)<\/section>/.exec(html);
  if (!section) return null;
  const quotes = [];
  const unpaired = [];
  for (const raw of section[1].split("\n")) {
    const line = decode(raw.replace(/<[^>]+>/g, ""));
    if ((line.match(/"/g) || []).length % 2) unpaired.push(line.trim().slice(0, 80));
    for (const m of line.matchAll(/"([^"]+)"/g)) quotes.push(m[1]);
  }
  return { quotes, unpaired };
}

export function labelSet(messages) {
  const labels = new Set();
  for (const { message } of Object.values(messages)) {
    labels.add(message);
    for (const part of message.split(/\$\w+\$|\s·\s|\n/)) {
      const label = part.trim().replace(/:$/, "").trim();
      if (label) labels.add(label);
    }
  }
  return labels;
}

export function staleQuotes(html, messages, lang) {
  const found = newestQuotes(html);
  if (!found) return { checked: 0, problems: ["no <section id=\"v…\"> found"] };
  const labels = labelSet(messages);
  const allow = new Set([...QUOTE_ALLOW["*"], ...(QUOTE_ALLOW[lang] || [])]);
  const problems = [
    ...found.quotes.filter((q) => !labels.has(q) && !allow.has(q)).map((q) => `not in _locales/${lang}: "${q}"`),
    ...found.unpaired.map((line) => `unpaired straight quote: ${line}`),
  ];
  return { checked: found.quotes.length, problems };
}

export const LANGS = ["en", "es", "pt_BR", "de", "ru"];

export const countRegex = (word) => words([word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")], "giu");

export function listingFields(md) {
  const [head, body = ""] = md.split(/\n## [^\n]*\n/);
  const field = (key) => new RegExp(`\\(${key}, [^)]*\\):[ \\t]*(.*)`).exec(head)?.[1] || "";
  return { name: field("extName"), summary: field("extDescription"), description: body, "short name": field("extNameShort") };
}

const coverage = (lang, gate) => {
  if (WORD_LISTS[lang]) return `format, ${[...new Set(WORD_LISTS[lang].map(([, label]) => label))].join(", ")}`;
  if (lang === "ru") return gate ? "format only here; slop: text gate below" : "format only: text gate not on this machine, no slop check for ru";
  return `format only: no slop list for ${lang}`;
};

function lineReport(lang, text) {
  const hits = [];
  const warns = [];
  text.split("\n").forEach((line, i) => {
    for (const hit of lineHits(lang, line)) hits.push(`${i + 1}: ${hit}: ${line.trim().slice(0, 90)}`);
    for (const w of lineWarnings(lang, line)) warns.push(`warn ${i + 1}: ${w}`);
  });
  return { hits, warns };
}

function runGate(dir, name, text) {
  const file = join(dir, `${name.replace(/[^\w.-]+/g, "_")}.txt`);
  writeFileSync(file, text);
  let out = "";
  let code = 0;
  try {
    out = execFileSync(process.execPath, [GATE, file], { env: { ...process.env, CHECK_TEXT_NO_LT: "1" }, encoding: "utf8" });
  } catch (error) {
    out = String(error.stdout || "");
    code = error.status || 1;
  }
  return { code, errors: out.split("\n").filter((line) => line.trim().startsWith("✕") && !/критичн/.test(line)) };
}

const localeDirs = () =>
  readdirSync(join(ROOT, "_locales"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name);

function main() {
  const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
  const listingFile = (lang) => read(`store/listing/${lang}.md`);
  const listingBody = (lang) => listingFile(lang).split(/\n## [^\n]*\n/)[1] || "";
  const allCaptions = JSON.parse(read("store/captions.json"));
  const captionText = (cap) => (cap ? [cap.tagline, ...(cap.screens || []).map(([, c]) => c), cap.tile, cap.marquee, cap.marqueeSub].filter(Boolean).join("\n") : "");
  const gate = existsSync(GATE);
  const langs = localeDirs();
  const allMessages = Object.fromEntries(langs.map((lang) => [lang, JSON.parse(read(`_locales/${lang}/messages.json`))]));
  const multi = {};
  let failed = 0;
  let warned = 0;
  for (const lang of langs) {
    if (existsSync(join(ROOT, `store/listing/${lang}.md`))) multi[`store/listing/${lang}.md`] = [lang, listingBody(lang)];
    if (allCaptions[lang]) multi[`store/captions.json (${lang})`] = [lang, captionText(allCaptions[lang])];
    multi[`_locales/${lang}`] = [lang, Object.values(allMessages[lang]).map((m) => m.message).join("\n")];
  }
  multi["docs/index.html"] = ["en", strip(read("docs/index.html"))];
  for (const page of ["hide-youtube-spoilers", "hide-youtube-comments-by-keyword", "skip-shorts-by-channel", "youtube-subscriptions-only", "stop-youtube-after-one-video", "hide-youtube-shorts", "youtube-without-recommendations", "alternatives", "hide-youtube-end-screen", "shoo", "blocktube-alternative", "channel-blocker-alternative", "block-youtube-channel-from-search", "block-youtube-videos-by-keyword", "breakage", "bye", "changes"]) {
    const file = join(ROOT, "docs", page, "index.html");
    if (existsSync(file)) multi[`docs/${page}`] = ["en", strip(readFileSync(file, "utf8"))];
  }
  for (const [lang, dir] of [["es", "es"], ["pt_BR", "pt-br"], ["de", "de"]]) {
    const file = join(ROOT, "docs", dir, "changes", "index.html");
    if (existsSync(file)) multi[`docs/${dir}/changes`] = [lang, strip(readFileSync(file, "utf8"))];
    else {
      console.log(`FAIL docs/${dir}/changes missing`);
      failed += 1;
    }
  }
  for (const [lang, page] of SHOO_PAGES_I18N) {
    const file = join(ROOT, "docs", page, "index.html");
    if (existsSync(file)) multi[`docs/${page}`] = [lang, strip(readFileSync(file, "utf8"))];
    else {
      console.log(`FAIL docs/${page} missing`);
      failed += 1;
    }
  }
  for (const doc of ["README.md", "PRIVACY.md"]) multi[doc] = ["en", read(doc)];

  for (const [name, [lang, text]] of Object.entries(multi)) {
    const { hits, warns } = lineReport(lang, text);
    console.log(`${hits.length ? "FAIL" : "ok  "} ${name} (${coverage(lang, gate)})${[...hits, ...warns].length ? `\n  ${[...hits, ...warns].join("\n  ")}` : ""}`);
    if (hits.length) failed += 1;
    warned += warns.length;
  }

  for (const [lang, dir] of Object.entries(CHANGES_PAGES)) {
    const file = join(ROOT, dir, "index.html");
    if (!allMessages[lang] || !existsSync(file)) continue;
    const { checked, problems } = staleQuotes(readFileSync(file, "utf8"), allMessages[lang], lang);
    console.log(`${problems.length ? "FAIL" : "ok  "} ${dir} quotes (newest version, ${checked} quoted labels vs _locales/${lang})${problems.length ? `\n  ${problems.join("\n  ")}` : ""}`);
    if (problems.length) failed += 1;
  }

  const en = allMessages.en || {};
  const enListing = existsSync(join(ROOT, "store/listing/en.md")) ? listingFile("en").split("\n") : [];
  for (const lang of langs.filter((l) => SCOPE[l] && l !== "en")) {
    const pairs = Object.entries(en).map(([key, { message }]) => [`_locales ${key}`, message, allMessages[lang][key]?.message]);
    const capEn = allCaptions.en || {};
    const cap = allCaptions[lang] || {};
    for (const field of ["tagline", "tile", "marquee", "marqueeSub"]) if (capEn[field]) pairs.push([`captions ${field}`, capEn[field], cap[field]]);
    (capEn.screens || []).forEach(([, text], i) => pairs.push([`captions screens[${i}]`, text, cap.screens?.[i]?.[1]]));
    const listing = existsSync(join(ROOT, `store/listing/${lang}.md`)) ? listingFile(lang).split("\n") : [];
    if (listing.length === enListing.length) enListing.forEach((line, i) => !line.startsWith("#") && pairs.push([`store/listing/${lang}.md:${i + 1}`, line, listing[i]]));
    else if (listing.length) console.log(`warn store/listing/${lang}.md has ${listing.length} lines, en.md ${enListing.length}: listing scope not compared`);
    const warns = pairs.flatMap(([where, enText, text]) => scopeAdds(lang, enText, text).map((add) => `warn ${where}: ${lang} adds ${add}, EN has no such word: ${String(text).slice(0, 70)}`));
    console.log(`ok   scope words ${lang} vs en (${pairs.length} pairs, warnings only)${warns.length ? `\n  ${warns.join("\n  ")}` : ""}`);
    warned += warns.length;
  }

  const summary = () => `check:copy: ${failed ? `${failed} source(s) with errors` : "clean"}${warned ? `, ${warned} warning(s) to reread` : ""}`;
  if (!gate) {
    console.log("check-text gate skipped: .claude/text-gate is not present on this machine");
    console.log(summary());
    return failed;
  }

  const ru = allMessages.ru || JSON.parse(read("_locales/ru/messages.json"));
  const captions = allCaptions.ru;
  const sources = {
    "store/listing/ru.md": listingBody("ru"),
    "store/captions.json (ru)": [captions.tagline.replace(/<br>/g, " "), ...captions.screens.map(([, c]) => c)].join("\n"),
    "_locales/ru": Object.values(ru).map((m) => m.message.replace(/\$\w+\$/g, "X")).join(".\n"),
    "docs/ru/index.html": strip(read("docs/ru/index.html")),
  };
  for (const page of ["skryt-spoylery-youtube", "skryt-kommentarii-youtube-po-slovam", "propuskat-shorts-kanala", "youtube-tolko-podpiski", "ostanovit-youtube-posle-odnogo-video", "kak-ubrat-shorts-youtube", "youtube-bez-rekomendaciy", "kak-ubrat-konechnuyu-zastavku-youtube", "shoo", "zamena-blocktube", "zamena-channel-blocker", "kak-ubrat-kanal-iz-poiska-youtube", "kak-zablokirovat-video-po-slovam-youtube", "changes"]) {
    const file = join(ROOT, "docs/ru", page, "index.html");
    if (existsSync(file)) sources[`docs/ru/${page}`] = strip(readFileSync(file, "utf8"));
  }

  const dir = mkdtempSync(join(tmpdir(), "errand-copy-"));
  for (const [name, text] of Object.entries(sources)) {
    const { code, errors } = runGate(dir, name, text);
    console.log(`${code ? "FAIL" : "ok  "} ${name}${errors.length ? `\n  ${errors.join("\n  ")}` : ""}`);
    if (code) failed += 1;
  }
  console.log(summary());
  return failed;
}

function fileMain(file, lang) {
  if (!LANGS.includes(lang)) {
    console.log(`--lang must be one of ${LANGS.join(", ")} (got ${lang || "nothing"}); usage: check-copy.mjs --file <path> --lang <xx>`);
    return 2;
  }
  if (!file || !existsSync(resolve(file))) {
    console.log(`--file ${file || "<path>"} not found`);
    return 2;
  }
  const raw = readFileSync(resolve(file), "utf8");
  const text = /\.html?$/i.test(file) ? strip(raw) : raw;
  const gate = existsSync(GATE);
  const { hits, warns } = lineReport(lang, text);
  console.log(`${hits.length ? "FAIL" : "ok  "} ${file} (${coverage(lang, gate)})${[...hits, ...warns].length ? `\n  ${[...hits, ...warns].join("\n  ")}` : ""}`);
  let failed = hits.length ? 1 : 0;
  if (lang === "ru" && gate) {
    const { code, errors } = runGate(mkdtempSync(join(tmpdir(), "errand-copy-")), "draft", text);
    console.log(`${code ? "FAIL" : "ok  "} ${file} (text gate)${errors.length ? `\n  ${errors.join("\n  ")}` : ""}`);
    if (code) failed = 1;
  }
  console.log(`check:copy --file: ${failed ? "errors" : "clean"}${warns.length ? `, ${warns.length} warning(s) to reread` : ""}`);
  return failed;
}

function countMain(word) {
  if (!word || !word.trim()) {
    console.log("usage: check-copy.mjs --count <word or phrase>");
    return 2;
  }
  const re = countRegex(word);
  console.log(`count "${word}" in store/listing/<lang>.md: regex ${re} (case-insensitive, whole word; cws total = name + summary + description, short name is the Edge/Firefox title)`);
  const dir = join(ROOT, "store/listing");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const n = Object.fromEntries(Object.entries(listingFields(readFileSync(join(dir, file), "utf8"))).map(([field, text]) => [field, (text.match(re) || []).length]));
    console.log(`${file.replace(/\.md$/, "").padEnd(6)} name ${n.name} · summary ${n.summary} · description ${n.description} · cws total ${n.name + n.summary + n.description} · short name ${n["short name"]}`);
  }
  return 0;
}

const option = (name) => {
  const i = process.argv.indexOf(name);
  const value = i < 0 ? undefined : process.argv[i + 1];
  return value && !value.startsWith("--") ? value : undefined;
};

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  const argv = process.argv.slice(2);
  if (argv.includes("--count")) process.exitCode = countMain(option("--count"));
  else if (argv.includes("--file") || argv.includes("--lang")) process.exitCode = fileMain(option("--file"), option("--lang"));
  else process.exitCode = main() ? 1 : 0;
}
