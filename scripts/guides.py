import html
import json
import os
import re
import sys

with open(os.path.join(os.path.dirname(__file__), "guide-translations.json"), encoding="utf-8") as translations:
    TRANSLATIONS = json.load(translations)

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "docs")
SITE = "https://somestay07.github.io/errand-for-youtube"
GH = "https://github.com/SomeStay07/errand-for-youtube"
PUBLISHED = "2026-11-03"
UPDATED = "2026-11-07"
V05_UPDATED = "2026-11-25"
STORE = {"chrome": "https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg", "firefox": "https://addons.mozilla.org/en-US/firefox/addon/errand-for-youtube/", "edge": GH}

SHOO_LIVE = "2026-11-25"
SHOO_PUBLISHED = "2026-11-25"
SHOO_QUESTIONS = "2026-12-06"
SHOO_I18N = "2026-12-08"
SHOO_STORE = "https://chromewebstore.google.com/detail/pcihlbcfalicbiclgcfndjhigpeffbcl"
SHOO_FIREFOX = "https://addons.mozilla.org/en-US/firefox/addon/shoo-for-youtube/"
FIREFOX_CTA = {
    "en": "Add to Firefox",
    "ru": "Установить в Firefox",
    "es": "Agregar a Firefox",
    "pt-BR": "Adicionar ao Firefox",
    "de": "Zu Firefox hinzufügen",
}
SHOO_GH = "https://github.com/SomeStay07/shoo-for-youtube"
MONTHS = {
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    "ru": ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
    "es": ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    "pt-BR": ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
    "de": ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
}
# Site folder and visible name per page language. es/pt-BR/de have no Shoo landing yet: their pages link the English /shoo/.
LANG_DIR = {"en": "", "ru": "ru/", "es": "es/", "pt-BR": "pt-br/", "de": "de/"}
LANG_CODE = {"en": "EN", "ru": "RU", "es": "ES", "pt-BR": "PT", "de": "DE"}
LANG_NAME = {"en": "English", "ru": "Русский", "es": "Español", "pt-BR": "Português", "de": "Deutsch"}
SHOO_NAME = {"en": "Shoo for YouTube", "ru": "Shoo для YouTube", "es": "Shoo para YouTube", "pt-BR": "Shoo para YouTube", "de": "Shoo für YouTube"}


def day(iso, loc):
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", iso):
        return iso
    y, m, d = (int(x) for x in iso.split("-"))
    if loc == "en":
        return f"{MONTHS['en'][m - 1]} {d}, {y}"
    if loc == "de":
        return f"{d}. {MONTHS['de'][m - 1]} {y}"
    if loc in ("es", "pt-BR"):
        return f"{d} de {MONTHS[loc][m - 1]} de {y}"
    return f"{d} {MONTHS['ru'][m - 1]} {y}"


SHOO_LIVE_EN = day(SHOO_LIVE, "en")
SHOO_LIVE_RU = day(SHOO_LIVE, "ru")
SHOO_LIVE_ES = day(SHOO_LIVE, "es")
SHOO_LIVE_PT = day(SHOO_LIVE, "pt-BR")
SHOO_LIVE_DE = day(SHOO_LIVE, "de")
AUTHOR = {"@type": "Person", "name": "Timur Cheberda", "url": "https://github.com/SomeStay07"}

PRODUCTS = {
    "errand": {
        "brand": "Errand", "icon": "assets/icon.png", "favicon": "assets/favicon.png", "gh": GH,
        "og": {"en": f"{SITE}/assets/og-en.png", "ru": f"{SITE}/assets/og-ru.png"}, "og_alt": {"en": "Errand for YouTube", "ru": "Errand for YouTube"},
        "about": {"@type": "SoftwareApplication", "name": "Errand for YouTube", "url": f"{SITE}/"},
        "footer": True,
    },
    "shoo": {
        "brand": "Shoo", "icon": "assets/shoo/icon.png", "favicon": "assets/shoo/favicon.png", "gh": SHOO_GH, "brand_href": "../shoo/",
        "og": {loc: f"{SITE}/assets/shoo/{d}screenshot-1.png" for loc, d in LANG_DIR.items()}, "og_alt": SHOO_NAME,
    },
}


def shoo_home(loc):
    """Relative link to the Shoo landing from a page in this language (only en and ru have one)."""
    return "../shoo/" if loc in ("en", "ru") else "../../shoo/"


def page_url(loc, slug):
    return f"{SITE}/{LANG_DIR[loc]}{slug}/"


def shot(loc, n, alt, lazy=True):
    src = f"../assets/shoo/screenshot-{n}.png" if loc == "en" else f"../../assets/shoo/{LANG_DIR[loc]}screenshot-{n}.png"
    load = ' loading="lazy"' if lazy else ""
    return f'<img class="shot" src="{src}" alt="{html.escape(alt)}" width="1280" height="800"{load}>'


def shoo_app(loc):
    ru = loc == "ru"
    ld = {
        "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Shoo for YouTube", "applicationCategory": "BrowserApplication", "operatingSystem": "Chrome, Firefox on desktop", "softwareVersion": "0.3.0", "inLanguage": loc,
        "description": "Блокирует выбранные каналы YouTube, карточки плейлистов и миксов, слова в названиях (в том числе временные на 7 или 30 дней от спойлеров) и комментарии, пропускает Shorts с кнопкой ⊘ прямо на ролике и переносит списки из BlockTube и Channel Blocker." if ru else "Blocks chosen YouTube channels, playlist and mix cards, title keywords (including 7- or 30-day spoiler timers), and comments, skips Shorts with an on-Short ⊘ button, and imports lists from BlockTube and Channel Blocker.",
        "featureList": [
            "Скрытие каналов YouTube в один клик кнопкой ⊘ (на видео, комментариях и Shorts)",
            "Фильтр видео, плейлистов, миксов и опционально комментариев по словам, с кавычками, *, проверкой названия и таймером на 7 или 30 дней от спойлеров",
            "Исключения «Слова не скрывают эти каналы»",
            "Скрытие комментариев под видео и кнопка ⊘ на комментариях",
            "Пропуск Shorts от скрытых каналов кнопкой «Далее», кнопка ⊘ прямо на Short и список пропущенных за сессию в меню",
            "Импорт blocktube_backup.json (BlockTube) и .save (Channel Blocker), быстрая привязка @псевдонима",
            "Без сетевых запросов, без подмены ответов YouTube, публичный журнал поломок, открытый код GPL-3.0",
        ] if ru else [
            "One-click YouTube channel blocking with the ⊘ button (on videos, comments, and Shorts)",
            "Title keyword filtering for videos, playlists, mixes, and optionally comments, with quotes, edge *, title tester, and 7- or 30-day spoiler expiry",
            "Channel exceptions (Words don't hide these channels)",
            "Hides comments under videos by listed channels and optionally by words, plus ⊘ on comments",
            "Skips Shorts from listed channels via YouTube's Next button, ⊘ right on Shorts, and a session skipped list in the popup",
            "Direct import of BlockTube blocktube_backup.json and Channel Blocker .save files, with fast @handle linking",
            "Zero network requests, never rewrites YouTube responses, public breakage log, open source GPL-3.0",
        ],
        "url": f"{SITE}/{'ru/' if ru else ''}shoo/", "image": PRODUCTS["shoo"]["og"][loc], "installUrl": SHOO_STORE, "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "license": "https://www.gnu.org/licenses/gpl-3.0.html", "author": AUTHOR, "sameAs": [SHOO_GH, SHOO_STORE, SHOO_FIREFOX],
    }
    if ru:
        ld["alternateName"] = "Shoo для YouTube"
    return ld


BLOCKTUBE = {"@type": "SoftwareApplication", "name": "BlockTube", "url": "https://github.com/amitbl/blocktube"}
CHANNEL_BLOCKER = {"@type": "SoftwareApplication", "name": "Channel Blocker", "url": "https://github.com/Time-Machine-Development/Channel-Blocker-Manifest-v3"}
CB_STORE = "https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp"
CB_CHECKED = "2026-12-07"


def alternative_article(loc, slug, headline, mentions, published, modified=None):
    return {
        "@context": "https://schema.org", "@type": "TechArticle", "headline": headline, "inLanguage": loc,
        "url": page_url(loc, slug), "image": PRODUCTS["shoo"]["og"][loc],
        "datePublished": published, "dateModified": modified or published, "author": AUTHOR,
        "about": {"@type": "SoftwareApplication", "name": "Shoo for YouTube", "url": f"{SITE}/{'ru/' if loc == 'ru' else ''}shoo/"},
        "mentions": mentions,
    }


def blocktube_article(loc, headline):
    slug = PAIRS["blocktube-alternative"].get(loc, "blocktube-alternative")
    return alternative_article(loc, slug, headline, BLOCKTUBE, SHOO_PUBLISHED if loc in ("en", "ru") else SHOO_I18N, REVIEW_DATE)


def shoo_question(loc, slug, headline, desc, modified=None):
    ru = loc == "ru"
    about = {"@type": "SoftwareApplication", "name": "Shoo for YouTube", "url": f"{SITE}/{'ru/' if ru else ''}shoo/"}
    if loc != "en":
        about["alternateName"] = SHOO_NAME[loc]
    published = SHOO_QUESTIONS if loc in ("en", "ru") else SHOO_I18N
    return {
        "@context": "https://schema.org", "@type": "TechArticle", "headline": headline, "description": desc, "inLanguage": loc,
        "url": page_url(loc, slug), "image": PRODUCTS["shoo"]["og"][loc],
        "datePublished": published, "dateModified": modified or published, "author": AUTHOR, "about": about,
    }


UBLOCK = """www.youtube.com##ytd-rich-shelf-renderer[is-shorts]
www.youtube.com##ytd-reel-shelf-renderer
www.youtube.com##ytd-rich-item-renderer:has(a[href^="/shorts/"])
www.youtube.com##grid-shelf-view-model:has(a[href^="/shorts/"])
www.youtube.com##ytd-guide-entry-renderer:has(a[href^="/shorts"])
www.youtube.com##ytd-mini-guide-entry-renderer:has(a[href^="/shorts"])"""

UBLOCK_END = """www.youtube.com##.ytp-endscreen-content
www.youtube.com##.ytp-ce-element
www.youtube.com##.ytp-videowall-still
www.youtube.com##.ytp-modern-videowall-still
www.youtube.com##.ytp-suggestion-set
www.youtube.com##.ytp-fullscreen-grid"""

TEXT = {
    "en": {
        "lang": "en", "home": "../", "cta": "Add to Chrome", "free": "Free and open source, no account needed. Errand makes no network requests.",
        "updated": "Updated November 2026", "guides": "Guides", "faq": "Questions", "report": "Open an issue", "translate": "Help translate", "breakage": "Known breakages and fixes",
    },
    "ru": {
        "lang": "ru", "home": "../", "cta": "Установить в Chrome", "free": "Бесплатно, код открыт, аккаунт не нужен. Errand не делает запросов в сеть.",
        "updated": "Обновлено в ноябре 2026", "guides": "Инструкции", "faq": "Вопросы", "report": "Написать на GitHub", "translate": "Помочь с переводом", "breakage": "Известные поломки и починки (англ.)",
    },
    # Errand links to its English landing outside en and ru.
    "es": {"lang": "es", "home": "../../", "report": "Informar de un problema"},
    "pt-BR": {"lang": "pt-BR", "home": "../../", "report": "Relatar um problema"},
    "de": {"lang": "de", "home": "../../", "report": "Problem melden"},
}


# English slug -> its translations. Each family gets hreflang links to every member and an x-default to English.
PAIRS = {
    "hide-youtube-shorts": {"ru": "kak-ubrat-shorts-youtube"},
    "youtube-without-recommendations": {"ru": "youtube-bez-rekomendaciy"},
    "hide-youtube-end-screen": {"ru": "kak-ubrat-konechnuyu-zastavku-youtube"},
    "shoo": {"ru": "shoo"},
    "blocktube-alternative": {"ru": "zamena-blocktube", "es": "alternativa-blocktube", "pt-BR": "alternativa-blocktube", "de": "blocktube-alternative"},
    "channel-blocker-alternative": {"ru": "zamena-channel-blocker", "es": "alternativa-channel-blocker", "pt-BR": "alternativa-channel-blocker", "de": "channel-blocker-alternative"},
    "block-youtube-channel-from-search": {"ru": "kak-ubrat-kanal-iz-poiska-youtube", "es": "bloquear-canal-youtube-busqueda", "pt-BR": "bloquear-canal-youtube-pesquisa", "de": "youtube-kanal-in-der-suche-blockieren"},
    "block-youtube-videos-by-keyword": {"ru": "kak-zablokirovat-video-po-slovam-youtube", "es": "bloquear-videos-youtube-por-palabras-clave", "pt-BR": "bloquear-videos-youtube-por-palavras-chave", "de": "youtube-videos-nach-stichwoertern-blockieren"},
}


for slug, translations in TRANSLATIONS.items():
    PAIRS[slug] = {loc: fields[0] for loc, fields in translations.items()}


def family(p):
    """Every language version of page p, as {lang: slug}, English first."""
    for en, tr in PAIRS.items():
        if (p["loc"] == "en" and p["slug"] == en) or tr.get(p["loc"]) == p["slug"]:
            return {"en": en, **tr}
    return {p["loc"]: p["slug"]}


def link(p, loc):
    """Relative link from page p to its version in loc."""
    return "../" * p["depth"] + LANG_DIR[loc] + family(p)[loc] + "/"

GUIDE_DATE = "2026-12-16"
REVIEW_DATE = "2027-01-02"

PAGES = [
    {
        "slug": "hide-youtube-shorts", "loc": "en", "depth": 1, "modified": V05_UPDATED,
        "title": "How to hide YouTube Shorts on desktop in Chrome",
        "h1": "How to hide YouTube Shorts on desktop",
        "desc": "YouTube has no switch to turn Shorts off. What the built-in options do, a uBlock Origin filter, and a free extension that removes Shorts from home, search, subscriptions and channels.",
        "body": f"""
<p class="lead"><b>Short answer:</b> YouTube has no setting that turns Shorts off on a computer. "Not interested" hides a Shorts shelf for a while, then it comes back. To remove Shorts for good you need a content filter or an extension.</p>

<h2>What YouTube lets you do</h2>
<ul>
<li>On the home page, the Shorts shelf has a menu with "Not interested". YouTube hides that shelf for a while; it returns later.</li>
<li>Pausing watch history empties the home page, Shorts shelf included. You lose the whole home feed, and Shorts still appear in search and on channel pages.</li>
<li>There is no setting for Shorts in search results, the subscriptions feed or the sidebar.</li>
</ul>

<h2>Option 1: a uBlock Origin filter</h2>
<p>In Firefox, open the uBlock Origin dashboard, go to <i>My filters</i> and paste:</p>
<pre>{html.escape(UBLOCK)}</pre>
<p>Chrome stopped running uBlock Origin in 2025. Its Chrome version, uBlock Origin Lite, also takes custom element-hiding filters, but where you paste them depends on the version, and these rules haven't been tested in it.</p>
<p>These rules match YouTube's layout as of November 2026. When YouTube renames these page elements, filters stop working without telling you, and you have to update them yourself.</p>

<h2>Option 2: an extension</h2>
<p><a href="../">Errand</a> hides Shorts on the home page, in search, in subscriptions, on channel pages and in the sidebar. Links to Shorts open as normal videos with regular controls and no endless scrolling to the next one. You can also block them completely. If YouTube keeps bouncing a Short back to its player, Errand stops pulling you out of that player in that tab, and the icon shows "!". In a new tab, Errand pulls you out of it again. Playables, YouTube's games, are hidden on the home page and in the sidebar too. On home, search, subscriptions, channel and video pages it checks that no Shorts slipped through. If some did, its icon shows "!".</p>
<p>If Shorts are all you want gone, pick "Just hide Shorts" when you install. The feed, recommendations, comments and the end screen stay the way YouTube shows them.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Add to Chrome</a></p>
<p>Other extensions that hide Shorts: Unhook, UnTrap, Remove YouTube Suggestions, Control Panel for YouTube. See the <a href="../alternatives/">comparison</a>. The end of a video has its own guide: <a href="../hide-youtube-end-screen/">how to hide the YouTube end screen</a>.</p>

<h2>Where Shorts show up</h2>
<ul>
<li>the shelf on the home page</li>
<li>the "Shorts" tab on channel pages</li>
<li>the left sidebar</li>
<li>links shared from phones, which open the vertical Shorts player</li>
</ul>

<h2 id="search">Shorts in search results</h2>
<p>Search mixes a Shorts grid in with the videos and adds a "Shorts" filter chip above them. YouTube has no setting for either. Errand hides the grid, single Shorts in the results and the chip.</p>

<h2 id="subscriptions">Shorts in the subscriptions feed</h2>
<p>The subscriptions feed shows a Shorts shelf from the channels you follow, and YouTube has no setting to turn it off. Errand hides that shelf and single Shorts in the feed.</p>
""",
        "faq": [
            ("Can I watch a Short as a normal video?", "Yes. In the address, replace /shorts/ with /watch?v= and keep the video ID. With default settings Errand does this for you."),
            ("Does hiding Shorts change what YouTube recommends?", "Not directly. Hiding only stops Shorts from being shown to you; YouTube's recommendations are unchanged."),
            ("Does this work in the YouTube app on my phone?", "No. Extensions can't change the YouTube app, and Errand works only in browsers on a computer for now."),
        ],
    },
    {
        "slug": "youtube-without-recommendations", "loc": "en", "depth": 1,
        "title": "How to use YouTube without recommendations or autoplay",
        "h1": "How to use YouTube without recommendations",
        "desc": "Two ways to stop YouTube recommendations on desktop: pause watch history, or hide the recommendation column, end screen and autoplay with a free extension.",
        "body": f"""
<p class="lead">Pause watch history and YouTube stops filling the home page with recommendations, but video pages still show them. To remove the column next to every video and the end screen, use an extension.</p>

<h2>Built in: pause watch history</h2>
<p>Open <a href="https://www.youtube.com/feed/history">youtube.com/feed/history</a> and pause watch history. With history off, the home page no longer shows a recommended feed. The cost: you lose your history, and recommendations stay next to every video and at the end of it.</p>

<h2>Built in: the autoplay switch</h2>
<p>The switch at the bottom of the player turns autoplay off. YouTube remembers it per browser, and the end-of-video suggestions still appear.</p>

<h2>With an extension</h2>
<p><a href="../">Errand</a> removes the recommendation column on video pages, the end screen and end cards, Mix tiles and the "Next" button, and keeps autoplay off outside playlists and Mixes. The home page asks "What are you here for?" instead of showing a feed. If you need recommendations, "Show recommendations" brings them back after 10 seconds. Strict mode removes that button during the hours you pick. More on the end of a video: <a href="../hide-youtube-end-screen/">how to hide the YouTube end screen</a>.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Add to Chrome</a></p>
""",
        "faq": [
            ("Will YouTube still learn from what I watch?", "Yes. An extension only changes what the page shows you; YouTube's own history and recommendations work as before unless you pause watch history."),
            ("Can I still see recommendations sometimes?", "Yes. In Errand, \"Show recommendations\" on a video page reveals the column after a 10-second wait."),
            ("Does it hide comments too?", "With the default look, comments sit behind a \"Show comments\" button. Untick \"Hide comments\" in the menu to show them right away."),
        ],
    },
    {
        "slug": "alternatives", "loc": "en", "depth": 1,
        "title": "Unhook alternatives: YouTube distraction blockers compared",
        "h1": "Unhook, UnTrap, Remove YouTube Suggestions and others compared",
        "desc": "Free and paid extensions that hide YouTube Shorts and recommendations, compared by price, source code, browsers and last update, including Unhook, UnTrap, One Last Video and Errand.",
        "modified": REVIEW_DATE,
        "body": f"""
<p class="lead">Most of these hide Shorts and recommendations. They differ in price, whether you can read the code, which browsers they run in, and the one thing each does best. If another one fits you better, use it.</p>
<div class="table">
<table>
<thead><tr><th>Extension</th><th>Price</th><th>Source code</th><th>Browsers</th><th>Last update</th><th>Best at</th></tr></thead>
<tbody>
<tr><td><a href="../">Errand</a></td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome, Firefox</td><td>December 8, 2026 (0.5.0 Chrome), December 29, 2026 (0.5.0 Firefox)</td><td>Both ends of a visit: asks what you came for instead of the home feed, hides Shorts and recommendations, and offers to close the tab when the video ends. Shows "!" if a checked part breaks after a YouTube change</td></tr>
<tr><td>One Last Video</td><td>Free</td><td>Not published on store page</td><td>Chrome</td><td>November 2026 (0.3.2)</td><td>Opt-in stop on a single video: a "Stop after this video" button hides recommendations and prompts to close the tab when it ends</td></tr>
<tr><td>Unhook</td><td>Free</td><td>Closed</td><td>Chrome, Firefox, Edge</td><td>March 2026 (Chrome), April 2026 (Firefox)</td><td>Simple on/off switches for many page parts</td></tr>
<tr><td>UnTrap</td><td>Free core features, paid upgrade</td><td>Closed</td><td>Chrome, Firefox, Edge, Safari (also iPhone and iPad)</td><td>October 2026</td><td>A very long list of settings, content filters, AI video summaries</td></tr>
<tr><td>Remove YouTube Suggestions</td><td>Free core features, premium for a few dollars a month</td><td>Open, MPL-2.0</td><td>Chrome, Firefox</td><td>October 2026</td><td>Many options, including a schedule and a 10-second timer before settings change</td></tr>
<tr><td>BlockTube</td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome, Firefox</td><td>February 2026</td><td>Blocking specific channels and keywords. <a href="../blocktube-alternative/">Moving a BlockTube list to Shoo</a></td></tr>
<tr><td><a href="../shoo/">Shoo</a>, same maker as Errand</td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome, Firefox</td><td>December 17, 2026 (0.3.0 Chrome), December 29, 2026 (0.3.0 Firefox)</td><td>Hiding selected channels, comments by those authors or words, skipping listed channels in the Shorts feed, and hiding videos by title words. Imports BlockTube and Channel Blocker lists</td></tr>
<tr><td>Control Panel for YouTube</td><td>Free in Chrome, Firefox and Edge</td><td>Published on GitHub</td><td>Chrome, Firefox, Edge, Safari</td><td>October 2026</td><td>Fine-grained layout tweaks</td></tr>
</tbody>
</table>
</div>
<p class="small">As of November 3, 2026, from each extension's own site and store pages: <a href="https://unhook.app/">unhook.app</a>, <a href="https://untrap.app/">untrap.app</a>, <a href="https://lawrencehook.com/rys/premium/">Remove YouTube Suggestions premium</a>, <a href="https://github.com/amitbl/blocktube">BlockTube on GitHub</a>, <a href="https://soitis.dev/control-panel-for-youtube">soitis.dev</a>, and their Chrome Web Store and Firefox Add-ons pages. I checked Errand, Shoo and <a href="https://chromewebstore.google.com/detail/one-last-video/bhjhlpmlkkjcndnnofhljhmlonienghj">One Last Video</a> in the Chrome Web Store on December 26, 2026. Prices and features change; <a href="https://github.com/SomeStay07/errand-for-youtube/issues">tell me</a> if something here is out of date.</p>

<h2>Ending after one video</h2>
<p>If your main problem is opening YouTube for one lecture or tutorial and still watching 40 minutes later, the tools behave differently at the end of a video:</p>
<ul>
<li><strong>YouTube Autoplay off:</strong> stops the next video from starting, but leaves the end screen, end cards, sidebar recommendations and home feed visible.</li>
<li><strong>Unhook:</strong> hides feeds, Shorts and end cards well, but does not ask why you opened YouTube or prompt you to close the tab when the video finishes.</li>
<li><strong>One Last Video:</strong> lets you keep regular YouTube until you press "Stop after this video" on a watch page; then it hides recommendations and shows a close-tab prompt at the end.</li>
<li><strong>Errand:</strong> frames both ends by default. Home asks "What are you here for?" instead of showing the feed (or opens Subscriptions), and Shorts and recommendations stay hidden. When a video outside a playlist or Mix finishes, Errand asks "Got what you came for?" with a Close tab button. See the walkthrough: <a href="../stop-youtube-after-one-video/">how to stop watching YouTube after one video</a>.</li>
</ul>

<h2>When to pick something else</h2>
<ul>
<li>You want to block particular channels or words: <a href="../shoo/">Shoo for YouTube</a>, which I also make. It hides the channels and title words you pick, hides comments by channel or word, skips listed channels in the Shorts feed, and imports BlockTube and Channel Blocker lists. BlockTube works in Chrome and Firefox and also has full regex, single-video, video-length and JavaScript filters.</li>
<li>You want to keep the regular home feed and Shorts and only mark occasional videos as your last: One Last Video.</li>
<li>You watch in Safari on an iPhone or iPad: UnTrap or Control Panel for YouTube. Neither changes the YouTube app itself.</li>
<li>You want every possible switch: Control Panel for YouTube, UnTrap or Remove YouTube Suggestions.</li>
</ul>

<h2>Coming from Unhook</h2>
<p>Most of Unhook's main switches have a match in Errand: the home feed, recommendations, Shorts, comments, the end screen and end cards, Mixes, live chat, the bell and autoplay. Errand starts from three presets instead of a list of switches. The default one hides the home feed, recommendations, comments and the end screen, stops autoplay, and keeps search and your subscriptions. "Subscriptions first" does the same but opens your subscriptions in place of home. "Just hide Shorts" leaves all of that as YouTube has it. The menu lets you change single parts later. Unhook can also hide things Errand doesn't touch, such as the video description or the top header. Settings don't carry over, so turn Unhook off while you try Errand.</p>

<p class="cta"><a class="button primary" href="{STORE['chrome']}">Add Errand to Chrome</a></p>

<h2>Why Errand exists</h2>
<p>Of about 4,000 Firefox Add-ons reviews of extensions like these, 545 gave one or two stars, and 55% of those said the extension stopped working after a YouTube change. If Errand notices that, its icon shows "!" and the menu says what stopped working. It checks home, search, subscriptions, channel and video pages for Shorts that slipped through. On home, search and video pages it also looks for six parts it hides or changes: the home feed, search results, recommendations, comments, the autoplay button and the end screen. It skips any of these you've left as YouTube shows them. Each breakage I learn about goes on the <a href="../breakage/">Known breakages and fixes</a> page with the dates it was found, fixed and live in the Chrome Web Store. Errand doesn't block requests or touch ads, so it's unlikely to set off YouTube's ad-blocker warning.</p>
""",
        "faq": [
            ("Is Errand free?", "Yes, and its code is open under GPL-3.0."),
            ("When was Unhook last updated?", "As of November 3, 2026: March 22, 2026 in the Chrome Web Store and April 9, 2026 on Firefox Add-ons."),
            ("Which of these are open source?", "Errand and Shoo (same maker, both GPL-3.0), Remove YouTube Suggestions (MPL-2.0) and BlockTube (GPL-3.0). Unhook and UnTrap are closed source. Control Panel for YouTube publishes its code on GitHub."),
            ("Does Errand block ads?", "No. Use uBlock Origin for ads (in Chrome, uBlock Origin Lite)."),
        ],
    },
    {
        "slug": "hide-youtube-end-screen", "loc": "en", "depth": 1,
        "title": "How to hide the YouTube end screen and end cards",
        "h1": "How to hide the YouTube end screen",
        "desc": "What the autoplay switch leaves at the end of a video, a uBlock Origin filter for the end screen and end cards, and a free extension that hides them.",
        "body": f"""
<p class="lead">Turning autoplay off stops the next video from starting, but the end screen, its tiles and the wall of suggested videos still show up. To hide them you need a content filter or an extension.</p>

<h2>What shows up at the end of a video</h2>
<ul>
<li>The end screen: tiles with videos, playlists or a subscribe button that the creator puts over the last 5 to 20 seconds. YouTube calls these tiles end screen elements; most people say end cards.</li>
<li>The video wall: a grid of suggested videos that covers the player once the video stops.</li>
<li>In fullscreen, the "More videos" grid with suggestions that slides up over the picture.</li>
</ul>

<h2>What YouTube lets you do</h2>
<p>The autoplay switch at the bottom of the player stops the next video. It doesn't touch the end screen or the video wall. Creators decide whether a video has an end screen at all, so on some videos you won't see one.</p>

<h2>Option 1: a uBlock Origin filter</h2>
<p>In Firefox, open the uBlock Origin dashboard, go to <i>My filters</i> and paste:</p>
<pre>{html.escape(UBLOCK_END)}</pre>
<p>Chrome stopped running uBlock Origin in 2025. Its Chrome version, uBlock Origin Lite, also takes custom element-hiding filters, but where you paste them depends on the version, and these rules haven't been tested in it.</p>
<p>These rules match YouTube's player as of November 2026. When YouTube renames these parts of the player, the filter stops working without telling you.</p>

<h2>Option 2: an extension</h2>
<p><a href="../">Errand</a> hides the end screen, end cards, the video wall and the fullscreen "More videos" grid, and keeps autoplay off outside playlists and Mixes. When your video ends, it asks "Got what you came for?" and offers to close the tab. If YouTube changes the player and Errand can't find the end screen any more, its icon shows "!".</p>
<p>If you picked "Just hide Shorts" on install, the end screen stays as YouTube shows it. Turn on "Hide end screen and end cards" in Errand's menu to hide it.</p>
<p>More guides: <a href="../hide-youtube-shorts/">how to hide YouTube Shorts on desktop</a>, <a href="../alternatives/">Unhook and other extensions compared</a>.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Add to Chrome</a></p>
""",
        "faq": [
            ("Does turning off autoplay hide the end screen?", "No. It only stops the next video from starting. The end screen tiles and the video wall still appear."),
            ("Why do some videos have no end screen?", "Creators add end screens themselves, and not every video has one."),
            ("Do playlists still play with the end screen hidden?", "Yes. Errand hides the suggestions, and a playlist or Mix moves on to its next video as usual."),
        ],
    },
    {
        "slug": "kak-ubrat-shorts-youtube", "loc": "ru", "depth": 2, "modified": V05_UPDATED,
        "title": "Как убрать Shorts на YouTube на компьютере",
        "h1": "Как убрать Shorts на YouTube на компьютере",
        "desc": "Выключить Shorts в настройках YouTube нельзя. Что дают встроенные кнопки, фильтр для uBlock Origin и бесплатное расширение, которое убирает шортсы с главной, из поиска, подписок и каналов.",
        "body": f"""
<p class="lead"><b>Коротко:</b> в настройках YouTube нет переключателя, который выключает Shorts. Пункт "Не интересует" прячет полку с шортсами на время, потом она возвращается. Чтобы убрать их насовсем, нужен фильтр или расширение.</p>

<h2>Что умеет сам YouTube</h2>
<ul>
<li>У полки Shorts на главной есть меню с пунктом "Не интересует". Полка пропадает на время и потом появляется снова.</li>
<li>Если приостановить историю просмотра, главная станет пустой вместе с полкой Shorts. Но пропадёт вся лента, и шортсы всё равно останутся в поиске и на каналах.</li>
<li>Для Shorts в поиске, подписках и боковом меню настроек нет.</li>
</ul>

<h2>Способ 1: фильтр для uBlock Origin</h2>
<p>В Firefox откройте панель uBlock Origin, вкладку "Мои фильтры", и вставьте:</p>
<pre>{html.escape(UBLOCK)}</pre>
<p>В Chrome uBlock Origin не работает с 2025 года. Его версия для Chrome, uBlock Origin Lite, тоже принимает свои фильтры для скрытия элементов, но место для них зависит от версии, и эти правила в нём пока не проверены.</p>
<p>Правила подходят к вёрстке YouTube на ноябрь 2026 года. Когда YouTube переименует эти элементы, фильтр перестанет работать без предупреждения, и обновлять его придётся самим.</p>

<h2>Способ 2: расширение</h2>
<p><a href="../">Errand</a> убирает Shorts с главной, из поиска, подписок, страниц каналов и меню. Ссылки на шортсы открываются как обычные видео с перемоткой и без бесконечной прокрутки, или не открываются вовсе, как настроите. Если YouTube раз за разом возвращает шортс в вертикальный плеер, Errand больше не уводит из этого плеера в этой вкладке. На значке при этом появляется "!". В новой вкладке Errand снова уводит из вертикального плеера. Игры YouTube (Playables) тоже скрыты на главной и в боковом меню. На главной, в поиске, подписках, на каналах и страницах видео расширение проверяет, не проскочили ли шортсы. Если проскочили, на значке появится "!".</p>
<p>Если мешают только шортсы, при установке выберите "Просто убрать Shorts". Лента, рекомендации, комментарии и конечная заставка останутся такими, как их показывает YouTube.</p>
<p>Ещё инструкции: <a href="../kak-ubrat-konechnuyu-zastavku-youtube/">как убрать конечную заставку YouTube</a>, <a href="../../alternatives/">сравнение с Unhook и другими (на английском)</a>.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Установить в Chrome</a></p>

<h2>В Яндекс Браузере</h2>
<p>Яндекс Браузер ставит расширения из Chrome Web Store: откройте страницу Errand в магазине и нажмите "Установить".</p>
""",
        "faq": [
            ("Можно смотреть шортс как обычное видео?", "Да. В адресе замените /shorts/ на /watch?v= и оставьте номер видео. С настройками по умолчанию Errand делает это сам."),
            ("Это работает в приложении YouTube на телефоне?", "Нет. Приложение YouTube расширения не меняют. Errand пока работает только в браузерах на компьютере."),
        ],
    },
    {
        "slug": "youtube-bez-rekomendaciy", "loc": "ru", "depth": 2,
        "title": "YouTube без рекомендаций и автовоспроизведения",
        "h1": "YouTube без рекомендаций и автовоспроизведения",
        "desc": "Как убрать рекомендации YouTube на компьютере: история просмотра, переключатель автовоспроизведения и бесплатное расширение, которое прячет колонку и конечную заставку.",
        "body": f"""
<p class="lead">Если приостановить историю просмотра, главная перестанет заполняться рекомендациями, но рядом с каждым видео они останутся. Чтобы убрать колонку рекомендаций и конечную заставку, нужно расширение.</p>

<h2>Встроенный способ: история просмотра</h2>
<p>Откройте <a href="https://www.youtube.com/feed/history">youtube.com/feed/history</a> и приостановите историю. Главная станет пустой. Цена: истории больше нет, и рекомендации рядом с видео и в конце никуда не денутся.</p>

<h2>Переключатель автовоспроизведения</h2>
<p>Переключатель внизу плеера выключает автовоспроизведение в этом браузере. Подборка видео в конце ролика всё равно появляется.</p>

<h2>Расширение</h2>
<p><a href="../">Errand</a> убирает колонку рекомендаций, конечную заставку, карточки миксов и кнопку "Следующее видео" и держит автовоспроизведение выключенным везде, кроме плейлистов и миксов. Вместо ленты главная спрашивает "Что ищете?". Если рекомендации нужны, кнопка "Показать рекомендации" откроет их через 10 секунд. Строгий режим убирает и эту кнопку в выбранные часы. Подробнее про конец видео: <a href="../kak-ubrat-konechnuyu-zastavku-youtube/">как убрать конечную заставку YouTube</a>.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Установить в Chrome</a></p>
""",
        "faq": [
            ("YouTube продолжит учитывать, что я смотрю?", "Да. Расширение меняет только то, что показывает страница. История и рекомендации YouTube работают как раньше, если не приостановить историю."),
            ("Можно иногда посмотреть рекомендации?", "Да. Кнопка \"Показать рекомендации\" на странице видео открывает их через 10 секунд."),
        ],
    },
    {
        "slug": "kak-ubrat-konechnuyu-zastavku-youtube", "loc": "ru", "depth": 2,
        "title": "Как убрать конечную заставку на YouTube",
        "h1": "Как убрать конечную заставку на YouTube",
        "desc": "Что остаётся в конце видео, если выключить автовоспроизведение, фильтр для uBlock Origin и бесплатное расширение, которое прячет конечную заставку.",
        "body": f"""
<p class="lead">Если выключить автовоспроизведение, следующее видео не начнётся, но конечная заставка и стена рекомендованных видео всё равно появятся. Чтобы их убрать, нужен фильтр или расширение.</p>

<h2>Что появляется в конце видео</h2>
<ul>
<li>Конечная заставка: плитки с видео, плейлистами или кнопкой подписки, которые автор ставит на последние 5-20 секунд ролика.</li>
<li>Стена видео: сетка рекомендаций, которая закрывает плеер, когда ролик остановился.</li>
<li>В полноэкранном режиме сетка с другими видео, которая выезжает поверх картинки.</li>
</ul>

<h2>Что умеет сам YouTube</h2>
<p>Переключатель автовоспроизведения внизу плеера останавливает следующее видео. Заставку и стену видео он не трогает. Ставить ли заставку, решает автор ролика, поэтому на части видео её нет.</p>

<h2>Способ 1: фильтр для uBlock Origin</h2>
<p>В Firefox откройте панель uBlock Origin, вкладку "Мои фильтры", и вставьте:</p>
<pre>{html.escape(UBLOCK_END)}</pre>
<p>В Chrome uBlock Origin не работает с 2025 года. Его версия для Chrome, uBlock Origin Lite, тоже принимает свои фильтры для скрытия элементов, но место для них зависит от версии, и эти правила в нём пока не проверены.</p>
<p>Правила подходят к плееру YouTube на ноябрь 2026 года. Когда YouTube переименует эти части плеера, фильтр перестанет работать без предупреждения.</p>

<h2>Способ 2: расширение</h2>
<p><a href="../">Errand</a> прячет конечную заставку, стену видео и сетку в полноэкранном режиме и держит автовоспроизведение выключенным везде, кроме плейлистов и миксов. Когда видео закончится, он спросит, нашли ли вы, что искали, и предложит закрыть вкладку. Если YouTube поменяет плеер и Errand перестанет находить заставку, на его значке появится "!".</p>
<p>Если при установке вы выбрали "Просто убрать Shorts", заставка остаётся такой, как её показывает YouTube. Чтобы её спрятать, включите в меню Errand "Скрывать конечную заставку".</p>
<p>Ещё инструкции: <a href="../kak-ubrat-shorts-youtube/">как убрать Shorts на YouTube</a>, <a href="../../alternatives/">сравнение с Unhook и другими (на английском)</a>.</p>
<p class="cta"><a class="button primary" href="{STORE['chrome']}">Установить в Chrome</a></p>
""",
        "faq": [
            ("Если выключить автовоспроизведение, заставка пропадёт?", "Нет. Следующее видео не начнётся, но плитки заставки и стена видео всё равно появятся."),
            ("Почему на некоторых видео заставки нет?", "Заставку добавляет автор ролика, и есть она не на каждом видео."),
            ("Плейлисты играют дальше, если заставка скрыта?", "Да. Errand прячет рекомендации, и плейлист или микс переходит к следующему видео как обычно."),
        ],
    },
    {
        "slug": "shoo", "loc": "en", "depth": 1, "product": "shoo", "og_type": "website", "modified": REVIEW_DATE,
        "title": "Free YouTube channel blocker for Chrome and Firefox: Shoo for YouTube",
        "h1": "Block a YouTube channel in one click",
        "desc": "Free, open-source Chrome and Firefox extension: block YouTube channels, title words and comments, skip their Shorts, and import BlockTube or Channel Blocker lists.",
        "ld": shoo_app("en"),
        "body": f"""
<p class="lead">Shoo for YouTube is a free, open-source Chrome and Firefox extension that blocks the YouTube channels and title keywords you pick in search results and next to the player, hides their comments under videos, and skips their Shorts in the Shorts feed. You press "Not interested" or "Don't recommend channel", and the same creator still turns up in search. With Shoo you hover a video or a comment, press ⊘, and their videos and comments leave the page at once.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>
<p class="small">Check your version at <code>chrome://extensions</code> (Chrome) or <code>about:addons</code> (Firefox). Keyword timers, filtering comments by word and the button inside the Shorts feed require Shoo 0.3.0 or later.</p>
<p class="small">Free and open source (GPL-3.0), no account needed. Shoo makes no network requests and never rewrites YouTube's data.</p>
{shot("en", 1, "YouTube search results with Shoo's ⊘ button next to a channel name", lazy=False)}

<h2>Block a channel from a video, comment or Short</h2>
<p>In search results and next to the player, ⊘ appears when you hover a video. Press it and that video's slot says "Shoo hid videos from" and the channel's name, with Undo in case you picked the wrong one. The channel's other videos disappear with no gap and no "blocked" sign. On a video page, "Hide this channel's videos" sits next to the channel name under the video while the video keeps playing.</p>
<p>Under videos, Shoo hides comments from channels on your list whose @handle it knows (a top-level comment hides the whole thread; a reply hides only that reply) and puts a ⊘ button on every comment on hover. In the Words section you can also opt in to hide comments that contain words from your list.</p>
<p>In the Shorts feed, Shoo skips Shorts from listed channels whose @handle it knows by pressing YouTube's own Next button. You can also click ⊘ right next to the @handle on a Short to block the channel and skip it with Undo, and open Shoo's popup on Shorts to bring back any channel skipped in that session. A Short you opened yourself from a link or thumbnail is never skipped, and after 3 skips in a row Shoo stops skipping until you pass an unlisted channel or open Shorts again. You may see and hear a Short for a moment before it skips.</p>
<p>A collab video is hidden if any of the names it shows is on your list. Its ⊘ button asks which one you want to hide.</p>
<p><a href="../block-youtube-channel-from-search/">How to block a YouTube channel from search results on desktop</a></p>
{shot("en", 2, "Search results after Shoo hid a channel, with Undo in its place")}

<h2>Hide videos by words in the title, spoiler timers and exceptions</h2>
<p>Add a word or a short phrase to your list, and videos, playlist cards and mix cards with it in the title are hidden, whoever posted them (plus comments under videos if you turn on the checkbox in the Words section; not the Shorts feed). Case doesn't matter. A word also hides longer words with the same start ("alpha" hides "alphas"), while words of 3 letters or fewer match whole words only ("AI" hides "AI tools", not "air").</p>
<p>Avoiding spoilers for a new show, game or match? Pick "For 7 days" or "For 30 days" next to any word on the list page. Once the date passes, Shoo removes it automatically and shows a quiet notice with Undo when you next open your list.</p>
<p>Open "Whole words, * and a title check" on the list page for finer control: put quotes around a word to match it whole only (<code>"news"</code> won't hide "newsletter"), put <code>*</code> at the start or end (<code>*ball</code> hides "football"), or paste any title into "Check a title" to see which rule catches it.</p>
<p>To keep chosen channels visible even when a keyword matches, such as channels you subscribe to, add them to "Words don't hide these channels", or click "Don't hide … by words" on a dimmed card.</p>
<p><a href="../block-youtube-videos-by-keyword/">How to block YouTube videos with certain words in the title</a></p>
{shot("en", 5, "Shoo's list page with hidden channels, title words and exceptions")}

<h2>Guides</h2>
<p class="guides"><a href="../hide-youtube-spoilers/">Avoid spoilers for a week</a> <a href="../hide-youtube-comments-by-keyword/">Filter comments by keyword</a> <a href="../skip-shorts-by-channel/">Skip Shorts from one channel</a></p>

<h2>Moving from BlockTube or Channel Blocker</h2>
<p>Shoo's welcome page starts with an import box: drop a BlockTube backup (<code>blocktube_backup.json</code>) or a Channel Blocker <code>.save</code> file, or paste channel links, @handles, IDs or names. Shoo imports channels, plain title words, simple BlockTube patterns (converted to quotes or <code>*</code>) and Channel Blocker exclusions (into "Words don't hide these channels"), and reports anything it skipped (complex regex, single videos, comment word filters, JavaScript filters).</p>
<p>Export your list from the old extension before you remove it. Removing an extension deletes its list. For a channel imported by name alone, open its YouTube page and click "This is the channel" so Shoo saves its @handle for comments and Shorts too.</p>
<p><a href="../blocktube-alternative/">What moves over from BlockTube, and what stays behind</a> · <a href="../channel-blocker-alternative/">Moving from Channel Blocker</a></p>
{shot("en", 3, "Shoo's welcome page with the import box and the result of a BlockTube import")}

<h2>Side by side: Shoo vs BlockTube vs Channel Blocker</h2>
<div class="table">
<table>
<thead><tr><th>Feature</th><th>Shoo for YouTube (0.3.0)</th><th>BlockTube</th><th>Channel Blocker</th></tr></thead>
<tbody>
<tr><td>Price &amp; license</td><td>Free, open source (GPL-3.0)</td><td>Free, open source (GPL-3.0)</td><td>Free, open source (BSD-3-Clause)</td></tr>
<tr><td>One-click hide button</td><td>⊘ on videos, comments &amp; Shorts</td><td>Menu item on videos</td><td>Button on videos &amp; comments</td></tr>
<tr><td>Title keywords &amp; spoiler timers</td><td>Words, quotes (<code>"word"</code>), edge <code>*</code>, title check, 7/30-day auto-expiry</td><td>Words &amp; full regex</td><td>Regex</td></tr>
<tr><td>Channel exceptions for words</td><td>Yes ("Words don't hide these channels")</td><td>No</td><td>Yes (Excluded Channels)</td></tr>
<tr><td>Comments under videos</td><td>By channel (@handle), optional words + ⊘ on comments</td><td>By author &amp; text</td><td>By author &amp; text</td></tr>
<tr><td>Shorts feed</td><td>Skips listed channels via Next button, ⊘ on Shorts &amp; skipped list</td><td>Hides in data feed</td><td>Hides cards</td></tr>
<tr><td>Import <code>blocktube_backup.json</code> &amp; <code>.save</code></td><td>Both built in + fast @handle linking</td><td>BlockTube JSON only</td><td>Channel Blocker <code>.save</code> only</td></tr>
<tr><td>Network requests / data rewrite</td><td>None (DOM-only)</td><td>Rewrites YouTube data</td><td>DOM + observer</td></tr>
<tr><td>Breakage self-check ("!")</td><td>Yes (cards, comments &amp; public breakage log)</td><td>No</td><td>No</td></tr>
</tbody>
</table>
</div>

<h2>See what's hidden, and undo it</h2>
<p>Shoo's menu shows how many channels and words are on your list. "Show hidden on this page" brings hidden videos and comments back, dimmed. Each shows why it was hidden (a channel or a word) and a button to take it off your list or exempt that channel from words. On the next page they're hidden again. If Shoo hid every result of a search, it says so in their place and offers "Show them".</p>
<p>The list page has a search field, Undo on every row, and words you can edit in place. Export gives you one file you can import again.</p>
{shot("en", 4, "Shoo's menu with Show hidden on this page and dimmed videos with their reasons")}

<h2>If YouTube changes something, you'll know</h2>
<p>Channel blockers break when YouTube changes its pages, and their reviews say "still shows up". Shoo watches for two signs where it hides videos and comments. One: video cards or comments stop showing who posted them. Two: a channel from your list stays on screen for several seconds. When it sees either, Shoo's icon shows "!" and its menu says where.</p>
<p>YouTube's ad-blocker warning usually appears when an extension blocks network requests or rewrites the data YouTube sends. Shoo does neither: it hides cards and comments on the page, adds its own ⊘ button, and presses YouTube's own Next button in the Shorts feed.</p>

<h2>What Shoo doesn't do yet</h2>
<ul>
<li>Home and Subscriptions use the same video cards. ⊘ sits under the channel avatar, after the channel name, or under the text (including collabs and premieres), off the thumbnail. Home hasn't been hand-tested while signed in yet, so Shoo promises search results, videos next to the player, comments under videos and the Shorts feed.</li>
<li>Playlists and mixes you open stay as they are, on the playlist page and next to the player. Playlist and mix cards in search and next to the player hide by channel and title keywords.</li>
<li>Comments are hidden under videos only (not under Shorts, in posts or in live chat): by listed channel @handle, and optionally by your word list if you turn on the checkbox in Words. Words don't skip Shorts.</li>
<li>In the row of Shorts in search, cards don't say who posted them, so only your words work there.</li>
<li>A creator's own channel page still shows their videos: you went there on purpose.</li>
<li>Next to the player YouTube shows only names. There Shoo may also hide another channel with the same name, and it misses a renamed channel until it sees one of its videos in search.</li>
<li>It doesn't detect AI videos. YouTube marks them only on the video page, so Shoo has nothing to go on in search. If AI slop is why you're here, hide each slop channel you run into with one click.</li>
<li>It works on youtube.com in desktop Chrome and Firefox. Not on a phone, a TV or in the YouTube app.</li>
<li>It doesn't block ads. Use uBlock Origin (or uBlock Origin Lite in Chrome) for that.</li>
<li>There's no password. Anyone at this computer can open the list and change it.</li>
</ul>

<h2>Privacy</h2>
<p>Your list stays in your browser on your device. Shoo makes no network requests, and there's no AI in it. "Report a problem" in the menu opens a Google Form you fill in yourself. Its link carries Shoo's version, your browser with its version and language, the page type and where Shoo found a problem. It leaves out your list and page URLs. When you uninstall Shoo, your browser opens a static feedback page on GitHub Pages with no tracking and nothing about you in its address.</p>
<p>Permissions: storage, to keep your list, and access to www.youtube.com, to hide videos and comments, press Next in the Shorts feed, and reload open YouTube tabs when you press the welcome button.</p>
<p><a href="{SHOO_GH}/blob/main/PRIVACY.md">Privacy policy</a></p>
""",
        "footer": f"""Shoo is free and open source under GPL-3.0. Code on GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a><br>Want entire sections (the home feed, all Shorts, recommendations) hidden instead of chosen channels? That's <a href="../">Errand for YouTube</a>, a separate extension I also make.""",
        "faq": [
            ("Why switch to Shoo if BlockTube triggers YouTube's ad-blocker warning?", "YouTube's ad-blocker warning usually fires when an extension blocks network requests or rewrites YouTube's data responses. Shoo makes no network requests and never rewrites YouTube data: it hides cards and comments in the page and imports your blocktube_backup.json directly."),
            ("Can Shoo import a Channel Blocker .save file or a BlockTube backup?", "Yes. Drop either blocktube_backup.json (BlockTube) or a .save file (Channel Blocker) into the import box on Shoo's welcome page or list page. Shoo imports channels, title keywords, simple BlockTube patterns (converted to quotes or *) and Channel Blocker exclusions."),
            ("How do I stop my title keywords from hiding a channel I subscribe to?", "Add that channel to \"Words don't hide these channels\" on Shoo's list page, or open \"Show hidden on this page\" in the menu and click \"Don't hide … by words\" on a dimmed video."),
            ("Does Shoo hide comments and Shorts from blocked channels?", "Yes. Under videos, Shoo hides comments from listed channels whose @handle it knows and adds a ⊘ button to every comment. In the Shorts feed, Shoo skips Shorts from those channels by pressing YouTube's own Next button, while leaving direct Short links alone."),
            ("Does Shoo automatically detect and hide AI slop videos?", "No. YouTube labels AI videos only on the video page, not in search results or feeds. Shoo hides only the channels and title words you add, and lets you hide any slop channel in one click with ⊘."),
            ("What is the difference between Shoo for YouTube and Errand for YouTube?", "Shoo hides only the specific channels, title words, comments and Shorts you put on your list, leaving the rest of YouTube as it is. Errand for YouTube is a separate extension that hides entire sections of YouTube (the home feed, all Shorts, recommendations and comments)."),
        ],
    },
    {
        "slug": "shoo", "loc": "ru", "depth": 2, "product": "shoo", "og_type": "website", "modified": REVIEW_DATE,
        "title": "Как заблокировать канал на YouTube: расширение Shoo",
        "h1": "Заблокировать канал на YouTube в один клик",
        "desc": "Бесплатное расширение для Chrome и Firefox: блокируйте каналы YouTube, слова в названиях и комментарии, пропускайте их Shorts и переносите списки BlockTube и Channel Blocker.",
        "ld": shoo_app("ru"),
        "body": f"""
<p class="lead">У Shoo для YouTube открытый код. Расширение бесплатно и работает в Chrome и Firefox. Оно блокирует выбранные каналы YouTube и слова в названиях в поиске и рядом с плеером, скрывает комментарии этих каналов под видео и пропускает их Shorts в ленте Shorts. Вы просите YouTube не рекомендовать канал, но он снова выходит в поиске. С Shoo достаточно навести курсор на видео или комментарий и нажать ⊘. Ролики и комментарии автора сразу уйдут со страницы.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>
<p class="small">Версию можно проверить на странице <code>chrome://extensions</code> (Chrome) или <code>about:addons</code> (Firefox). Таймеры слов, фильтр комментариев по словам и кнопка в ленте Shorts доступны с версии 0.3.0.</p>
<p class="small">Бесплатно, открытый код (GPL-3.0), аккаунт не нужен. Shoo не отправляет сетевых запросов и не переписывает данные YouTube.</p>
{shot("ru", 1, "Поиск YouTube, рядом с именем канала кнопка Shoo ⊘", lazy=False)}

<h2>Как заблокировать канал в поиске, комментариях и Shorts</h2>
<p>В поиске и рядом с плеером кнопка ⊘ появляется, когда вы наводите курсор на видео. После нажатия на месте этого видео появится строка "Shoo скрыл видео канала" и кнопка "Отменить", а остальные ролики канала исчезнут без пустого места и надписи "заблокировано". На странице видео кнопка "Скрыть видео этого канала" стоит рядом с именем автора, сам ролик продолжает играть.</p>
<p>Под видео Shoo скрывает комментарии каналов из вашего списка, чей @псевдоним известен. Если автор из списка начал ветку, Shoo скрывает её целиком. Если он ответил, исчезает только его ответ. При наведении на комментарий появляется кнопка ⊘. В разделе "Слова" можно дополнительно включить скрытие комментариев с вашими словами.</p>
<p>В ленте Shorts Shoo пропускает ролики скрытых каналов с известным @псевдонимом, нажимая штатную кнопку YouTube "Далее". Прямо на Short рядом с @псевдонимом есть кнопка ⊘. Один клик скрывает канал и перелистывает ролик с кнопкой "Отменить", а в меню Shoo на Shorts видны каналы, пропущенные за этот заход. Short, который вы открыли сами по ссылке или миниатюре, не пропускается никогда, а после трёх пропусков подряд Shoo останавливается до следующего ролика не из списка или нового входа в Shorts. Перед пропуском Short может на мгновение появиться со звуком.</p>
<p>Совместное видео скрывается, если в списке есть хотя бы один из названных на нём авторов. Кнопка ⊘ спросит, кого из них скрыть.</p>
<p><a href="../kak-ubrat-kanal-iz-poiska-youtube/">Как убрать канал YouTube из поиска на компьютере</a></p>
{shot("ru", 2, "Поиск после того, как Shoo скрыл канал, на его месте кнопка Отменить")}

<h2>Слова в названиях, таймер от спойлеров и исключения для любимых каналов</h2>
<p>Добавьте слово или короткую фразу, и видео, карточки плейлистов и миксов с ней в названии пропадут, кто бы их ни выложил (и комментарии под видео, если поставить флажок в разделе "Слова"; на ленту Shorts слова не действуют). Регистр не важен. Слово ловит и более длинные слова с тем же началом ("нейросет" скроет "нейросеть" и "нейросети"), а слова из трёх букв и короче ищутся целиком ("кот" не скроет "котлеты").</p>
<p>Вышел финал сериала, новая игра или матч, и не хочется словить спойлер? Выберите "На 7 дней" или "На 30 дней" рядом со словом на странице списка. Когда срок выйдет, Shoo сам уберёт его и покажет тихую строку с кнопкой "Отменить".</p>
<p>Откройте "Целые слова, * и проверка названия" на странице списка: кавычки ищут слово целиком (<code>"курс"</code> не скроет "экскурсия"), звёздочка <code>*</code> в начале или конце ищет часть слова (<code>*обзор</code> скроет "видеообзор"), а поле "Проверить название" покажет, какое слово из списка скроет конкретный ролик.</p>
<p>Чтобы слова не скрывали ролики любимых авторов, добавьте их в раздел "Слова не скрывают эти каналы" или нажмите "Не скрывать … из-за слов" на бледной карточке.</p>
<p><a href="../kak-zablokirovat-video-po-slovam-youtube/">Как заблокировать видео на YouTube по словам в названии</a></p>
{shot("ru", 5, "Список Shoo: скрытые каналы, слова и исключения")}

<h2>Переезд с BlockTube или Channel Blocker</h2>
<p>Страница приветствия Shoo начинается с поля для импорта: перетащите файл BlockTube (<code>blocktube_backup.json</code>) или Channel Blocker (<code>.save</code>), либо вставьте ссылки, @псевдонимы, ID или имена. Shoo перенесёт каналы, слова, простые шаблоны BlockTube (в кавычки или <code>*</code>) и исключения из Channel Blocker (в "Слова не скрывают эти каналы"), а пропущенное покажет в отчёте.</p>
<p>Выгрузите список из старого расширения до удаления: вместе с расширением пропадает его список. Для канала, перенесённого только по имени, откройте его страницу на YouTube и нажмите "Это тот канал". Shoo запомнит @псевдоним для комментариев и Shorts.</p>
<p><a href="../zamena-blocktube/">Что переносится из BlockTube, а что остаётся</a> · <a href="../zamena-channel-blocker/">Переезд с Channel Blocker</a></p>
{shot("ru", 3, "Страница приветствия Shoo: поле импорта и итог переноса из BlockTube")}

<h2>Сравнение: Shoo, BlockTube и Channel Blocker</h2>
<div class="table">
<table>
<thead><tr><th>Возможность</th><th>Shoo для YouTube (0.3.0)</th><th>BlockTube</th><th>Channel Blocker</th></tr></thead>
<tbody>
<tr><td>Цена и лицензия</td><td>Бесплатно, открытый код (GPL-3.0)</td><td>Бесплатно, открытый код (GPL-3.0)</td><td>Бесплатно, открытый код (BSD-3-Clause)</td></tr>
<tr><td>Скрытие в один клик</td><td>⊘ на видео, комментариях и Shorts</td><td>Пункт меню на видео</td><td>Кнопка на видео и комментариях</td></tr>
<tr><td>Слова и таймер от спойлеров</td><td>Слова, кавычки (<code>"слово"</code>), <code>*</code>, проверка названия, срок 7/30 дней</td><td>Слова и регулярные выражения</td><td>Регулярные выражения</td></tr>
<tr><td>Исключения для слов</td><td>Да ("Слова не скрывают эти каналы")</td><td>Нет</td><td>Да (Excluded Channels)</td></tr>
<tr><td>Комментарии под видео</td><td>По каналу (@псевдоним), опционально по словам + ⊘ на комментариях</td><td>По автору и тексту</td><td>По автору и тексту</td></tr>
<tr><td>Лента Shorts</td><td>Пропуск скрытых каналов кнопкой "Далее", ⊘ на Shorts и список пропущенных</td><td>Фильтрация данных ленты</td><td>Скрытие карточек</td></tr>
<tr><td>Импорт <code>blocktube_backup.json</code> и <code>.save</code></td><td>Оба формата + быстрая привязка @псевдонима</td><td>Только JSON BlockTube</td><td>Только <code>.save</code> Channel Blocker</td></tr>
<tr><td>Сетевые запросы / подмена ответов</td><td>Нет (только DOM страницы)</td><td>Переписывает ответы YouTube</td><td>DOM + наблюдатель</td></tr>
<tr><td>Самопроверка поломки ("!")</td><td>Да (карточки, комментарии и публичный журнал поломок)</td><td>Нет</td><td>Нет</td></tr>
</tbody>
</table>
</div>

<h2>Посмотреть скрытое и вернуть</h2>
<p>В меню Shoo видно, сколько каналов и слов в списке. "Показать скрытое на странице" возвращает скрытые видео и комментарии бледными: на каждом видна причина и кнопка, которая убирает запись из списка или добавляет канал в исключения для слов. На следующей странице всё снова спрятано. Если в поиске скрыты все результаты, Shoo скажет об этом и предложит показать.</p>
<p>На странице списка есть поиск, "Отменить" в каждой строке и правка слов на месте. Весь список сохраняется в один файл.</p>
{shot("ru", 4, "Меню Shoo: Показать скрытое на странице, бледные видео с причиной")}

<h2>Если YouTube что-то поменяет, вы узнаете</h2>
<p>Блокировщики ломаются, когда YouTube меняет страницу. Shoo следит за двумя признаками там, где прячет видео и комментарии: на карточках или у комментариев пропал автор, либо канал из списка виден несколько секунд. Если Shoo заметит это, на значке появится "!", а в меню будет написано, где сломалось.</p>
<p>Предупреждение YouTube про блокировщик рекламы обычно появляется, когда расширение блокирует сетевые запросы или переписывает ответы сервера. Shoo не делает ни того, ни другого: он прячет карточки и комментарии на странице, добавляет кнопку ⊘ и нажимает штатную кнопку "Далее" в ленте Shorts.</p>

<h2>Чего Shoo пока не умеет</h2>
<ul>
<li>Главная и подписки собраны из тех же карточек. Кнопка ⊘ ставится под аватаркой, после имени канала или под текстом карточки (включая совместные видео и премьеры), вне обложки. Главную со входом в аккаунт я пока не проверял руками, поэтому обещаю поиск, колонку рядом с плеером, комментарии под видео и ленту Shorts.</li>
<li>Плейлисты и миксы, которые вы открыли, остаются как есть на странице плейлиста и рядом с плеером. Карточки плейлистов и миксов в поиске и рядом с плеером скрываются по каналу и словам.</li>
<li>Комментарии скрываются только под видео (не под Shorts, не в записях сообщества и не в чатах трансляций): по @псевдониму канала и опционально по словам, если включён флажок в разделе "Слова". На ленту Shorts слова не действуют.</li>
<li>На полке Shorts в поиске автор не указан, там работают только слова.</li>
<li>На странице самого автора его ролики остаются: туда вы пришли сами.</li>
<li>Рядом с плеером YouTube показывает только имена. Там Shoo может заодно скрыть тёзку, а сменившего имя автора пропустит, пока не увидит его видео в поиске.</li>
<li>Ролики, сделанные ИИ, Shoo сам не распознаёт: YouTube помечает их только на странице видео. Каждого такого автора можно скрыть в один клик кнопкой ⊘.</li>
<li>Работает на youtube.com в Chrome и Firefox на компьютере. На телефоне, телевизоре и в приложении YouTube нет.</li>
<li>Рекламу Shoo не блокирует, для этого есть uBlock Origin (в Chrome uBlock Origin Lite).</li>
<li>Пароля нет. Любой за этим компьютером может открыть список и поменять его.</li>
</ul>

<h2>Приватность</h2>
<p>Список хранится в браузере на вашем устройстве. Shoo не отправляет сетевых запросов, ИИ в нём нет. Кнопка "Сообщить о проблеме" открывает форму Google, которую вы заполняете сами: в ссылке передаются версия Shoo, браузер, его версия и язык, тип страницы и место поломки, но не ваш список и не адреса страниц. При удалении Shoo браузер откроет статическую страницу на GitHub Pages без трекеров и без данных о вас в адресе.</p>
<p>Разрешения: хранилище (для списка) и доступ к www.youtube.com (чтобы прятать видео и комментарии, нажимать "Далее" в ленте Shorts и по кнопке перезагружать открытые вкладки YouTube).</p>
<p><a href="{SHOO_GH}/blob/main/PRIVACY.md">Политика конфиденциальности (на английском)</a></p>
""",
        "footer": f"""Shoo бесплатный, код открыт под GPL-3.0. Код на GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a><br>Нужно убрать целые разделы YouTube (главную ленту, все Shorts, рекомендации), а не отдельные каналы? Попробуйте другое расширение того же автора, <a href="../">Errand для YouTube</a>.""",
        "faq": [
            ("Почему стоит попробовать Shoo, если BlockTube вызывает предупреждение YouTube про блокировщик рекламы?", "Предупреждение YouTube обычно срабатывает, когда расширение блокирует сетевые запросы или переписывает данные от YouTube. Shoo не делает ни того, ни другого: он скрывает карточки и комментарии на странице и напрямую читает файл blocktube_backup.json."),
            ("Можно ли перенести список из Channel Blocker (.save) или BlockTube?", "Да. Перетащите blocktube_backup.json или файл .save в поле импорта на странице приветствия или на странице списка Shoo. Переносятся каналы, слова, простые шаблоны BlockTube (в кавычки или *) и исключения из Channel Blocker."),
            ("Как сделать, чтобы слова в названиях не скрывали любимый канал?", "Добавьте канал в раздел \"Слова не скрывают эти каналы\" на странице списка или нажмите \"Не скрывать … из-за слов\" на бледной карточке через \"Показать скрытое на странице\"."),
            ("Скрывает ли Shoo комментарии и Shorts заблокированных каналов?", "Да. Под видео Shoo скрывает комментарии каналов из списка с известным @псевдонимом и добавляет кнопку ⊘ на комментарии. В ленте Shorts он пропускает ролики таких каналов кнопкой \"Далее\", не трогая Short, открытый по прямой ссылке."),
            ("Распознаёт ли Shoo ролики от нейросетей автоматически?", "Нет. YouTube помечает такие ролики только на странице самого видео, а не в поиске. Shoo работает только по вашему списку и даёт скрыть любой такой канал в один клик."),
            ("Чем Shoo для YouTube отличается от Errand для YouTube?", "Shoo прячет только выбранные вами каналы, слова в названиях, комментарии и их Shorts, оставляя остальной YouTube на месте. Errand для YouTube убирает целые разделы: главную ленту, все Shorts и рекомендации."),
        ],
    },
    {
        "slug": "blocktube-alternative", "loc": "en", "depth": 1, "product": "shoo", "modified": REVIEW_DATE,
        "title": "BlockTube alternative for Chrome and Firefox: Shoo for YouTube",
        "h1": "A BlockTube alternative that imports your list",
        "desc": "Shoo blocks YouTube channels and title keywords and imports your blocktube_backup.json. Free and open source. What moves over, and what doesn't.",
        "ld": blocktube_article("en", "A BlockTube alternative that imports your list"),
        "body": f"""
<p class="lead">BlockTube is a free, open-source YouTube blocker with regex, comment and JavaScript filters. If it works for you and you use those filters, keep it. I make Shoo, and it does less on purpose. It hides the channels and title words you pick, in search results and next to the player, where a block button appears when you hover a video. It also reads your BlockTube backup file directly.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>
<p class="small">Free and open source, no account needed. Shoo makes no network requests.</p>

<h2>Side by side</h2>
<div class="table">
<table>
<thead><tr><th></th><th>BlockTube</th><th>Shoo for YouTube</th></tr></thead>
<tbody>
<tr><td>Price</td><td>Free</td><td>Free</td></tr>
<tr><td>Source code</td><td>Open, GPL-3.0</td><td>Open, GPL-3.0</td></tr>
<tr><td>Browsers</td><td>Chrome, Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100,000 users, 3.9 from 832 ratings, version 0.4.8 from February 9, 2026 (as of November 25, 2026)</td><td>Live since {SHOO_LIVE_EN}, no ratings yet</td></tr>
<tr><td>Firefox Add-ons</td><td>34,527 daily users, 3.87 from 538 ratings, updated February 20, 2026 (as of November 25, 2026)</td><td><a href="{SHOO_FIREFOX}">Live since December 29, 2026 (0.3.0)</a></td></tr>
<tr><td>Channels</td><td>Yes</td><td>Yes</td></tr>
<tr><td>Title words</td><td>Plain words or regex</td><td>Words, quotes (<code>"word"</code>), edge <code>*</code></td></tr>
<tr><td>Single videos</td><td>Yes</td><td>No</td></tr>
<tr><td>Video length filter</td><td>Yes</td><td>No</td></tr>
<tr><td>Comment filters</td><td>By author &amp; text</td><td>By channel handle. From 0.3.0 you can also <a href="../hide-youtube-comments-by-keyword/">filter comments by word</a>.</td></tr>
<tr><td>Shorts feed</td><td>Hides in data feed</td><td>Skips listed channels via Next button</td></tr>
<tr><td>JavaScript filters</td><td>Yes</td><td>No</td></tr>
<tr><td>Store page languages</td><td>English (United States)</td><td>English, Russian, Spanish, Spanish (Latin America), Portuguese (Brazil), German</td></tr>
</tbody>
</table>
</div>

<p class="small">Store numbers as of November 25, 2026, from BlockTube's Chrome Web Store and Firefox Add-ons pages. I read BlockTube's features from its code on GitHub (version of February 7, 2026). Numbers change; <a href="{SHOO_GH}/issues">tell me</a> if something here is out of date.</p>

<h2>How to move your list</h2>
<ol>
<li>In BlockTube, open its settings and export. You get a file called blocktube_backup.json. Do this before you remove BlockTube: removing an extension deletes its list.</li>
<li>Install Shoo. Its welcome page opens with a box that says "Drop the file here or paste the list".</li>
<li>Drop blocktube_backup.json into the box, or press "Choose a file".</li>
<li>Shoo shows how many channels and words it added, and how many entries it skipped and why. "Undo import" takes back only that import.</li>
</ol>
<p>If BlockTube is already gone, paste channel links, @handles or names into the same box, one per line. Later you can import again from Shoo's list page with "Import a file". Imports always add to your list.</p>
<p>Shoo imports channel names and IDs. It puts ordinary BlockTube title words in quotes for whole-word matching and converts some simple patterns. Check the import summary for skipped patterns, individual videos, comment rules and JavaScript. Video length settings stay in BlockTube.</p>
<p>Channels you blocked from BlockTube's menu on YouTube usually arrive with their names, because BlockTube writes the name next to the ID. Channels whose ID you typed into its settings arrive with the ID only, and Shoo's import says how many. At first Shoo misses those in most places. If one of their videos still shows up, hide it once and Shoo will remember the channel.</p>
<h3>Field-by-field import test (Shoo 0.3.0)</h3>
<p>Checked on December 26, 2026 against Shoo 0.3.0 (<code>lib.js</code>) using synthetic <code>blocktube_backup.json</code> files:</p>
<div class="table">
<table>
<thead><tr><th>BlockTube field</th><th>What Shoo 0.3.0 does</th></tr></thead>
<tbody>
<tr><td><code>filterData.channelId</code> with context-menu comment</td><td>Imports both ID and channel name; enriches an existing ID-only entry in Shoo instead of creating a duplicate</td></tr>
<tr><td><code>filterData.channelId</code> without comment</td><td>Imports as ID-only and warns how many entries need a visit to learn their name or @handle</td></tr>
<tr><td><code>filterData.channelName</code> (plain name or @handle)</td><td>Imports directly; if the channel is already in "Words don't hide these channels", keeps the allow list and reports a conflict</td></tr>
<tr><td><code>filterData.title</code> (plain word)</td><td>Wraps in quotes (<code>"word"</code>) for whole-word matching</td></tr>
<tr><td><code>filterData.title</code> (simple alternation regex like <code>/\\b(a|b)\\b/i</code>)</td><td>Splits and converts into quoted whole words</td></tr>
<tr><td>Anchored or complex regex, <code>videoId</code>, <code>comment</code>, <code>javascript</code></td><td>Skipped and counted clearly in the import summary</td></tr>
<tr><td><code>vidLength</code> and options (<code>shorts</code>, <code>movies</code>, <code>mixes</code>, <code>trending</code>, <code>percent_watched_hide</code>)</td><td>Listed in the import summary as settings that stay in BlockTube</td></tr>
<tr><td>Undo import</td><td>Removes only the imported entries and reverts enriched channels back to their pre-import state</td></tr>
</tbody>
</table>
</div>
{shot("en", 3, "Shoo's welcome page after a BlockTube import: Channels added: 279, words: 3, and Undo import")}

<h2>How Shoo works</h2>
<p>When you hover a video in search results or next to the player, ⊘ appears on it. Press it and that channel's videos leave the page at once, with Undo where you clicked. On a video page, "Hide this channel's videos" sits next to the channel name, and the video keeps playing.</p>
<p>For a word you type without quotes, Shoo checks the start of each word in the title. A word also hides longer words that start with it, and words of 3 letters or fewer match whole words only.</p>
<p>"Show hidden on this page" in Shoo's menu brings hidden videos back, dimmed, each with its reason and a button that takes that channel or word off your list.</p>
<p>When Shoo sees that YouTube changed something and hidden videos may come back, its icon shows "!" and the menu says where.</p>

<h2>What Shoo doesn't do</h2>
<ul>
<li>No full regex (only words, quotes for whole words, and <code>*</code> at the start or end).</li>
<li>No video length or JavaScript filters.</li>
<li>It can't hide a single video, only a channel or a word.</li>
<li>In the Shorts feed, Shoo <a href="../skip-shorts-by-channel/">skips a blocked channel</a> when it knows its @handle. A Short opened directly still plays.</li>
<li>Playlists and mixes you open are left alone.</li>
</ul>

<h2>Does BlockTube still work in Chrome?</h2>
<p>On November 25, 2026, its Chrome Web Store listing was up, with version 0.4.8 from February 9, 2026 and 100,000 users. That version is built on Manifest V3, so Chrome turning off older extensions doesn't affect it. Its Firefox version was last updated February 20, 2026. If it still hides what you need, there's no reason to switch.</p>
<p><a href="../shoo/">More about Shoo</a> · Code on GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "zamena-blocktube", "loc": "ru", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Аналог BlockTube для Chrome и Firefox: Shoo для YouTube",
        "h1": "Замена BlockTube, в которую переедет ваш список",
        "desc": "Shoo блокирует каналы YouTube и слова в названиях и принимает файл blocktube_backup.json. Бесплатно, код открыт. Что переносится из BlockTube, а что нет.",
        "ld": blocktube_article("ru", "Замена BlockTube, в которую переедет ваш список"),
        "body": f"""
<p class="lead">BlockTube бесплатный, код у него открыт, и он умеет больше: регулярные выражения, фильтры комментариев, фильтры на JavaScript. Если он у вас работает и всё это нужно, оставайтесь на нём. Shoo делаю я. Он умеет меньше, и так задумано: прячет выбранные вами каналы и слова в поиске и рядом с плеером. Там на видео под курсором появляется кнопка блокировки. А файл, который выгружает BlockTube, Shoo читает напрямую.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>
<p class="small">Бесплатно, код открыт, аккаунт не нужен. Shoo ничего не отправляет в сеть.</p>

<h2>Сравнение с BlockTube</h2>
<div class="table">
<table>
<thead><tr><th></th><th>BlockTube</th><th>Shoo для YouTube</th></tr></thead>
<tbody>
<tr><td>Цена</td><td>Бесплатно</td><td>Бесплатно</td></tr>
<tr><td>Код</td><td>Открыт, GPL-3.0</td><td>Открыт, GPL-3.0</td></tr>
<tr><td>Браузеры</td><td>Chrome, Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100 000 пользователей, 3,9 по 832 оценкам, версия 0.4.8 от 9 февраля 2026 (на 25 ноября 2026)</td><td>Вышел {SHOO_LIVE_RU}, оценок пока нет</td></tr>
<tr><td>Firefox Add-ons</td><td>34 527 пользователей в день, 3,87 по 538 оценкам, обновлён 20 февраля 2026 (на 25 ноября 2026)</td><td><a href="{SHOO_FIREFOX}">Вышел 29 декабря 2026 (0.3.0)</a></td></tr>
<tr><td>Каналы</td><td>Да</td><td>Да</td></tr>
<tr><td>Слова в названиях</td><td>Обычные слова или регулярные выражения</td><td>Слова, кавычки (<code>"слово"</code>), <code>*</code> по краям</td></tr>
<tr><td>Отдельные видео</td><td>Да</td><td>Нет</td></tr>
<tr><td>Фильтр по длине видео</td><td>Да</td><td>Нет</td></tr>
<tr><td>Фильтры комментариев</td><td>По автору и тексту</td><td>По псевдониму канала. С версии 0.3.0 можно <a href="../skryt-kommentarii-youtube-po-slovam/">скрывать комментарии по словам</a>.</td></tr>
<tr><td>Лента Shorts</td><td>Фильтрация данных ленты</td><td>Пропуск скрытых каналов кнопкой "Далее"</td></tr>
<tr><td>Фильтры на JavaScript</td><td>Да</td><td>Нет</td></tr>
<tr><td>Языки страницы в магазине</td><td>Английский (США)</td><td>Английский, русский, испанский, испанский (Латинская Америка), португальский (Бразилия), немецкий</td></tr>
</tbody>
</table>
</div>

<p class="small">Цифры магазинов на 25 ноября 2026, со страниц BlockTube в Chrome Web Store и Firefox Add-ons. Что умеет BlockTube, видно по его коду на GitHub (версия от 7 февраля 2026). Цифры меняются; если что-то устарело, <a href="{SHOO_GH}/issues">напишите мне</a>.</p>

<h2>Как перенести список</h2>
<ol>
<li>В BlockTube откройте настройки и выгрузите список. Сохранится файл blocktube_backup.json. Сделайте это до того, как удалить BlockTube: вместе с расширением удаляется и его список.</li>
<li>Установите Shoo. Откроется страница приветствия с полем "Перетащите файл сюда или вставьте список".</li>
<li>Перетащите туда blocktube_backup.json или нажмите "Выбрать файл".</li>
<li>Shoo покажет, сколько каналов и слов добавил, сколько записей пропустил и почему. "Отменить импорт" убирает только то, что пришло с этим импортом.</li>
</ol>
<p>Если BlockTube уже удалён, вставьте в то же поле ссылки на каналы, @name или имена, по одному на строку. Позже можно загрузить файл и со страницы списка Shoo, кнопкой "Загрузить файл". Импорт всегда добавляет записи к вашему списку.</p>
<p>Shoo переносит названия и ID каналов. Обычные слова из списка названий BlockTube попадают в кавычки для поиска целого слова. Shoo преобразует часть простых шаблонов. В отчёте видны пропущенные правила. Фильтры длины, отдельных видео, комментариев и JavaScript остаются в BlockTube.</p>
<p>Каналы, которые вы блокировали через меню BlockTube на YouTube, обычно приходят с именами: BlockTube записывает имя рядом с ID. Каналы, чей ID вы вписали в его настройки, придут только с ID, и Shoo скажет, сколько их. Такие он поначалу узнаёт далеко не везде. Если их видео всё же попадётся, скройте его один раз, и Shoo запомнит канал.</p>
{shot("ru", 3, "Страница приветствия Shoo после импорта из BlockTube: сколько каналов и слов добавлено, кнопка Отменить импорт")}

<h2>Как работает Shoo</h2>
<p>Когда вы наводите курсор на видео в поиске или в колонке рядом с плеером, на нём появляется ⊘. Нажмите, и ролики этого канала сразу уйдут со страницы, а там, где вы нажали, появится кнопка "Отменить". На странице видео рядом с именем автора стоит кнопка "Скрыть видео этого канала", и видео при этом продолжает играть.</p>
<p>Для слов вместо регулярных выражений два правила. Слово находит и более длинные слова с тем же началом, а слова из трёх букв и короче ищутся только целиком.</p>
<p>В меню Shoo есть "Показать скрытое на странице": скрытые видео возвращаются бледными, на каждом причина и кнопка, которая убирает этот канал или слово из списка.</p>
<p>Если Shoo заметит, что YouTube что-то поменял и скрытые видео могут вернуться, на значке появится "!", а в меню будет написано, где сломалось.</p>

<h2>Чего Shoo не умеет</h2>
<ul>
<li>Полных регулярных выражений нет (только слова, кавычки для целого слова и <code>*</code> в начале или конце).</li>
<li>Нет фильтров по длине видео и правил на JavaScript.</li>
<li>Скрыть одно видео нельзя, только канал или слово.</li>
<li>В ленте Shorts Shoo <a href="../propuskat-shorts-kanala/">пропускает ролики скрытого канала</a>, если знает его @псевдоним. По прямой ссылке ролик откроется.</li>
<li>Плейлисты и миксы, которые вы открыли, Shoo тоже не трогает.</li>
</ul>

<h2>BlockTube ещё работает в Chrome?</h2>
<p>На 25 ноября 2026 года страница BlockTube в Chrome Web Store открывалась: версия 0.4.8 от 9 февраля 2026 года, 100 000 пользователей. Версия там уже на Manifest V3, так что отключение старых расширений в Chrome её не касается. Версию для Firefox последний раз обновляли 20 февраля 2026 года. Если BlockTube у вас всё ещё прячет то, что нужно, менять его незачем.</p>
<p><a href="../shoo/">Подробнее о Shoo</a> · Код на GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "block-youtube-channel-from-search", "loc": "en", "depth": 1, "product": "shoo", "modified": REVIEW_DATE,
        "title": "How to block a YouTube channel from search results (desktop)",
        "h1": "How to block a YouTube channel from search results on desktop",
        "desc": "YouTube search has no ⋮ menu item to say you're not interested in a channel. In Chrome, Shoo for YouTube blocks it from search results in one click. Free.",
        "ld": shoo_question("en", "block-youtube-channel-from-search", "How to block a YouTube channel from search results on desktop", "YouTube search has no ⋮ menu item to say you're not interested in a channel. In Chrome, Shoo for YouTube blocks it from search results in one click. Free.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, who makes Shoo</p>
<p class="lead">On a YouTube search result, the ⋮ menu has no item to say you're not interested in a video or its channel. That item shows up on videos next to the player, and <a href="https://support.google.com/youtube/answer/6342839">YouTube Help</a> describes it as a way to tune your recommendations. On a computer, an extension can block a channel from search results. In Chrome, Shoo for YouTube adds a ⊘ button to videos in search, and one click hides that channel's videos on the page.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>
{shot("en", 1, "YouTube search results with Shoo's ⊘ button next to a channel name", lazy=False)}

<h2>Steps</h2>
<ol>
<li>Install <a href="{SHOO_STORE}">Shoo for YouTube</a> from the Chrome Web Store. Reload YouTube tabs that were already open.</li>
<li>Search for anything. Hover a video from the channel you don't want and click ⊘.</li>
<li>That channel's videos leave the page at once. Where the clicked video was, a line says "Shoo hid videos from" and the channel's name, with an Undo button in case you clicked the wrong one.</li>
<li>From then on, Shoo hides that channel in your searches and in the column next to the player.</li>
</ol>
<p>On a video's page, "Hide this channel's videos" sits next to the channel name. The video keeps playing. To block videos by words in their titles instead, see <a href="../block-youtube-videos-by-keyword/">How to block YouTube videos with certain words in the title</a>.</p>
{shot("en", 2, "Search results after Shoo hid a channel, with Undo in its place")}

<h2>What it doesn't do</h2>
<ul>
<li>The row of Shorts in search doesn't say who posted each Short, so a blocked channel's Shorts can still show up there. Title words still work in that row.</li>
<li>In the Shorts feed, Shoo <a href="../skip-shorts-by-channel/">skips a blocked channel</a> when it knows its @handle. A Short opened directly still plays.</li>
<li>Next to the player YouTube shows only channel names. There Shoo may also hide another channel with the same name, and it misses a renamed channel until it sees it in search.</li>
<li>Playlists and mixes you open stay as they are.</li>
<li>The channel's own page still shows its videos: you went there on purpose.</li>
</ul>
<p>The full list of limits is on <a href="../shoo/">Shoo's page</a>.</p>

<h2>Other extensions</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100,000 users, last updated 2026-02-09) blocks channels too, plus titles, video IDs and comments, with keywords or regex. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100,000 users, last updated 2024-08-05) blocks channels, title words and comments, with regex. Figures are from the Chrome Web Store, 2026-12-06. Shoo imports channels, plain title words, some simple BlockTube title patterns, and Channel Blocker channel exceptions. Complex regex, single videos, comment rules and BlockTube's JavaScript filters stay behind (<a href="../blocktube-alternative/">moving from BlockTube</a>, <a href="../channel-blocker-alternative/">moving from Channel Blocker</a>).</p>

<h2>Questions</h2>
<h3>How do I unblock a channel?</h3>
<p>Open Shoo's menu, choose "Edit list" and press "Stop hiding this channel" on its row.</p>
<h3>What about YouTube's own Block?</h3>
<p>It's for live chat, comments and mentions: you stop seeing that channel's messages there. <a href="https://support.google.com/youtube/answer/7663906">YouTube Help</a> says nothing about its videos in search.</p>
<h3>Does it work on a TV or in the YouTube app?</h3>
<p>No. Shoo for YouTube runs on youtube.com in Chrome on a computer.</p>

<p>Shoo for YouTube is free and open source (<a href="{SHOO_GH}">GPL-3.0 on GitHub</a>). Your list stays in Chrome on your computer, and the extension makes no network requests.</p>
""",
        "faq": [],
    },
    {
        "slug": "kak-ubrat-kanal-iz-poiska-youtube", "loc": "ru", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Как убрать канал YouTube из поиска на компьютере",
        "h1": "Как убрать канал YouTube из поиска на компьютере",
        "desc": "В меню видео в поиске YouTube нет пункта \"Не рекомендовать видео с этого канала\". В Chrome канал из поиска убирает Shoo для YouTube. Бесплатно.",
        "ld": shoo_question("ru", "kak-ubrat-kanal-iz-poiska-youtube", "Как убрать канал YouTube из поиска на компьютере", "В меню видео в поиске YouTube нет пункта \"Не рекомендовать видео с этого канала\". В Chrome канал из поиска убирает Shoo для YouTube. Бесплатно.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Тимур, автор Shoo</p>
<p class="lead">В меню ⋮ у видео в результатах поиска YouTube нет пунктов "Не интересует" и "Не рекомендовать видео с этого канала". Второй пункт есть у видео рядом с плеером, и <a href="https://support.google.com/youtube/answer/6342839?hl=ru">справка YouTube</a> называет его способом настроить рекомендации. На компьютере канал из поиска убирает расширение. В Chrome Shoo для YouTube добавляет к видео в поиске кнопку ⊘: один клик, и ролики этого канала пропадут со страницы.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>
{shot("ru", 1, "Поиск YouTube, рядом с именем канала кнопка Shoo ⊘", lazy=False)}

<h2>Как это сделать</h2>
<ol>
<li>Установите <a href="{SHOO_STORE}">Shoo для YouTube</a> из Chrome Web Store. Вкладки YouTube, которые уже были открыты, перезагрузите.</li>
<li>Найдите что-нибудь в поиске. Наведите курсор на видео ненужного канала и нажмите ⊘.</li>
<li>Видео этого канала сразу уйдут со страницы. На месте ролика, по которому вы нажали, останется строка "Shoo скрыл видео канала" с именем канала и кнопка "Отменить", если промахнулись.</li>
<li>Дальше Shoo скрывает этот канал в поиске и в колонке рядом с плеером.</li>
</ol>
<p>На странице видео кнопка "Скрыть видео этого канала" стоит рядом с именем автора. Само видео продолжает играть. Если нужно убрать видео по словам в названии, вот <a href="../kak-zablokirovat-video-po-slovam-youtube/">как заблокировать видео на YouTube по словам в названии</a>.</p>
{shot("ru", 2, "Поиск после того, как Shoo скрыл канал, на его месте кнопка Отменить")}

<h2>Чего Shoo не делает</h2>
<ul>
<li>На полке Shorts в поиске не указано, кто выложил ролик, поэтому Shorts скрытого канала там могут остаться. Слова из названий на этой полке работают.</li>
<li>В ленте Shorts Shoo <a href="../propuskat-shorts-kanala/">пропускает ролики скрытого канала</a>, если знает его @псевдоним. По прямой ссылке ролик откроется.</li>
<li>Рядом с плеером YouTube показывает только имя канала. Там Shoo может заодно скрыть тёзку, а переименованный канал пропустит, пока не увидит его в поиске.</li>
<li>Плейлисты и миксы, которые вы открыли, остаются как есть.</li>
<li>На странице самого канала его видео остаются: туда вы пришли сами.</li>
</ul>
<p>Все ограничения перечислены на <a href="../shoo/">странице Shoo</a>.</p>

<h2>Другие расширения</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100 000 пользователей, последнее обновление 9 февраля 2026) тоже блокирует каналы, а ещё названия, отдельные видео и комментарии, по словам или регулярным выражениям. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100 000 пользователей, последнее обновление 5 августа 2024) блокирует каналы, слова в названиях и комментарии, тоже с регулярными выражениями. Цифры из Chrome Web Store на 6 декабря 2026. Shoo переносит из обоих каналы и обычные слова. Регулярные выражения, отдельные видео, фильтры комментариев, исключения и фильтры BlockTube на JavaScript он пропускает (<a href="../zamena-blocktube/">переезд с BlockTube</a>, <a href="../zamena-channel-blocker/">переезд с Channel Blocker</a>).</p>

<h2>Вопросы</h2>
<h3>Как вернуть канал?</h3>
<p>Откройте меню Shoo, выберите "Изменить список" и в строке канала нажмите "Больше не скрывать канал".</p>
<h3>А блокировка в самом YouTube?</h3>
<p>Она для чатов трансляций, комментариев и упоминаний: вы перестаёте видеть там сообщения этого канала. Про его видео в поиске <a href="https://support.google.com/youtube/answer/7663906?hl=ru">справка YouTube</a> ничего не говорит.</p>
<h3>Работает ли на телевизоре или в приложении YouTube?</h3>
<p>Нет. Shoo для YouTube работает на youtube.com в Chrome на компьютере.</p>

<p>Shoo для YouTube бесплатный, код открыт (<a href="{SHOO_GH}">GPL-3.0 на GitHub</a>). Список хранится в Chrome на вашем компьютере, а расширение ничего не отправляет в сеть.</p>
""",
        "faq": [],
    },
    {
        "slug": "block-youtube-videos-by-keyword", "loc": "en", "depth": 1, "product": "shoo", "modified": REVIEW_DATE,
        "title": "How to block YouTube videos with certain words in the title",
        "h1": "How to block YouTube videos with certain words in the title",
        "desc": "Block YouTube videos by keyword: add a word, and videos with it in the title leave search. How to do it in Chrome with Shoo for YouTube, and its limits.",
        "ld": shoo_question("en", "block-youtube-videos-by-keyword", "How to block YouTube videos with certain words in the title", "Block YouTube videos by keyword: add a word, and videos with it in the title leave search. How to do it in Chrome with Shoo for YouTube, and its limits.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, who makes Shoo</p>
<p class="lead">On YouTube, the ⋮ menu on a search result has no item to say you're not interested in a video or its channel. <a href="https://support.google.com/youtube/answer/6342839">YouTube Help</a> says nothing about blocking videos with certain words in the title. On a computer, an extension does it. In Chrome, Shoo for YouTube hides every video whose title has a word or phrase from your list, in search results and next to the player.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>

<h2>Steps</h2>
<ol>
<li>Install <a href="{SHOO_STORE}">Shoo for YouTube</a> from the Chrome Web Store. Reload YouTube tabs that were already open.</li>
<li>Click the puzzle icon in Chrome's toolbar, open Shoo and choose "Edit list".</li>
<li>Type a word or phrase into "Add a word or phrase" and press Add.</li>
</ol>
{shot("en", 5, "Shoo's list page with hidden channels and title words")}

<h2>How words match</h2>
<p>Capital letters don't matter. A word also blocks longer words that start with it: "spoiler" catches "spoilers" and "spoilered". Words of 3 letters or fewer must match a whole word, so "GTA" catches "GTA 6" but not "GTAV". A phrase needs its words in a row: "season finale" catches "Season Finale Reaction" but not "finale of the season". Under "Whole words, * and a title check" you can also use quotes for a whole word only (<code>"news"</code>), <code>*</code> at the start or end (<code>*ball</code>), and test any title against your list. Add channels you want to keep to "Words don't hide these channels".</p>
<p>Words also work in the row of Shorts in search, where channels can't be matched: those cards don't say who posted them.</p>
<p>To see what your words caught, press "Show hidden on this page" in Shoo's menu. Each one comes back dimmed with its reason, a word or a channel, and a button that takes it off your list.</p>

<h2>What it doesn't do</h2>
<ul>
<li>The title filter ignores thumbnails and descriptions.</li>
<li>Title words do not skip videos in the Shorts feed.</li>
<li>By channel handle. From 0.3.0 you can also <a href="../hide-youtube-comments-by-keyword/">filter comments by word</a>.</li>
<li>Playlists and mixes you open stay as they are.</li>
</ul>
<p>The full list of limits is on <a href="../shoo/">Shoo's page</a>.</p>

<h2>Other extensions</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100,000 users, last updated 2026-02-09) blocks by title too, plus channels, video IDs and comments, with keywords or regex. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100,000 users, last updated 2024-08-05) blocks title words, channels and comments, with regex. Figures are from the Chrome Web Store, 2026-12-06. Shoo imports plain title words, channels, some simple BlockTube title patterns, and Channel Blocker channel exceptions. Complex regex, single videos, comment rules and BlockTube's JavaScript filters stay behind (<a href="../blocktube-alternative/">moving from BlockTube</a>, <a href="../channel-blocker-alternative/">moving from Channel Blocker</a>).</p>

<h2>Questions</h2>
<h3>Can it block AI videos?</h3>
<p>Not by itself. YouTube's AI label shows only on the video page, not in search. If those videos share words in their titles, add the words, and <a href="../block-youtube-channel-from-search/">block each channel</a> that posts them with ⊘.</p>
<h3>Can I block spoilers?</h3>
<p>Add a show or team name. From Shoo 0.3.0 you can <a href="../hide-youtube-spoilers/">expire the rule after 7 or 30 days</a>. Earlier versions keep it until you remove it.</p>

<p>Shoo for YouTube is free and open source (<a href="{SHOO_GH}">GPL-3.0 on GitHub</a>). Your list stays in Chrome on your computer, and the extension makes no network requests.</p>
""",
        "faq": [],
    },
    {
        "slug": "kak-zablokirovat-video-po-slovam-youtube", "loc": "ru", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Как заблокировать видео на YouTube по ключевым словам",
        "h1": "Как заблокировать видео на YouTube по словам в названии",
        "desc": "Добавьте слово, и видео с ним в названии пропадут из поиска YouTube. Как заблокировать видео по ключевым словам в Chrome с Shoo для YouTube.",
        "ld": shoo_question("ru", "kak-zablokirovat-video-po-slovam-youtube", "Как заблокировать видео на YouTube по словам в названии", "Добавьте слово, и видео с ним в названии пропадут из поиска YouTube. Как заблокировать видео по ключевым словам в Chrome с Shoo для YouTube.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Тимур, автор Shoo</p>
<p class="lead">На YouTube пункт "Не интересует" отмечает одно видео, пункт "Не рекомендовать видео с этого канала" отмечает канал. В меню видео в результатах поиска нет ни того, ни другого. Про блокировку видео по словам в названии в <a href="https://support.google.com/youtube/answer/6342839?hl=ru">справке YouTube</a> ничего нет. На компьютере это делает расширение. В Chrome Shoo для YouTube скрывает в поиске и рядом с плеером все видео, в названии которых есть слово или фраза из вашего списка.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>

<h2>Как это сделать</h2>
<ol>
<li>Установите <a href="{SHOO_STORE}">Shoo для YouTube</a> из Chrome Web Store и перезагрузите вкладки YouTube, которые уже были открыты.</li>
<li>Нажмите значок пазла на панели Chrome, откройте Shoo и выберите "Изменить список".</li>
<li>Впишите слово или фразу в поле "Добавить слово или фразу" и нажмите "Добавить".</li>
</ol>
{shot("ru", 5, "Список Shoo: скрытые каналы и слова")}

<h2>Как ищутся слова</h2>
<p>Заглавные буквы не важны. Слово ловит и более длинные слова с тем же началом: "спойлер" скроет и "спойлеры", и "спойлерами". Слова из трёх букв и короче должны совпасть целиком, поэтому "GTA" скроет "GTA 6", но не "GTAV". Слова фразы должны идти подряд: "финал сезона" скроет "Финал сезона: разбор", но не "сезона финал". В разделе "Целые слова, * и проверка названия" можно ставить кавычки для целого слова (<code>"курс"</code>), <code>*</code> в начале или конце (<code>*бол</code>) и проверять любое название. Любимые каналы можно защитить в разделе "Слова не скрывают эти каналы".</p>
<p>На полке Shorts в поиске слова тоже работают, хотя каналы там не распознать: на этих карточках не указано, кто выложил ролик.</p>
<p>Чтобы увидеть, какие видео спрятали слова, откройте меню Shoo и нажмите "Показать скрытое на странице". Скрытые видео вернутся бледными. На каждом написано, почему его скрыли: из-за слова или из-за канала. Рядом кнопка, которая убирает это слово или канал из списка.</p>

<h2>Чего Shoo не делает</h2>
<ul>
<li>Фильтр названий пропускает текст на обложках и в описаниях.</li>
<li>Слова из названий не пропускают ролики в ленте Shorts.</li>
<li>По псевдониму канала. С версии 0.3.0 можно <a href="../skryt-kommentarii-youtube-po-slovam/">скрывать комментарии по словам</a>.</li>
<li>Плейлисты и миксы, которые вы открыли, остаются как есть.</li>
</ul>
<p>Все ограничения перечислены на <a href="../shoo/">странице Shoo</a>.</p>

<h2>Другие расширения</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100 000 пользователей, последнее обновление 9 февраля 2026) тоже блокирует по названиям, а ещё каналы, отдельные видео и комментарии, по словам или регулярным выражениям. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100 000 пользователей, последнее обновление 5 августа 2024) блокирует слова в названиях, каналы и комментарии, тоже с регулярными выражениями. Цифры из Chrome Web Store на 6 декабря 2026. Shoo переносит из обоих обычные слова и каналы. Регулярные выражения, отдельные видео, фильтры комментариев, исключения и фильтры BlockTube на JavaScript он пропускает (<a href="../zamena-blocktube/">переезд с BlockTube</a>, <a href="../zamena-channel-blocker/">переезд с Channel Blocker</a>).</p>

<h2>Вопросы</h2>
<h3>Можно ли заблокировать ролики, сделанные нейросетью?</h3>
<p>Сам Shoo их не распознаёт. Метка YouTube про ИИ видна только на странице видео, в поиске её нет. Если в названиях таких роликов повторяются одни и те же слова, добавьте их, а каналы, которые их выкладывают, <a href="../kak-ubrat-kanal-iz-poiska-youtube/">скройте кнопкой ⊘</a>.</p>
<h3>Можно ли спрятаться от спойлеров?</h3>
<p>Добавьте название сериала или команды. С версии 0.3.0 можно <a href="../skryt-spoylery-youtube/">задать срок на 7 или 30 дней</a>. В более ранних версиях удалите слово вручную.</p>

<p>Shoo для YouTube бесплатный, код открыт (<a href="{SHOO_GH}">GPL-3.0 на GitHub</a>). Список хранится в Chrome на вашем компьютере, а расширение ничего не отправляет в сеть.</p>
""",
        "faq": [],
    },
    {
        "slug": "channel-blocker-alternative", "loc": "en", "depth": 1, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Channel Blocker alternative for Chrome and Firefox: Shoo for YouTube",
        "h1": "A Channel Blocker alternative that reads your .save file",
        "desc": "Shoo for YouTube blocks channels and title words and imports Channel Blocker's .save file. Free and open source. What moves over, and what doesn't.",
        "ld": alternative_article("en", "channel-blocker-alternative", "A Channel Blocker alternative that reads your .save file", CHANNEL_BLOCKER, SHOO_I18N, modified=REVIEW_DATE),
        "body": f"""
<p class="lead">Shoo for YouTube is a free, open-source Chrome and Firefox extension that hides the YouTube channels, comments and title words you pick, in search results, next to the player and in the Shorts feed. It reads Channel Blocker's .save file directly, so your channels and plain title words come with you. I make Shoo, and it does less than Channel Blocker on purpose: it doesn't take full regular expressions or block single videos. If Channel Blocker still hides what you need, keep it.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>
<p class="small">Free and open source, no account needed. Shoo makes no network requests.</p>

<h2>Side by side</h2>
<div class="table">
<table>
<thead><tr><th></th><th>Channel Blocker</th><th>Shoo for YouTube</th></tr></thead>
<tbody>
<tr><td>Price</td><td>Free</td><td>Free</td></tr>
<tr><td>Source code</td><td>Open, BSD-3-Clause</td><td>Open, GPL-3.0</td></tr>
<tr><td>Browsers</td><td>Chrome; an older version for Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100,000 users, 2.7 from 827 ratings, version 3.0.5 from August 5, 2024 (as of December 7, 2026)</td><td>Live since {SHOO_LIVE_EN}, no ratings yet</td></tr>
<tr><td>Firefox Add-ons</td><td>7,428 daily users, 3.78 from 197 ratings, version 2.2.4 from August 6, 2022 (as of December 7, 2026)</td><td><a href="{SHOO_FIREFOX}">Live since December 29, 2026 (0.3.0)</a></td></tr>
<tr><td>Where it hides videos</td><td>Home, search and video pages</td><td>Search results and next to the player</td></tr>
<tr><td>How it saves a channel</td><td>By name</td><td>By @handle or ID when the video links to the channel; next to the player, by name</td></tr>
<tr><td>Title words</td><td>Regular expressions</td><td>Words, quotes (<code>"word"</code>), edge <code>*</code></td></tr>
<tr><td>Channel name patterns</td><td>Regular expressions</td><td>No</td></tr>
<tr><td>Comments</td><td>Hides them by author or by text</td><td>By channel handle. From 0.3.0 you can also <a href="../hide-youtube-comments-by-keyword/">filter comments by word</a>.</td></tr>
<tr><td>Channels that words don't hide</td><td>Yes (Excluded Channels)</td><td>Yes ("Words don't hide these channels", imported from <code>.save</code>)</td></tr>
<tr><td>Store page languages</td><td>English</td><td>English, Russian, Spanish, Spanish (Latin America), Portuguese (Brazil), German</td></tr>
</tbody>
</table>
</div>
<p class="small">Store numbers as of December 7, 2026, from Channel Blocker's Chrome Web Store and <a href="https://addons.mozilla.org/firefox/addon/youtube-cleaner/">Firefox Add-ons</a> pages. I read its features from its <a href="{CHANNEL_BLOCKER['url']}">code on GitHub</a>, last changed on August 4, 2024. This page is about <a href="{CB_STORE}">Channel Blocker</a> from Time Machine Development; the store has other extensions with the same name. Numbers change; <a href="{SHOO_GH}/issues">tell me</a> if something here is out of date.</p>

<h2>How to move your list</h2>
<ol>
<li>Open Channel Blocker's settings: click its icon in Chrome's toolbar. Go to "Import/Export" and press "Export". You get a file like "ChannelBlocker 2026-12-7.save". Do this before you remove Channel Blocker: removing an extension deletes its list.</li>
<li>Install Shoo. Its welcome page opens with a box that says "Drop the file here or paste the list".</li>
<li>Drop the .save file into the box, or press "Choose a file".</li>
<li>Shoo shows how many channels and words it added, and how many entries it skipped and why. "Undo import" takes back only that import.</li>
</ol>
<p>If Channel Blocker is already gone, paste channel names, links or @handles into the same box, one per line. Later you can import again from Shoo's list page with "Import a file". Imports always add to your list.</p>
<p>What moves over: the channels from Blocked Channels, Excluded Channels (into "Words don't hide these channels"), and the Blocked Titles entries that are plain words. What stays behind: Blocked Titles entries with complex regex symbols, and the Blocked Names and Blocked Comments sections. Shoo shows how many regex patterns and how many other entries it skipped. Channel Blocker's look settings, such as button color and size, stay behind too, and Shoo doesn't mention them.</p>
<p>Channel Blocker reads every Blocked Titles entry as a regular expression and looks for it anywhere in a title, so "reaction" also hides "overreaction". In Shoo a word matches from the start of a word: "reaction" hides "reactions" but not "overreaction". Words of 3 letters or fewer match whole words only. Shoo ignores capital letters.</p>
<p>Channel Blocker saves names. Two creators with the same name can both be hidden. For comments and Shorts, open the correct channel and choose "This is the channel" to save its @handle.</p>
{shot("en", 3, "Shoo's welcome page with the import box and the result of an import")}

<h2>How Shoo works</h2>
<p>Where Channel Blocker puts its button on a video, Shoo shows ⊘ when you hover a video in search results or next to the player. Press it and that channel's videos leave the page at once, with Undo where you clicked. On a video page or a channel page, "Hide this channel's videos" sits next to the subscribe button.</p>
<p>Channel Blocker keeps your list on its settings page. Shoo's list opens from its menu with "Edit list": you can search it, edit words in place and export it to a file.</p>
<p>"Show hidden on this page" in Shoo's menu brings hidden videos back, dimmed, with the reason for each. More on words: <a href="../block-youtube-videos-by-keyword/">How to block YouTube videos with certain words in the title</a>.</p>
<p>When Shoo sees that YouTube changed something and hidden videos may come back, its icon shows "!" and the menu says where.</p>

<h2>What Shoo doesn't do</h2>
<ul>
<li>No full regex (only words, quotes for whole words, and <code>*</code> at the start or end).</li>

<li>Home and Subscriptions aren't promised yet. Shoo promises search results, videos next to the player, comments under videos and the Shorts feed.</li>
<li>In the Shorts feed, Shoo <a href="../skip-shorts-by-channel/">skips a blocked channel</a> when it knows its @handle. A Short opened directly still plays.</li>
<li>Playlists and mixes you open are left alone.</li>
</ul>

<h2>Does Channel Blocker still work?</h2>
<p>On December 7, 2026, its Chrome Web Store listing was up, with version 3.0.5 from August 5, 2024 and 100,000 users. That version is built on Manifest V3, so Chrome turning off older extensions doesn't affect it. Its code on GitHub was last changed on August 4, 2024. Between August and October 2026, some reviews say blocked channels still show up, and others reply that it works after a browser restart. I haven't tested it on today's YouTube.</p>
<p><a href="../shoo/">More about Shoo</a> · Code on GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "zamena-channel-blocker", "loc": "ru", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Аналог Channel Blocker для Chrome и Firefox: Shoo для YouTube",
        "h1": "Замена Channel Blocker, которая прочитает ваш файл .save",
        "desc": "Shoo для YouTube блокирует каналы и слова в названиях и принимает файл .save из Channel Blocker. Бесплатно, код открыт. Что переносится, а что нет.",
        "ld": alternative_article("ru", "zamena-channel-blocker", "Замена Channel Blocker, которая прочитает ваш файл .save", CHANNEL_BLOCKER, SHOO_I18N, modified=REVIEW_DATE),
        "body": f"""
<p class="lead">Shoo для YouTube бесплатный, код у него открыт. Это расширение для Chrome и Firefox прячет видео, комментарии и Shorts выбранных каналов YouTube и видео с выбранными словами в названии. Файл .save из Channel Blocker Shoo читает напрямую, так что каналы и обычные слова из него перейдут в Shoo. Shoo делаю я, и умеет он меньше, чем Channel Blocker: полных регулярных выражений не понимает и отдельные видео не скрывает. Если Channel Blocker у вас всё ещё прячет то, что нужно, оставайтесь на нём.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>
<p class="small">Бесплатно, код открыт, аккаунт не нужен. Shoo ничего не отправляет в сеть.</p>

<h2>Сравнение с Channel Blocker</h2>
<div class="table">
<table>
<thead><tr><th></th><th>Channel Blocker</th><th>Shoo для YouTube</th></tr></thead>
<tbody>
<tr><td>Цена</td><td>Бесплатно</td><td>Бесплатно</td></tr>
<tr><td>Код</td><td>Открыт, BSD-3-Clause</td><td>Открыт, GPL-3.0</td></tr>
<tr><td>Браузеры</td><td>Chrome, для Firefox есть старая версия</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100 000 пользователей, 2,7 по 827 оценкам, версия 3.0.5 от 5 августа 2024 (на 7 декабря 2026)</td><td>Вышел {SHOO_LIVE_RU}, оценок пока нет</td></tr>
<tr><td>Firefox Add-ons</td><td>7428 пользователей в день, 3,78 по 197 оценкам, версия 2.2.4 от 6 августа 2022 (на 7 декабря 2026)</td><td><a href="{SHOO_FIREFOX}">Вышел 29 декабря 2026 (0.3.0)</a></td></tr>
<tr><td>Где прячет видео</td><td>Главная, поиск, страницы видео</td><td>Поиск и колонка рядом с плеером</td></tr>
<tr><td>Как запоминает канал</td><td>По имени</td><td>По @name или ID, если видео ссылается на канал; рядом с плеером по имени</td></tr>
<tr><td>Слова в названиях</td><td>Регулярные выражения</td><td>Слова, кавычки (<code>"слово"</code>), <code>*</code> по краям</td></tr>
<tr><td>Шаблоны для имён каналов</td><td>Регулярные выражения</td><td>Нет</td></tr>
<tr><td>Комментарии</td><td>Прячет по автору или по тексту</td><td>По псевдониму канала. С версии 0.3.0 можно <a href="../skryt-kommentarii-youtube-po-slovam/">скрывать комментарии по словам</a>.</td></tr>
<tr><td>Каналы-исключения для слов</td><td>Есть (Excluded Channels)</td><td>Есть ("Слова не скрывают эти каналы", переносятся из <code>.save</code>)</td></tr>
<tr><td>Языки страницы в магазине</td><td>Английский</td><td>Английский, русский, испанский, испанский (Латинская Америка), португальский (Бразилия), немецкий</td></tr>
</tbody>
</table>
</div>
<p class="small">Цифры магазинов на 7 декабря 2026, со страниц Channel Blocker в Chrome Web Store и <a href="https://addons.mozilla.org/firefox/addon/youtube-cleaner/">Firefox Add-ons</a>. Что он умеет, видно по его <a href="{CHANNEL_BLOCKER['url']}">коду на GitHub</a>, последняя правка там от 4 августа 2024. Речь о <a href="{CB_STORE}">Channel Blocker</a> от Time Machine Development: в магазине есть и другие расширения с таким названием. Цифры меняются; если что-то устарело, <a href="{SHOO_GH}/issues">напишите мне</a>.</p>

<h2>Как перенести список</h2>
<ol>
<li>Откройте настройки Channel Blocker: нажмите на его значок на панели Chrome. Перейдите в раздел "Import/Export" и нажмите "Export" (Channel Blocker только на английском). Сохранится файл вроде "ChannelBlocker 2026-12-7.save". Сделайте это до того, как удалить Channel Blocker: вместе с расширением удаляется и его список.</li>
<li>Установите Shoo. Откроется страница приветствия с полем "Перетащите файл сюда или вставьте список".</li>
<li>Перетащите туда файл .save или нажмите "Выбрать файл".</li>
<li>Shoo покажет, сколько каналов и слов добавил, сколько записей пропустил и почему. "Отменить импорт" убирает только то, что пришло с этим импортом.</li>
</ol>
<p>Если Channel Blocker уже удалён, вставьте в то же поле имена каналов, ссылки на них или @name, по одному на строку. Позже файл можно загрузить и со страницы списка Shoo, кнопкой "Загрузить файл". Импорт всегда добавляет записи к вашему списку.</p>
<p>Что переносится: каналы из раздела Blocked Channels, исключения из Excluded Channels (в "Слова не скрывают эти каналы") и записи из Blocked Titles, если это обычные слова. Что не переносится: записи в Blocked Titles со сложными регулярными выражениями, а ещё разделы Blocked Names и Blocked Comments. Shoo покажет, сколько регулярных выражений и других записей пропустил. Настройки вида, например цвет и размер кнопки, тоже не переносятся, и о них Shoo не пишет.</p>
<p>Channel Blocker читает каждую запись в Blocked Titles как регулярное выражение и ищет её в любом месте названия, поэтому "reaction" скрывает и "overreaction". Shoo сравнивает слово с началом каждого слова в названии: "reaction" скроет "reactions", но не "overreaction". Слова из трёх букв и короче ищутся только целиком. Заглавные и строчные буквы Shoo не различает.</p>
<p>Channel Blocker сохраняет имена. Shoo может скрыть оба одноимённых канала. Для комментариев и Shorts откройте нужный канал и нажмите "Это тот канал", чтобы сохранить @псевдоним.</p>
{shot("ru", 3, "Страница приветствия Shoo: поле для импорта и итог импорта")}

<h2>Как работает Shoo</h2>
<p>Там, где у Channel Blocker кнопка на видео, у Shoo кнопка ⊘. Она появляется, когда вы наводите курсор на видео в поиске или в колонке рядом с плеером. Нажмите, и ролики этого канала сразу уйдут со страницы, а там, где вы нажали, появится кнопка "Отменить". На странице видео и на странице канала рядом с кнопкой подписки стоит кнопка "Скрыть видео этого канала".</p>
<p>Channel Blocker держит список на странице настроек. Список Shoo открывается из его меню, пунктом "Изменить список". В нём есть поиск, слова можно править прямо в строке, а сам список можно сохранить в файл.</p>
<p>В меню Shoo есть "Показать скрытое на странице": скрытые видео вернутся бледными, и на каждом будет написано, почему его скрыли. Подробнее о словах: <a href="../kak-zablokirovat-video-po-slovam-youtube/">как заблокировать видео на YouTube по словам в названии</a>.</p>
<p>Если Shoo заметит, что YouTube что-то поменял и скрытые видео могут вернуться, на значке появится "!", а в меню будет написано, где сломалось.</p>

<h2>Чего Shoo не умеет</h2>
<ul>
<li>Полных регулярных выражений нет (только слова, кавычки для целого слова и <code>*</code> в начале или конце).</li>

<li>Главную и подписки пока не обещаю. Shoo обещает поиск, видео рядом с плеером, комментарии под видео и ленту Shorts.</li>
<li>В ленте Shorts Shoo <a href="../propuskat-shorts-kanala/">пропускает ролики скрытого канала</a>, если знает его @псевдоним. По прямой ссылке ролик откроется.</li>
<li>Плейлисты и миксы, которые вы открыли, Shoo тоже не трогает.</li>
</ul>

<h2>Channel Blocker ещё работает?</h2>
<p>На 7 декабря 2026 года страница Channel Blocker в Chrome Web Store открывалась: версия 3.0.5 от 5 августа 2024 года, 100 000 пользователей. Эта версия уже на Manifest V3, так что отключение старых расширений в Chrome её не касается. Код на GitHub последний раз меняли 4 августа 2024 года. В отзывах с августа по октябрь 2026 года одни пишут, что заблокированные каналы всё равно видны. Другие отвечают, что после перезапуска браузера всё работает. Сам я Channel Blocker на нынешнем YouTube не проверял.</p>
<p><a href="../shoo/">Подробнее о Shoo</a> · Код на GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "alternativa-blocktube", "loc": "es", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Alternativa a BlockTube para Chrome y Firefox: Shoo para YouTube",
        "h1": "Una alternativa a BlockTube que importa tu lista",
        "desc": "Shoo bloquea canales de YouTube y palabras en los títulos, e importa tu blocktube_backup.json. Gratis y de código abierto. Qué se importa y qué no.",
        "ld": blocktube_article("es", "Una alternativa a BlockTube que importa tu lista"),
        "body": f"""
<p class="lead">BlockTube es un bloqueador de YouTube gratuito y de código abierto, con expresiones regulares, filtros de comentarios y filtros en JavaScript. Si te funciona y usas esos filtros, quédate con él. Shoo lo hago yo, y hace menos a propósito. Oculta los canales y las palabras de los títulos que elijas, en los resultados de búsqueda y junto al reproductor. Ahí aparece un botón de bloqueo al pasar el cursor por un video. Además, lee directamente tu copia de seguridad de BlockTube.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Agregar a Chrome</a></p>
<p class="small">Gratis y de código abierto, sin cuenta. Shoo no hace solicitudes de red.</p>

<h2>Comparación</h2>
<div class="table">
<table>
<thead><tr><th></th><th>BlockTube</th><th>Shoo para YouTube</th></tr></thead>
<tbody>
<tr><td>Precio</td><td>Gratis</td><td>Gratis</td></tr>
<tr><td>Código fuente</td><td>Abierto, GPL-3.0</td><td>Abierto, GPL-3.0</td></tr>
<tr><td>Navegadores</td><td>Chrome, Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 usuarios, 3,9 con 832 valoraciones, versión 0.4.8 del 9 de febrero de 2026 (datos del 25 de noviembre de 2026)</td><td>Publicado el {SHOO_LIVE_ES}, aún sin valoraciones</td></tr>
<tr><td>Firefox Add-ons</td><td>34.527 usuarios diarios, 3,87 con 538 valoraciones, actualizado el 20 de febrero de 2026 (datos del 25 de noviembre de 2026)</td><td><a href="{SHOO_FIREFOX}">Disponible desde el 29 de diciembre de 2026 (0.3.0)</a></td></tr>
<tr><td>Canales</td><td>Sí</td><td>Sí</td></tr>
<tr><td>Palabras en títulos</td><td>Palabras simples o expresiones regulares</td><td>Palabras, comillas y <code>*</code> al inicio o al final</td></tr>
<tr><td>Videos sueltos</td><td>Sí</td><td>No</td></tr>
<tr><td>Filtro por duración</td><td>Sí</td><td>No</td></tr>
<tr><td>Filtros de comentarios</td><td>Sí</td><td>Por identificador del canal. Desde la versión 0.3.0 también puedes <a href="../ocultar-comentarios-youtube-por-palabras/">filtrar comentarios por palabras</a>.</td></tr>
<tr><td>Filtros en JavaScript</td><td>Sí</td><td>No</td></tr>
<tr><td>Idiomas de la ficha en la tienda</td><td>Inglés (Estados Unidos)</td><td>Inglés, ruso, español, español (Latinoamérica), portugués (Brasil), alemán</td></tr>
</tbody>
</table>
</div>

<p class="small">Datos de la tienda del 25 de noviembre de 2026, de las páginas de BlockTube en Chrome Web Store y Firefox Add-ons. Saqué las funciones de BlockTube de su código en GitHub (versión del 7 de febrero de 2026). Los números cambian; <a href="{SHOO_GH}/issues">avísame</a> si algo quedó desactualizado.</p>

<h2>Cómo pasar tu lista</h2>
<ol>
<li>En BlockTube, abre sus ajustes y exporta. Se guarda un archivo llamado blocktube_backup.json. Hazlo antes de quitar BlockTube: al quitar una extensión, su lista se borra.</li>
<li>Instala Shoo. Se abre su página de bienvenida con un cuadro que dice "Suelta aquí el archivo o pega la lista".</li>
<li>Suelta blocktube_backup.json en el cuadro o haz clic en "Elegir archivo".</li>
<li>Shoo muestra cuántos canales y palabras agregó, y cuántas entradas omitió y por qué. "Deshacer la importación" quita solo lo que trajo esa importación.</li>
</ol>
<p>Si ya quitaste BlockTube, pega en el mismo cuadro enlaces de canales, @handles o nombres, uno por línea. Más adelante puedes volver a importar desde la página de la lista de Shoo con "Importar archivo". Lo que importas siempre se suma a tu lista.</p>
<p>Shoo importa nombres e ID de canales. Pone entre comillas las palabras simples de títulos para buscar palabras completas y convierte algunos patrones sencillos. Revisa las omisiones en el resumen. Los filtros de duración, videos sueltos, comentarios y JavaScript se quedan en BlockTube.</p>
<p>Los canales que bloqueaste desde el menú de BlockTube en YouTube suelen llegar con su nombre, porque BlockTube anota el nombre junto al ID. Los canales cuyo ID escribiste en sus ajustes llegan solo con el ID, y la importación de Shoo dice cuántos son. Al principio Shoo no los reconoce en la mayoría de los lugares. Si uno de sus videos sigue apareciendo, ocúltalo una vez y Shoo recordará el canal.</p>
{shot("es", 3, "Página de bienvenida de Shoo después de importar una lista: Canales agregados: 279, palabras: 3, y Deshacer la importación")}

<h2>Cómo funciona Shoo</h2>
<p>Al pasar el cursor por un video en los resultados de búsqueda o junto al reproductor, aparece ⊘. Haz clic y los videos de ese canal se van de la página al instante, con Deshacer donde hiciste clic. En la página de un video, "Ocultar videos de este canal" está junto al nombre del canal, y el video sigue reproduciéndose.</p>
<p>En lugar de expresiones regulares, las palabras siguen dos reglas. Una palabra también oculta las palabras más largas que empiezan con ella, y las de 3 letras o menos solo cuentan completas.</p>
<p>En el menú de Shoo, "Mostrar lo oculto en esta página" trae de vuelta los videos ocultos, atenuados. Cada uno muestra su motivo y un botón que quita ese canal o esa palabra de tu lista.</p>
<p>Cuando Shoo nota que YouTube cambió algo y los videos ocultos pueden volver, su icono muestra "!" y el menú dice dónde.</p>

<h2>Lo que Shoo no hace</h2>
<ul>
<li>Sin expresiones regulares completas (solo palabras, comillas para palabras exactas y <code>*</code> al principio o al final).</li>
<li>Sin filtros de duración ni JavaScript.</li>
<li>No puede ocultar un video suelto, solo un canal o una palabra.</li>
<li>En el feed de Shorts, Shoo <a href="../saltar-shorts-de-un-canal/">salta los videos del canal bloqueado</a> si conoce su @identificador. Un enlace directo se reproduce normalmente.</li>
<li>Las playlists y los mixes que abres quedan como están.</li>
</ul>

<h2>¿BlockTube sigue funcionando en Chrome?</h2>
<p>El 25 de noviembre de 2026 su ficha en Chrome Web Store seguía publicada, con la versión 0.4.8 del 9 de febrero de 2026 y 100.000 usuarios. Esa versión usa Manifest V3, así que no le afecta que Chrome desactive las extensiones antiguas. Su versión para Firefox se actualizó por última vez el 20 de febrero de 2026. Si todavía oculta lo que necesitas, no hay motivo para cambiar.</p>
<p><a href="../../shoo/">Más sobre Shoo (en inglés)</a> · Código en GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "alternativa-channel-blocker", "loc": "es", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Alternativa a Channel Blocker para Chrome y Firefox: Shoo para YouTube",
        "h1": "Una alternativa a Channel Blocker que lee tu archivo .save",
        "desc": "Shoo para YouTube bloquea canales y palabras en títulos e importa el .save de Channel Blocker. Gratis y de código abierto. Qué se importa y qué no.",
        "ld": alternative_article("es", "alternativa-channel-blocker", "Una alternativa a Channel Blocker que lee tu archivo .save", CHANNEL_BLOCKER, SHOO_I18N, modified=REVIEW_DATE),
        "body": f"""
<p class="lead">Shoo para YouTube es una extensión gratuita y de código abierto para Chrome y Firefox. Oculta los canales, comentarios y palabras de los títulos que elijas, en los resultados de búsqueda, junto al reproductor y en el feed de Shorts. Lee directamente el archivo .save de Channel Blocker, así que tus canales y tus palabras simples pasan a Shoo. Shoo lo hago yo, y hace menos que Channel Blocker a propósito: no acepta expresiones regulares completas ni bloquea videos sueltos. Si Channel Blocker todavía oculta lo que necesitas, quédate con él.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Agregar a Chrome</a></p>
<p class="small">Gratis y de código abierto, sin cuenta. Shoo no hace solicitudes de red.</p>

<h2>Comparación</h2>
<div class="table">
<table>
<thead><tr><th></th><th>Channel Blocker</th><th>Shoo para YouTube</th></tr></thead>
<tbody>
<tr><td>Precio</td><td>Gratis</td><td>Gratis</td></tr>
<tr><td>Código fuente</td><td>Abierto, BSD-3-Clause</td><td>Abierto, GPL-3.0</td></tr>
<tr><td>Navegadores</td><td>Chrome; para Firefox hay una versión más antigua</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 usuarios, 2,7 con 827 valoraciones, versión 3.0.5 del 5 de agosto de 2024 (datos del 7 de diciembre de 2026)</td><td>Publicado el {SHOO_LIVE_ES}, aún sin valoraciones</td></tr>
<tr><td>Firefox Add-ons</td><td>7.428 usuarios diarios, 3,78 con 197 valoraciones, versión 2.2.4 del 6 de agosto de 2022 (datos del 7 de diciembre de 2026)</td><td><a href="{SHOO_FIREFOX}">Disponible desde el 29 de diciembre de 2026 (0.3.0)</a></td></tr>
<tr><td>Dónde oculta videos</td><td>Inicio, búsqueda y páginas de video</td><td>Resultados de búsqueda y junto al reproductor</td></tr>
<tr><td>Cómo guarda un canal</td><td>Por su nombre</td><td>Por @handle o ID cuando el video enlaza al canal; junto al reproductor, por nombre</td></tr>
<tr><td>Palabras en títulos</td><td>Expresiones regulares</td><td>Palabras, comillas y <code>*</code> al inicio o al final</td></tr>
<tr><td>Patrones para nombres de canal</td><td>Expresiones regulares</td><td>No</td></tr>
<tr><td>Comentarios</td><td>Los oculta por autor o por texto</td><td>Por identificador del canal. Desde la versión 0.3.0 también puedes <a href="../ocultar-comentarios-youtube-por-palabras/">filtrar comentarios por palabras</a>.</td></tr>
<tr><td>Canales que nunca se ocultan</td><td>Sí</td><td>Excepciones para el filtro de palabras</td></tr>
<tr><td>Idiomas de la ficha en la tienda</td><td>Inglés</td><td>Inglés, ruso, español, español (Latinoamérica), portugués (Brasil), alemán</td></tr>
</tbody>
</table>
</div>
<p class="small">Datos de la tienda del 7 de diciembre de 2026, de las páginas de Channel Blocker en Chrome Web Store y <a href="https://addons.mozilla.org/firefox/addon/youtube-cleaner/">Firefox Add-ons</a>. Saqué sus funciones de su <a href="{CHANNEL_BLOCKER['url']}">código en GitHub</a>, que cambió por última vez el 4 de agosto de 2024. Esta página habla de <a href="{CB_STORE}">Channel Blocker</a> de Time Machine Development; en la tienda hay otras extensiones con el mismo nombre. Los números cambian; <a href="{SHOO_GH}/issues">avísame</a> si algo quedó desactualizado.</p>

<h2>Cómo pasar tu lista</h2>
<ol>
<li>Abre los ajustes de Channel Blocker: haz clic en su icono en la barra de Chrome. Ve a "Import/Export" y haz clic en "Export" (Channel Blocker está solo en inglés). Se guarda un archivo como "ChannelBlocker 2026-12-7.save". Hazlo antes de quitar Channel Blocker: al quitar una extensión, su lista se borra.</li>
<li>Instala Shoo. Se abre su página de bienvenida con un cuadro que dice "Suelta aquí el archivo o pega la lista".</li>
<li>Suelta el archivo .save en el cuadro o haz clic en "Elegir archivo".</li>
<li>Shoo muestra cuántos canales y palabras agregó, y cuántas entradas omitió y por qué. "Deshacer la importación" quita solo lo que trajo esa importación.</li>
</ol>
<p>Si ya quitaste Channel Blocker, pega en el mismo cuadro nombres de canales, enlaces o @handles, uno por línea. Más adelante puedes volver a importar desde la página de la lista de Shoo con "Importar archivo". Lo que importas siempre se suma a tu lista.</p>
<p>Lo que se importa: los canales de Blocked Channels, las excepciones de Excluded Channels (a "Las palabras no ocultan estos canales") y las entradas de Blocked Titles que son palabras simples. Lo que no se importa: expresiones regulares complejas y las secciones Blocked Names y Blocked Comments. Shoo muestra cuántas expresiones regulares y cuántas otras entradas omitió. Los ajustes de apariencia de Channel Blocker, como el color y el tamaño del botón, tampoco se importan, y Shoo no los menciona.</p>
<p>Channel Blocker lee cada entrada de Blocked Titles como una expresión regular y la busca en cualquier parte del título, así que "reaction" también oculta "overreaction". En Shoo una palabra se busca desde el comienzo de una palabra: "reaction" oculta "reactions", pero no "overreaction". Las palabras de 3 letras o menos solo cuentan completas. A Shoo le dan igual las mayúsculas.</p>
<p>Channel Blocker guarda nombres. Shoo puede ocultar dos canales con el mismo nombre. Para comentarios y Shorts, abre el canal correcto y pulsa "Es este canal" para guardar su @identificador.</p>
{shot("es", 3, "Página de bienvenida de Shoo con el cuadro de importación y el resultado de una importación")}

<h2>Cómo funciona Shoo</h2>
<p>Donde Channel Blocker pone su botón en el video, Shoo muestra ⊘ al pasar el cursor por un video en los resultados de búsqueda o junto al reproductor. Haz clic y los videos de ese canal se van de la página al instante, con Deshacer donde hiciste clic. En la página de un video o de un canal, "Ocultar videos de este canal" está junto al botón de suscribirse.</p>
<p>Channel Blocker guarda tu lista en su página de ajustes. La de Shoo se abre desde su menú con "Editar la lista": puedes buscar en ella, editar las palabras ahí mismo y exportarla a un archivo.</p>
<p>"Mostrar lo oculto en esta página", en el menú de Shoo, trae de vuelta los videos ocultos, atenuados, con el motivo de cada uno. Más sobre las palabras: <a href="../bloquear-videos-youtube-por-palabras-clave/">Cómo bloquear videos de YouTube con ciertas palabras en el título</a>.</p>
<p>Cuando Shoo nota que YouTube cambió algo y los videos ocultos pueden volver, su icono muestra "!" y el menú dice dónde.</p>

<h2>Lo que Shoo no hace</h2>
<ul>
<li>Sin expresiones regulares completas (solo palabras, comillas para palabras exactas y <code>*</code> al principio o al final).</li>


<li>Todavía no promete Inicio ni Suscripciones. Promete los resultados de búsqueda, los videos junto al reproductor, los comentarios bajo videos y el feed de Shorts.</li>
<li>En el feed de Shorts, Shoo <a href="../saltar-shorts-de-un-canal/">salta los videos del canal bloqueado</a> si conoce su @identificador. Un enlace directo se reproduce normalmente.</li>
<li>Las playlists y los mixes que abres quedan como están.</li>
</ul>

<h2>¿Channel Blocker sigue funcionando?</h2>
<p>El 7 de diciembre de 2026 su ficha en Chrome Web Store seguía publicada, con la versión 3.0.5 del 5 de agosto de 2024 y 100.000 usuarios. Esa versión usa Manifest V3, así que no le afecta que Chrome desactive las extensiones antiguas. Su código en GitHub cambió por última vez el 4 de agosto de 2024. Entre agosto y octubre de 2026, algunas reseñas dicen que los canales bloqueados siguen apareciendo, y otras responden que funciona después de reiniciar el navegador. No lo probé con el YouTube actual.</p>
<p><a href="../../shoo/">Más sobre Shoo (en inglés)</a> · Código en GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "bloquear-canal-youtube-busqueda", "loc": "es", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Cómo bloquear un canal de YouTube en la búsqueda (PC)",
        "h1": "Cómo bloquear un canal de YouTube en los resultados de búsqueda en PC",
        "desc": "La búsqueda de YouTube no tiene opción en el menú ⋮ para decir que no te interesa un canal. En Chrome, Shoo para YouTube lo bloquea con un clic. Gratis.",
        "ld": shoo_question("es", "bloquear-canal-youtube-busqueda", "Cómo bloquear un canal de YouTube en los resultados de búsqueda en PC", "La búsqueda de YouTube no tiene opción en el menú ⋮ para decir que no te interesa un canal. En Chrome, Shoo para YouTube lo bloquea con un clic. Gratis.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, creador de Shoo</p>
<p class="lead">En un resultado de búsqueda de YouTube, el menú ⋮ no tiene ninguna opción para decir que no te interesa un video o su canal. Esa opción aparece en los videos junto al reproductor, y la <a href="https://support.google.com/youtube/answer/6342839?hl=es">Ayuda de YouTube</a> la describe como una forma de ajustar tus recomendaciones. En PC, una extensión puede bloquear un canal en los resultados de búsqueda. En Chrome, Shoo para YouTube agrega un botón ⊘ a los videos de la búsqueda, y un clic oculta los videos de ese canal en la página.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Agregar a Chrome</a></p>
{shot("es", 1, "Resultados de búsqueda de YouTube con el botón ⊘ de Shoo junto al nombre de un canal", lazy=False)}

<h2>Pasos</h2>
<ol>
<li>Instala <a href="{SHOO_STORE}">Shoo para YouTube</a> desde Chrome Web Store. Recarga las pestañas de YouTube que ya tenías abiertas.</li>
<li>Busca lo que sea. Pasa el cursor por un video del canal que no quieres ver y haz clic en ⊘.</li>
<li>Los videos de ese canal se van de la página al instante. Donde estaba el video, una línea dice "Shoo ocultó los videos de" y el nombre del canal, con un botón Deshacer por si te equivocaste.</li>
<li>A partir de ahí, Shoo oculta ese canal en tus búsquedas y en la columna junto al reproductor.</li>
</ol>
<p>En la página de un video, "Ocultar videos de este canal" está junto al nombre del canal. El video sigue reproduciéndose. Si prefieres bloquear videos por palabras del título, mira <a href="../bloquear-videos-youtube-por-palabras-clave/">Cómo bloquear videos de YouTube con ciertas palabras en el título</a>.</p>
{shot("es", 2, "Resultados de búsqueda después de que Shoo ocultó un canal, con Deshacer en su lugar")}

<h2>Lo que no hace</h2>
<ul>
<li>El estante de Shorts de la búsqueda no dice quién publicó cada Short, así que ahí pueden seguir apareciendo Shorts de un canal bloqueado. Las palabras del título sí funcionan en ese estante.</li>
<li>En el feed de Shorts, Shoo <a href="../saltar-shorts-de-un-canal/">salta los videos del canal bloqueado</a> si conoce su @identificador. Un enlace directo se reproduce normalmente.</li>
<li>Junto al reproductor, YouTube muestra solo el nombre del canal. Ahí Shoo puede ocultar también otro canal con el mismo nombre, y se le escapa un canal que cambió de nombre hasta que lo ve en la búsqueda.</li>
<li>Las playlists y los mixes que abres quedan como están.</li>
<li>La página del propio canal sigue mostrando sus videos: fuiste ahí a propósito.</li>
</ul>
<p>La lista completa de límites está en la <a href="../../shoo/">página de Shoo</a> (en inglés).</p>

<h2>Otras extensiones</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 usuarios, última actualización: 9 de febrero de 2026) también bloquea canales, y además títulos, IDs de video y comentarios, con palabras clave o expresiones regulares. <a href="{CB_STORE}">Channel Blocker</a> (100.000 usuarios, última actualización: 5 de agosto de 2024) bloquea canales, palabras en títulos y comentarios, con expresiones regulares. Datos de Chrome Web Store del 6 de diciembre de 2026. Shoo importa de ambos los canales y las palabras simples de los títulos. Las expresiones regulares, los videos sueltos, los filtros de comentarios, las excepciones y los filtros en JavaScript de BlockTube se quedan fuera (<a href="../alternativa-blocktube/">pasar de BlockTube</a>, <a href="../alternativa-channel-blocker/">pasar de Channel Blocker</a>).</p>

<h2>Preguntas</h2>
<h3>¿Cómo desbloqueo un canal?</h3>
<p>Abre el menú de Shoo, elige "Editar la lista" y haz clic en "Dejar de ocultar este canal" en su fila.</p>
<h3>¿Y el bloqueo del propio YouTube?</h3>
<p>Sirve para el chat en vivo, los comentarios y las menciones: dejas de ver ahí los mensajes de ese canal. La <a href="https://support.google.com/youtube/answer/7663906?hl=es">Ayuda de YouTube</a> no dice nada de sus videos en la búsqueda.</p>
<h3>¿Funciona en un televisor o en la app de YouTube?</h3>
<p>No. Shoo para YouTube funciona en youtube.com, en Chrome de escritorio.</p>

<p>Shoo para YouTube es gratis y de código abierto (<a href="{SHOO_GH}">GPL-3.0 en GitHub</a>). Tu lista se queda en Chrome, en tu equipo, y la extensión no hace solicitudes de red.</p>
""",
        "faq": [],
    },
    {
        "slug": "bloquear-videos-youtube-por-palabras-clave", "loc": "es", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Cómo bloquear videos de YouTube por palabras en el título",
        "h1": "Cómo bloquear videos de YouTube con ciertas palabras en el título",
        "desc": "Bloquea videos de YouTube por palabras clave: agrega una palabra y los videos con ella en el título desaparecen de la búsqueda. Cómo hacerlo en Chrome con Shoo.",
        "ld": shoo_question("es", "bloquear-videos-youtube-por-palabras-clave", "Cómo bloquear videos de YouTube con ciertas palabras en el título", "Bloquea videos de YouTube por palabras clave: agrega una palabra y los videos con ella en el título desaparecen de la búsqueda. Cómo hacerlo en Chrome con Shoo.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, creador de Shoo</p>
<p class="lead">En YouTube, el menú ⋮ de un resultado de búsqueda no tiene ninguna opción para decir que no te interesa un video o su canal. La <a href="https://support.google.com/youtube/answer/6342839?hl=es">Ayuda de YouTube</a> no dice nada sobre bloquear videos con ciertas palabras en el título. En PC, eso lo hace una extensión. En Chrome, Shoo para YouTube oculta todos los videos cuyo título tenga una palabra o frase de tu lista, en los resultados de búsqueda y junto al reproductor.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Agregar a Chrome</a></p>

<h2>Pasos</h2>
<ol>
<li>Instala <a href="{SHOO_STORE}">Shoo para YouTube</a> desde Chrome Web Store. Recarga las pestañas de YouTube que ya tenías abiertas.</li>
<li>Haz clic en el icono de extensiones de la barra de Chrome, abre Shoo y elige "Editar la lista".</li>
<li>Escribe una palabra o frase en "Agregar una palabra o frase" y haz clic en Agregar.</li>
</ol>
{shot("es", 5, "Página de la lista de Shoo con canales y palabras ocultos")}

<h2>Qué títulos oculta una palabra</h2>
<p>Las mayúsculas no importan. Una palabra también bloquea las palabras más largas que empiezan con ella: "spoiler" oculta "spoilers". Las palabras de 3 letras o menos tienen que coincidir completas, así que "GTA" oculta "GTA 6" pero no "GTAV". Una frase necesita sus palabras seguidas: "final de temporada" oculta "Final de temporada: reacción" pero no "La temporada final". En "Palabras completas, * y prueba de título" también puedes usar comillas (<code>"curso"</code>) y <code>*</code> al principio o al final (<code>*gol</code>).</p>
<p>Las palabras también funcionan en el estante de Shorts de la búsqueda, donde no se pueden reconocer canales: esas tarjetas no dicen quién las publicó.</p>
<p>Para ver qué atraparon tus palabras, haz clic en "Mostrar lo oculto en esta página" en el menú de Shoo. Cada video vuelve atenuado con su motivo, una palabra o un canal, y un botón que quita esa palabra o ese canal de tu lista.</p>

<h2>Lo que no hace</h2>
<ul>
<li>El filtro de títulos ignora miniaturas y descripciones.</li>
<li>Las palabras del título no saltan videos en el feed de Shorts.</li>
<li>Por identificador del canal. Desde la versión 0.3.0 también puedes <a href="../ocultar-comentarios-youtube-por-palabras/">filtrar comentarios por palabras</a>.</li>
<li>Las playlists y los mixes que abres quedan como están.</li>
</ul>
<p>La lista completa de límites está en la <a href="../../shoo/">página de Shoo</a> (en inglés).</p>

<h2>Otras extensiones</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 usuarios, última actualización: 9 de febrero de 2026) también bloquea por título, y además canales, IDs de video y comentarios, con palabras clave o expresiones regulares. <a href="{CB_STORE}">Channel Blocker</a> (100.000 usuarios, última actualización: 5 de agosto de 2024) bloquea palabras en títulos, canales y comentarios, con expresiones regulares. Datos de Chrome Web Store del 6 de diciembre de 2026. Shoo importa de ambos las palabras simples de los títulos y los canales. Las expresiones regulares, los videos sueltos, los filtros de comentarios, las excepciones y los filtros en JavaScript de BlockTube se quedan fuera (<a href="../alternativa-blocktube/">pasar de BlockTube</a>, <a href="../alternativa-channel-blocker/">pasar de Channel Blocker</a>).</p>

<h2>Preguntas</h2>
<h3>¿Puede bloquear videos hechos con IA?</h3>
<p>Por sí solo, no. La etiqueta de IA de YouTube aparece solo en la página del video, no en la búsqueda. Si esos videos repiten palabras en sus títulos, agrégalas, y <a href="../bloquear-canal-youtube-busqueda/">bloquea con ⊘ cada canal</a> que los publica.</p>
<h3>¿Puedo bloquear spoilers?</h3>
<p>Agrega el nombre de la serie o del equipo. Desde Shoo 0.3.0 puedes <a href="../ocultar-spoilers-youtube/">poner un plazo de 7 o 30 días</a>. En versiones anteriores, elimina la palabra a mano.</p>

<p>Shoo para YouTube es gratis y de código abierto (<a href="{SHOO_GH}">GPL-3.0 en GitHub</a>). Tu lista se queda en Chrome, en tu equipo, y la extensión no hace solicitudes de red.</p>
""",
        "faq": [],
    },
    {
        "slug": "alternativa-blocktube", "loc": "pt-BR", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Alternativa ao BlockTube para Chrome e Firefox: Shoo para YouTube",
        "h1": "Uma alternativa ao BlockTube que importa sua lista",
        "desc": "O Shoo bloqueia canais do YouTube e palavras nos títulos e importa seu blocktube_backup.json. Gratuito e de código aberto. O que vem junto e o que fica.",
        "ld": blocktube_article("pt-BR", "Uma alternativa ao BlockTube que importa sua lista"),
        "body": f"""
<p class="lead">O BlockTube é um bloqueador de YouTube gratuito e de código aberto, com expressões regulares, filtros de comentários e filtros em JavaScript. Se ele funciona para você e você usa esses filtros, continue com ele. Eu desenvolvo o Shoo, e ele faz menos de propósito. Ele oculta os canais e as palavras de título que você escolher, nos resultados da pesquisa e ao lado do player. Ali, um botão de bloqueio aparece quando você passa o mouse num vídeo. E ele lê direto o arquivo de backup do BlockTube.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Adicionar ao Chrome</a></p>
<p class="small">Gratuito e de código aberto, sem precisar de conta. O Shoo não faz requisições de rede.</p>

<h2>Comparação</h2>
<div class="table">
<table>
<thead><tr><th></th><th>BlockTube</th><th>Shoo para YouTube</th></tr></thead>
<tbody>
<tr><td>Preço</td><td>Gratuito</td><td>Gratuito</td></tr>
<tr><td>Código-fonte</td><td>Aberto, GPL-3.0</td><td>Aberto, GPL-3.0</td></tr>
<tr><td>Navegadores</td><td>Chrome, Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 usuários, 3,9 com 832 avaliações, versão 0.4.8 de 9 de fevereiro de 2026 (dados de 25 de novembro de 2026)</td><td>No ar desde {SHOO_LIVE_PT}, ainda sem avaliações</td></tr>
<tr><td>Firefox Add-ons</td><td>34.527 usuários por dia, 3,87 com 538 avaliações, atualizado em 20 de fevereiro de 2026 (dados de 25 de novembro de 2026)</td><td><a href="{SHOO_FIREFOX}">No ar desde 29 de dezembro de 2026 (0.3.0)</a></td></tr>
<tr><td>Canais</td><td>Sim</td><td>Sim</td></tr>
<tr><td>Palavras no título</td><td>Palavras simples ou expressões regulares</td><td>Palavras, aspas e <code>*</code> no início ou no fim</td></tr>
<tr><td>Vídeos avulsos</td><td>Sim</td><td>Não</td></tr>
<tr><td>Filtro por duração</td><td>Sim</td><td>Não</td></tr>
<tr><td>Filtros de comentários</td><td>Sim</td><td>Por identificador do canal. A partir da versão 0.3.0 você pode <a href="../ocultar-comentarios-youtube-por-palavras/">filtrar comentários por palavras</a>.</td></tr>
<tr><td>Filtros em JavaScript</td><td>Sim</td><td>Não</td></tr>
<tr><td>Idiomas da página na loja</td><td>Inglês (Estados Unidos)</td><td>Inglês, russo, espanhol, espanhol (América Latina), português (Brasil), alemão</td></tr>
</tbody>
</table>
</div>

<p class="small">Números da loja de 25 de novembro de 2026, das páginas do BlockTube na Chrome Web Store e no Firefox Add-ons. Vi o que o BlockTube faz no código dele no GitHub (versão de 7 de fevereiro de 2026). Os números mudam; <a href="{SHOO_GH}/issues">me avise</a> se algo aqui estiver desatualizado.</p>

<h2>Como levar sua lista</h2>
<ol>
<li>No BlockTube, abra as configurações e exporte. Ele salva um arquivo chamado blocktube_backup.json. Faça isso antes de remover o BlockTube: ao remover uma extensão, a lista dela é apagada.</li>
<li>Instale o Shoo. A página de boas-vindas abre com uma caixa que diz "Solte o arquivo aqui ou cole a lista".</li>
<li>Solte o blocktube_backup.json na caixa ou clique em "Escolher arquivo".</li>
<li>O Shoo mostra quantos canais e palavras adicionou, e quantas entradas ignorou e por quê. "Desfazer importação" remove só o que veio nessa importação.</li>
</ol>
<p>Se o BlockTube já foi removido, cole na mesma caixa links de canais, @handles ou nomes, um por linha. Depois você pode importar de novo pela página da lista do Shoo, em "Importar arquivo". O que você importa sempre se soma à sua lista.</p>
<p>O Shoo importa nomes e IDs de canais. Coloca palavras simples de títulos entre aspas para buscar palavras inteiras e converte alguns padrões simples. Confira as omissões no resumo. Filtros de duração, vídeos individuais, comentários e JavaScript ficam no BlockTube.</p>
<p>Canais que você bloqueou pelo menu do BlockTube no YouTube costumam chegar com o nome, porque o BlockTube grava o nome ao lado do ID. Canais cujo ID você digitou nas configurações chegam só com o ID, e a importação do Shoo diz quantos são. No começo, o Shoo não os reconhece na maioria dos lugares. Se um vídeo deles ainda aparecer, oculte-o uma vez e o Shoo vai lembrar do canal.</p>
{shot("pt-BR", 3, "Página de boas-vindas do Shoo depois de importar uma lista: Canais adicionados: 279, palavras: 3, e Desfazer importação")}

<h2>Como o Shoo funciona</h2>
<p>Quando você passa o mouse num vídeo nos resultados da pesquisa ou ao lado do player, aparece ⊘. Clique e os vídeos desse canal saem da página na hora, com Desfazer onde você clicou. Na página de um vídeo, "Ocultar vídeos deste canal" fica ao lado do nome do canal, e o vídeo continua tocando.</p>
<p>No lugar de expressões regulares, as palavras seguem duas regras. Uma palavra também oculta palavras mais longas que começam com ela, e palavras de até 3 letras só contam inteiras.</p>
<p>No menu do Shoo, "Mostrar ocultos nesta página" traz os vídeos ocultos de volta, esmaecidos. Cada um mostra o motivo e um botão que tira aquele canal ou palavra da sua lista.</p>
<p>Quando o Shoo percebe que o YouTube mudou algo e os vídeos ocultos podem voltar, o ícone dele mostra "!" e o menu diz onde.</p>

<h2>O que o Shoo não faz</h2>
<ul>
<li>Sem expressões regulares completas (só palavras, aspas para palavras inteiras e <code>*</code> no começo ou no fim).</li>
<li>Sem filtros de duração ou JavaScript.</li>
<li>Não oculta um vídeo avulso, só um canal ou uma palavra.</li>
<li>No feed de Shorts, o Shoo <a href="../pular-shorts-de-um-canal/">pula vídeos do canal bloqueado</a> quando conhece o @identificador. Links diretos abrem normalmente.</li>
<li>Playlists e mixes que você abre ficam como estão.</li>
</ul>

<h2>O BlockTube ainda funciona no Chrome?</h2>
<p>Em 25 de novembro de 2026, a página dele na Chrome Web Store estava no ar, com a versão 0.4.8 de 9 de fevereiro de 2026 e 100.000 usuários. Essa versão usa Manifest V3, então o desligamento das extensões antigas no Chrome não a afeta. A versão para Firefox foi atualizada pela última vez em 20 de fevereiro de 2026. Se ele ainda oculta o que você precisa, não há motivo para trocar.</p>
<p><a href="../../shoo/">Mais sobre o Shoo (em inglês)</a> · Código no GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "alternativa-channel-blocker", "loc": "pt-BR", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Alternativa ao Channel Blocker para Chrome e Firefox: Shoo para YouTube",
        "h1": "Uma alternativa ao Channel Blocker que lê seu arquivo .save",
        "desc": "O Shoo para YouTube bloqueia canais e palavras nos títulos e importa o .save do Channel Blocker. Grátis e de código aberto. O que vem junto e o que fica.",
        "ld": alternative_article("pt-BR", "alternativa-channel-blocker", "Uma alternativa ao Channel Blocker que lê seu arquivo .save", CHANNEL_BLOCKER, SHOO_I18N, modified=REVIEW_DATE),
        "body": f"""
<p class="lead">O Shoo para YouTube é uma extensão gratuita e de código aberto para Chrome e Firefox. Ele oculta os canais, comentários e palavras de título que você escolher, nos resultados da pesquisa, ao lado do player e no feed de Shorts. Ele lê direto o arquivo .save do Channel Blocker, então seus canais e suas palavras simples vêm junto. Eu desenvolvo o Shoo, e ele faz menos que o Channel Blocker, de propósito: não aceita expressões regulares completas nem bloqueia vídeos avulsos. Se o Channel Blocker ainda oculta o que você precisa, continue com ele.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Adicionar ao Chrome</a></p>
<p class="small">Gratuito e de código aberto, sem precisar de conta. O Shoo não faz requisições de rede.</p>

<h2>Comparação</h2>
<div class="table">
<table>
<thead><tr><th></th><th>Channel Blocker</th><th>Shoo para YouTube</th></tr></thead>
<tbody>
<tr><td>Preço</td><td>Gratuito</td><td>Gratuito</td></tr>
<tr><td>Código-fonte</td><td>Aberto, BSD-3-Clause</td><td>Aberto, GPL-3.0</td></tr>
<tr><td>Navegadores</td><td>Chrome; para Firefox há uma versão mais antiga</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 usuários, 2,7 com 827 avaliações, versão 3.0.5 de 5 de agosto de 2024 (dados de 7 de dezembro de 2026)</td><td>No ar desde {SHOO_LIVE_PT}, ainda sem avaliações</td></tr>
<tr><td>Firefox Add-ons</td><td>7.428 usuários por dia, 3,78 com 197 avaliações, versão 2.2.4 de 6 de agosto de 2022 (dados de 7 de dezembro de 2026)</td><td><a href="{SHOO_FIREFOX}">No ar desde 29 de dezembro de 2026 (0.3.0)</a></td></tr>
<tr><td>Onde oculta vídeos</td><td>Início, pesquisa e páginas de vídeo</td><td>Resultados da pesquisa e ao lado do player</td></tr>
<tr><td>Como guarda um canal</td><td>Pelo nome</td><td>Pelo @handle ou ID quando o vídeo tem link para o canal; ao lado do player, pelo nome</td></tr>
<tr><td>Palavras no título</td><td>Expressões regulares</td><td>Palavras, aspas e <code>*</code> no início ou no fim</td></tr>
<tr><td>Padrões para nomes de canal</td><td>Expressões regulares</td><td>Não</td></tr>
<tr><td>Comentários</td><td>Oculta por autor ou por texto</td><td>Por identificador do canal. A partir da versão 0.3.0 você pode <a href="../ocultar-comentarios-youtube-por-palavras/">filtrar comentários por palavras</a>.</td></tr>
<tr><td>Canais que nunca são ocultados</td><td>Sim</td><td>Exceções para o filtro de palavras</td></tr>
<tr><td>Idiomas da página na loja</td><td>Inglês</td><td>Inglês, russo, espanhol, espanhol (América Latina), português (Brasil), alemão</td></tr>
</tbody>
</table>
</div>
<p class="small">Números da loja de 7 de dezembro de 2026, das páginas do Channel Blocker na Chrome Web Store e no <a href="https://addons.mozilla.org/firefox/addon/youtube-cleaner/">Firefox Add-ons</a>. Vi o que ele faz no <a href="{CHANNEL_BLOCKER['url']}">código no GitHub</a>, alterado pela última vez em 4 de agosto de 2024. Esta página fala do <a href="{CB_STORE}">Channel Blocker</a> da Time Machine Development; na loja há outras extensões com o mesmo nome. Os números mudam; <a href="{SHOO_GH}/issues">me avise</a> se algo aqui estiver desatualizado.</p>

<h2>Como levar sua lista</h2>
<ol>
<li>Abra as configurações do Channel Blocker: clique no ícone dele na barra do Chrome. Vá em "Import/Export" e clique em "Export" (o Channel Blocker só existe em inglês). Ele salva um arquivo como "ChannelBlocker 2026-12-7.save". Faça isso antes de remover o Channel Blocker: ao remover uma extensão, a lista dela é apagada.</li>
<li>Instale o Shoo. A página de boas-vindas abre com uma caixa que diz "Solte o arquivo aqui ou cole a lista".</li>
<li>Solte o arquivo .save na caixa ou clique em "Escolher arquivo".</li>
<li>O Shoo mostra quantos canais e palavras adicionou, e quantas entradas ignorou e por quê. "Desfazer importação" remove só o que veio nessa importação.</li>
</ol>
<p>Se o Channel Blocker já foi removido, cole na mesma caixa nomes de canais, links ou @handles, um por linha. Depois você pode importar de novo pela página da lista do Shoo, em "Importar arquivo". O que você importa sempre se soma à sua lista.</p>
<p>O que vem junto: os canais de Blocked Channels, as exceções de Excluded Channels (em "As palavras não ocultam estes canais") e as entradas de Blocked Titles que são palavras simples. O que fica para trás: expressões regulares complexas e as seções Blocked Names e Blocked Comments. O Shoo mostra quantas expressões regulares e quantas outras entradas ignorou. As configurações de aparência do Channel Blocker, como cor e tamanho do botão, também ficam para trás, e o Shoo não fala delas.</p>
<p>O Channel Blocker lê cada entrada de Blocked Titles como expressão regular e a procura em qualquer parte do título, então "reaction" também oculta "overreaction". No Shoo, uma palavra é procurada a partir do início de uma palavra: "reaction" oculta "reactions", mas não "overreaction". Palavras de até 3 letras só contam inteiras. O Shoo não diferencia maiúsculas de minúsculas.</p>
<p>O Channel Blocker salva nomes. O Shoo pode ocultar dois canais com o mesmo nome. Para comentários e Shorts, abra o canal certo e clique em "É este canal" para salvar o @identificador.</p>
{shot("pt-BR", 3, "Página de boas-vindas do Shoo com a caixa de importação e o resultado de uma importação")}

<h2>Como o Shoo funciona</h2>
<p>Onde o Channel Blocker põe o botão dele no vídeo, o Shoo mostra ⊘ quando você passa o mouse num vídeo nos resultados da pesquisa ou ao lado do player. Clique e os vídeos desse canal saem da página na hora, com Desfazer onde você clicou. Na página de um vídeo ou de um canal, "Ocultar vídeos deste canal" fica ao lado do botão de se inscrever.</p>
<p>O Channel Blocker guarda sua lista na página de configurações. A do Shoo abre pelo menu dele, em "Editar a lista": dá para pesquisar nela, editar as palavras ali mesmo e exportar a lista para um arquivo.</p>
<p>"Mostrar ocultos nesta página", no menu do Shoo, traz os vídeos ocultos de volta, esmaecidos, com o motivo de cada um. Mais sobre as palavras: <a href="../bloquear-videos-youtube-por-palavras-chave/">Como bloquear vídeos do YouTube com certas palavras no título</a>.</p>
<p>Quando o Shoo percebe que o YouTube mudou algo e os vídeos ocultos podem voltar, o ícone dele mostra "!" e o menu diz onde.</p>

<h2>O que o Shoo não faz</h2>
<ul>
<li>Sem expressões regulares completas (só palavras, aspas para palavras inteiras e <code>*</code> no começo ou no fim).</li>


<li>Ainda não promete o Início nem as Inscrições. Promete os resultados da pesquisa e os vídeos ao lado do player.</li>
<li>No feed de Shorts, o Shoo <a href="../pular-shorts-de-um-canal/">pula vídeos do canal bloqueado</a> quando conhece o @identificador. Links diretos abrem normalmente.</li>
<li>Playlists e mixes que você abre ficam como estão.</li>
</ul>

<h2>O Channel Blocker ainda funciona?</h2>
<p>Em 7 de dezembro de 2026, a página dele na Chrome Web Store estava no ar, com a versão 3.0.5 de 5 de agosto de 2024 e 100.000 usuários. Essa versão usa Manifest V3, então o desligamento das extensões antigas no Chrome não a afeta. O código no GitHub foi alterado pela última vez em 4 de agosto de 2024. Entre agosto e outubro de 2026, algumas avaliações dizem que canais bloqueados continuam aparecendo, e outras respondem que funciona depois de reiniciar o navegador. Não testei o Channel Blocker no YouTube atual.</p>
<p><a href="../../shoo/">Mais sobre o Shoo (em inglês)</a> · Código no GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "bloquear-canal-youtube-pesquisa", "loc": "pt-BR", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Como bloquear um canal do YouTube na pesquisa (PC)",
        "h1": "Como bloquear um canal do YouTube nos resultados da pesquisa no computador",
        "desc": "A pesquisa do YouTube não tem item no menu ⋮ para dizer que um canal não interessa. No Chrome, o Shoo para YouTube o bloqueia com um clique. Grátis.",
        "ld": shoo_question("pt-BR", "bloquear-canal-youtube-pesquisa", "Como bloquear um canal do YouTube nos resultados da pesquisa no computador", "A pesquisa do YouTube não tem item no menu ⋮ para dizer que um canal não interessa. No Chrome, o Shoo para YouTube o bloqueia com um clique. Grátis.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, criador do Shoo</p>
<p class="lead">Num resultado da pesquisa do YouTube, o menu ⋮ não tem item para dizer que você não tem interesse num vídeo ou no canal dele. Esse item aparece nos vídeos ao lado do player, e a <a href="https://support.google.com/youtube/answer/6342839?hl=pt-BR">Central de Ajuda do YouTube</a> o descreve como um jeito de ajustar suas recomendações. No computador, uma extensão pode bloquear um canal nos resultados da pesquisa. No Chrome, o Shoo para YouTube adiciona um botão ⊘ aos vídeos da pesquisa, e um clique oculta os vídeos desse canal na página.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Adicionar ao Chrome</a></p>
{shot("pt-BR", 1, "Resultados da pesquisa do YouTube com o botão ⊘ do Shoo ao lado do nome de um canal", lazy=False)}

<h2>Passo a passo</h2>
<ol>
<li>Instale o <a href="{SHOO_STORE}">Shoo para YouTube</a> pela Chrome Web Store. Recarregue as abas do YouTube que já estavam abertas.</li>
<li>Pesquise qualquer coisa. Passe o mouse num vídeo do canal que você não quer ver e clique em ⊘.</li>
<li>Os vídeos desse canal saem da página na hora. No lugar do vídeo clicado, uma linha diz "O Shoo ocultou os vídeos de" e o nome do canal, com um botão Desfazer caso você tenha clicado no errado.</li>
<li>Daí em diante, o Shoo oculta esse canal nas suas pesquisas e na coluna ao lado do player.</li>
</ol>
<p>Na página de um vídeo, "Ocultar vídeos deste canal" fica ao lado do nome do canal. O vídeo continua tocando. Para bloquear vídeos por palavras no título, veja <a href="../bloquear-videos-youtube-por-palavras-chave/">Como bloquear vídeos do YouTube com certas palavras no título</a>.</p>
{shot("pt-BR", 2, "Resultados da pesquisa depois que o Shoo ocultou um canal, com Desfazer no lugar dele")}

<h2>O que ele não faz</h2>
<ul>
<li>A prateleira de Shorts da pesquisa não diz quem postou cada Short, então Shorts de um canal bloqueado ainda podem aparecer ali. As palavras de título funcionam nessa prateleira.</li>
<li>No feed de Shorts, o Shoo <a href="../pular-shorts-de-um-canal/">pula vídeos do canal bloqueado</a> quando conhece o @identificador. Links diretos abrem normalmente.</li>
<li>Ao lado do player, o YouTube mostra só o nome do canal. Ali o Shoo pode ocultar também outro canal com o mesmo nome, e deixa passar um canal que mudou de nome até vê-lo na pesquisa.</li>
<li>Playlists e mixes que você abre ficam como estão.</li>
<li>A página do próprio canal continua mostrando os vídeos dele: você foi lá de propósito.</li>
</ul>
<p>A lista completa de limites está na <a href="../../shoo/">página do Shoo</a> (em inglês).</p>

<h2>Outras extensões</h2>
<p>O <a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 usuários, última atualização em 9 de fevereiro de 2026) também bloqueia canais, e ainda títulos, IDs de vídeo e comentários, por palavras-chave ou expressões regulares. O <a href="{CB_STORE}">Channel Blocker</a> (100.000 usuários, última atualização em 5 de agosto de 2024) bloqueia canais, palavras de título e comentários, com expressões regulares. Dados da Chrome Web Store de 6 de dezembro de 2026. O Shoo importa dos dois os canais e as palavras simples de título. Expressões regulares, vídeos avulsos, filtros de comentários, exceções e os filtros em JavaScript do BlockTube ficam para trás (<a href="../alternativa-blocktube/">sair do BlockTube</a>, <a href="../alternativa-channel-blocker/">sair do Channel Blocker</a>).</p>

<h2>Perguntas</h2>
<h3>Como desbloqueio um canal?</h3>
<p>Abra o menu do Shoo, escolha "Editar a lista" e clique em "Parar de ocultar este canal" na linha dele.</p>
<h3>E o bloqueio do próprio YouTube?</h3>
<p>Ele serve para o chat ao vivo, os comentários e as menções: você deixa de ver ali as mensagens daquele canal. A <a href="https://support.google.com/youtube/answer/7663906?hl=pt-BR">Central de Ajuda do YouTube</a> não diz nada sobre os vídeos dele na pesquisa.</p>
<h3>Funciona na TV ou no app do YouTube?</h3>
<p>Não. O Shoo para YouTube funciona no youtube.com, no Chrome do computador.</p>

<p>O Shoo para YouTube é gratuito e de código aberto (<a href="{SHOO_GH}">GPL-3.0 no GitHub</a>). Sua lista fica no Chrome, no seu computador, e a extensão não faz requisições de rede.</p>
""",
        "faq": [],
    },
    {
        "slug": "bloquear-videos-youtube-por-palavras-chave", "loc": "pt-BR", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Como bloquear vídeos no YouTube por palavra-chave no título",
        "h1": "Como bloquear vídeos do YouTube com certas palavras no título",
        "desc": "Bloqueie vídeos do YouTube por palavra-chave: adicione uma palavra e os vídeos com ela no título saem da pesquisa. Como fazer no Chrome com o Shoo.",
        "ld": shoo_question("pt-BR", "bloquear-videos-youtube-por-palavras-chave", "Como bloquear vídeos do YouTube com certas palavras no título", "Bloqueie vídeos do YouTube por palavra-chave: adicione uma palavra e os vídeos com ela no título saem da pesquisa. Como fazer no Chrome com o Shoo.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, criador do Shoo</p>
<p class="lead">No YouTube, o menu ⋮ de um resultado da pesquisa não tem item para dizer que você não tem interesse num vídeo ou no canal dele. A <a href="https://support.google.com/youtube/answer/6342839?hl=pt-BR">Central de Ajuda do YouTube</a> não fala nada sobre bloquear vídeos com certas palavras no título. No computador, uma extensão faz isso. No Chrome, o Shoo para YouTube oculta todo vídeo cujo título tem uma palavra ou frase da sua lista, nos resultados da pesquisa e ao lado do player.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Adicionar ao Chrome</a></p>

<h2>Passo a passo</h2>
<ol>
<li>Instale o <a href="{SHOO_STORE}">Shoo para YouTube</a> pela Chrome Web Store. Recarregue as abas do YouTube que já estavam abertas.</li>
<li>Clique no ícone de quebra-cabeça na barra de ferramentas do Chrome, abra o Shoo e escolha "Editar a lista".</li>
<li>Digite uma palavra ou frase em "Adicionar palavra ou frase" e clique em Adicionar.</li>
</ol>
{shot("pt-BR", 5, "Página da lista do Shoo com canais e palavras ocultos")}

<h2>Como as palavras são comparadas</h2>
<p>Maiúsculas não importam. Uma palavra também bloqueia palavras mais longas que começam com ela: "spoiler" pega "spoilers". Palavras de até 3 letras precisam bater inteiras, então "GTA" pega "GTA 6", mas não "GTAV". Uma frase precisa das palavras em sequência: "final da temporada" pega "Final da temporada: reação", mas não "A temporada final". Em "Palavras inteiras, * e teste de título" você também pode usar aspas (<code>"curso"</code>) e <code>*</code> no começo ou no fim (<code>*bol</code>).</p>
<p>As palavras também funcionam na prateleira de Shorts da pesquisa, onde os canais não podem ser reconhecidos: esses cards não dizem quem postou.</p>
<p>Para ver o que suas palavras pegaram, clique em "Mostrar ocultos nesta página" no menu do Shoo. Cada vídeo volta esmaecido com o motivo, uma palavra ou um canal, e um botão que tira essa palavra ou esse canal da sua lista.</p>

<h2>O que ele não faz</h2>
<ul>
<li>O filtro de títulos ignora miniaturas e descrições.</li>
<li>As palavras do título não pulam vídeos no feed de Shorts.</li>
<li>Por identificador do canal. A partir da versão 0.3.0 você pode <a href="../ocultar-comentarios-youtube-por-palavras/">filtrar comentários por palavras</a>.</li>
<li>Playlists e mixes que você abre ficam como estão.</li>
</ul>
<p>A lista completa de limites está na <a href="../../shoo/">página do Shoo</a> (em inglês).</p>

<h2>Outras extensões</h2>
<p>O <a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 usuários, última atualização em 9 de fevereiro de 2026) também bloqueia por título, e ainda canais, IDs de vídeo e comentários, por palavras-chave ou expressões regulares. O <a href="{CB_STORE}">Channel Blocker</a> (100.000 usuários, última atualização em 5 de agosto de 2024) bloqueia palavras de título, canais e comentários, com expressões regulares. Dados da Chrome Web Store de 6 de dezembro de 2026. O Shoo importa dos dois as palavras simples de título e os canais. Expressões regulares, vídeos avulsos, filtros de comentários, exceções e os filtros em JavaScript do BlockTube ficam para trás (<a href="../alternativa-blocktube/">sair do BlockTube</a>, <a href="../alternativa-channel-blocker/">sair do Channel Blocker</a>).</p>

<h2>Perguntas</h2>
<h3>Dá para bloquear vídeos feitos com IA?</h3>
<p>Sozinho, não. O selo de IA do YouTube aparece só na página do vídeo, não na pesquisa. Se esses vídeos repetem palavras nos títulos, adicione essas palavras e <a href="../bloquear-canal-youtube-pesquisa/">bloqueie com ⊘ cada canal</a> que os posta.</p>
<h3>Dá para bloquear spoilers?</h3>
<p>Adicione o nome da série ou do time. A partir do Shoo 0.3.0 você pode <a href="../ocultar-spoilers-youtube/">definir um prazo de 7 ou 30 dias</a>. Nas versões anteriores, remova a palavra manualmente.</p>

<p>O Shoo para YouTube é gratuito e de código aberto (<a href="{SHOO_GH}">GPL-3.0 no GitHub</a>). Sua lista fica no Chrome, no seu computador, e a extensão não faz requisições de rede.</p>
""",
        "faq": [],
    },
    {
        "slug": "blocktube-alternative", "loc": "de", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "BlockTube-Alternative für Chrome und Firefox: Shoo für YouTube",
        "h1": "Eine BlockTube-Alternative, die deine Liste übernimmt",
        "desc": "Shoo blockiert YouTube-Kanäle und Wörter in Titeln und importiert deine blocktube_backup.json. Kostenlos und Open Source. Was mitkommt und was nicht.",
        "ld": blocktube_article("de", "Eine BlockTube-Alternative, die deine Liste übernimmt"),
        "body": f"""
<p class="lead">BlockTube ist ein kostenloser Open-Source-Blocker für YouTube, mit regulären Ausdrücken, Kommentarfiltern und JavaScript-Filtern. Wenn er bei dir läuft und du diese Filter nutzt, bleib dabei. Ich entwickle Shoo, und es kann absichtlich weniger. Es blendet in den Suchergebnissen und neben dem Player die Kanäle und Titelwörter aus, die du auswählst. Dort erscheint ein Block-Button, wenn du mit der Maus über ein Video fährst. Außerdem liest Shoo deine BlockTube-Sicherung direkt ein.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Zu Chrome hinzufügen</a></p>
<p class="small">Kostenlos und Open Source, kein Konto nötig. Shoo stellt keine Netzwerkanfragen.</p>

<h2>Im Vergleich</h2>
<div class="table">
<table>
<thead><tr><th></th><th>BlockTube</th><th>Shoo für YouTube</th></tr></thead>
<tbody>
<tr><td>Preis</td><td>Kostenlos</td><td>Kostenlos</td></tr>
<tr><td>Quellcode</td><td>Offen, GPL-3.0</td><td>Offen, GPL-3.0</td></tr>
<tr><td>Browser</td><td>Chrome, Firefox</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 Nutzer, 3,9 bei 832 Bewertungen, Version 0.4.8 vom 9. Februar 2026 (Stand: 25. November 2026)</td><td>Seit dem {SHOO_LIVE_DE} im Store, noch keine Bewertungen</td></tr>
<tr><td>Firefox Add-ons</td><td>34.527 Nutzer pro Tag, 3,87 bei 538 Bewertungen, aktualisiert am 20. Februar 2026 (Stand: 25. November 2026)</td><td><a href="{SHOO_FIREFOX}">Seit dem 29. Dezember 2026 im Store (0.3.0)</a></td></tr>
<tr><td>Kanäle</td><td>Ja</td><td>Ja</td></tr>
<tr><td>Titelwörter</td><td>Einfache Wörter oder reguläre Ausdrücke</td><td>Wörter, Anführungszeichen und <code>*</code> am Anfang oder Ende</td></tr>
<tr><td>Einzelne Videos</td><td>Ja</td><td>Nein</td></tr>
<tr><td>Filter nach Videolänge</td><td>Ja</td><td>Nein</td></tr>
<tr><td>Kommentarfilter</td><td>Ja</td><td>Nach Kanal-Handle. Ab 0.3.0 kannst du auch <a href="../youtube-kommentare-nach-woertern-filtern/">Kommentare nach Wörtern filtern</a>.</td></tr>
<tr><td>JavaScript-Filter</td><td>Ja</td><td>Nein</td></tr>
<tr><td>Sprachen der Store-Seite</td><td>Englisch (USA)</td><td>Englisch, Russisch, Spanisch, Spanisch (Lateinamerika), Portugiesisch (Brasilien), Deutsch</td></tr>
</tbody>
</table>
</div>

<p class="small">Store-Zahlen vom 25. November 2026, von den Seiten von BlockTube im Chrome Web Store und bei Firefox Add-ons. Was BlockTube kann, habe ich aus seinem Code auf GitHub gelesen (Version vom 7. Februar 2026). Zahlen ändern sich; <a href="{SHOO_GH}/issues">sag mir Bescheid</a>, wenn hier etwas veraltet ist.</p>

<h2>So ziehst du deine Liste um</h2>
<ol>
<li>Öffne in BlockTube die Einstellungen und exportiere. Du bekommst eine Datei namens blocktube_backup.json. Mach das, bevor du BlockTube entfernst: Mit der Erweiterung wird auch ihre Liste gelöscht.</li>
<li>Installiere Shoo. Die Willkommensseite öffnet sich mit einem Feld: "Datei hierher ziehen oder Liste einfügen".</li>
<li>Zieh blocktube_backup.json in das Feld oder klick auf "Datei auswählen".</li>
<li>Shoo zeigt, wie viele Kanäle und Wörter es hinzugefügt und wie viele Einträge es übersprungen hat, und warum. "Import rückgängig machen" nimmt nur diesen Import zurück.</li>
</ol>
<p>Ist BlockTube schon weg, füg Kanallinks, @Handles oder Namen ins selbe Feld ein, einen pro Zeile. Später kannst du auf Shoos Listenseite mit "Datei importieren" noch einmal importieren. Ein Import ergänzt deine Liste immer.</p>
<p>Shoo übernimmt Kanalnamen und IDs. Einfache Titelwörter setzt es für ganze Treffer in Anführungszeichen. Einige einfache Muster lassen sich umwandeln. Die Zusammenfassung zeigt ausgelassene Regeln. Filter für Videolänge, einzelne Videos, Kommentare und JavaScript bleiben in BlockTube.</p>
<p>Kanäle, die du über BlockTubes Menü auf YouTube blockiert hast, kommen meist mit Namen an, weil BlockTube den Namen neben die ID schreibt. Kanäle, deren ID du in die Einstellungen getippt hast, kommen nur mit ID an, und Shoos Import sagt, wie viele es sind. Anfangs erkennt Shoo sie an den meisten Stellen nicht. Taucht doch ein Video von ihnen auf, blende es einmal aus, und Shoo merkt sich den Kanal.</p>
{shot("de", 3, "Shoos Willkommensseite nach einem Import: Kanäle hinzugefügt: 279, Wörter: 3, und Import rückgängig machen")}

<h2>So funktioniert Shoo</h2>
<p>Fährst du in den Suchergebnissen oder neben dem Player mit der Maus über ein Video, erscheint ⊘. Klick darauf, und die Videos dieses Kanals verschwinden sofort von der Seite. Wo du geklickt hast, steht dann Rückgängig. Auf einer Videoseite steht "Videos dieses Kanals ausblenden" neben dem Kanalnamen, und das Video läuft weiter.</p>
<p>Statt regulärer Ausdrücke gelten für Wörter zwei Regeln. Ein Wort blendet auch längere Wörter aus, die damit beginnen, und Wörter mit bis zu 3 Buchstaben zählen nur als ganzes Wort.</p>
<p>"Hier Ausgeblendetes zeigen" in Shoos Menü holt ausgeblendete Videos blass zurück, jedes mit seinem Grund und einem Button, der diesen Kanal oder dieses Wort von deiner Liste nimmt.</p>
<p>Merkt Shoo, dass YouTube etwas geändert hat und ausgeblendete Videos zurückkommen können, zeigt sein Symbol "!", und das Menü sagt, wo.</p>

<h2>Was Shoo nicht kann</h2>
<ul>
<li>Keine vollständigen regulären Ausdrücke (nur Wörter, Anführungszeichen für ganze Wörter und <code>*</code> am Anfang oder Ende).</li>
<li>Keine Filter für Videolänge oder JavaScript.</li>
<li>Ein einzelnes Video kann es nicht ausblenden, nur einen Kanal oder ein Wort.</li>
<li>Im Shorts-Feed <a href="../shorts-eines-kanals-ueberspringen/">überspringt Shoo Shorts eines gesperrten Kanals</a>, wenn das @Handle bekannt ist. Direkt geöffnete Shorts laufen wie gewohnt.</li>
<li>Playlists und Mixe, die du öffnest, bleiben, wie sie sind.</li>
</ul>

<h2>Funktioniert BlockTube noch in Chrome?</h2>
<p>Am 25. November 2026 war die Seite im Chrome Web Store online, mit Version 0.4.8 vom 9. Februar 2026 und 100.000 Nutzern. Diese Version nutzt Manifest V3. Dass Chrome ältere Erweiterungen abschaltet, betrifft sie also nicht. Die Firefox-Version wurde zuletzt am 20. Februar 2026 aktualisiert. Wenn BlockTube noch ausblendet, was du brauchst, gibt es keinen Grund zu wechseln.</p>
<p><a href="../../shoo/">Mehr über Shoo (auf Englisch)</a> · Code auf GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "channel-blocker-alternative", "loc": "de", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "Alternative zu Channel Blocker für Chrome und Firefox: Shoo für YouTube",
        "h1": "Eine Alternative zu Channel Blocker, die deine .save-Datei liest",
        "desc": "Shoo blockiert YouTube-Kanäle und Wörter in Titeln und importiert die .save-Datei von Channel Blocker. Kostenlos, Open Source. Was mitkommt und was nicht.",
        "ld": alternative_article("de", "channel-blocker-alternative", "Eine Alternative zu Channel Blocker, die deine .save-Datei liest", CHANNEL_BLOCKER, SHOO_I18N, modified=REVIEW_DATE),
        "body": f"""
<p class="lead">Shoo für YouTube ist eine kostenlose Open-Source-Erweiterung für Chrome und Firefox. Sie blendet in den Suchergebnissen, neben dem Player, in Kommentaren und im Shorts-Feed die YouTube-Kanäle und Titelwörter aus, die du auswählst. Die .save-Datei von Channel Blocker liest Shoo direkt ein, deine Kanäle und einfachen Titelwörter kommen also mit. Ich entwickle Shoo, und es kann absichtlich weniger als Channel Blocker: vollständige reguläre Ausdrücke nimmt es nicht an und einzelne Videos blockiert es nicht. Wenn Channel Blocker noch ausblendet, was du brauchst, bleib dabei.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Zu Chrome hinzufügen</a></p>
<p class="small">Kostenlos und Open Source, kein Konto nötig. Shoo stellt keine Netzwerkanfragen.</p>

<h2>Im Vergleich</h2>
<div class="table">
<table>
<thead><tr><th></th><th>Channel Blocker</th><th>Shoo für YouTube</th></tr></thead>
<tbody>
<tr><td>Preis</td><td>Kostenlos</td><td>Kostenlos</td></tr>
<tr><td>Quellcode</td><td>Offen, BSD-3-Clause</td><td>Offen, GPL-3.0</td></tr>
<tr><td>Browser</td><td>Chrome; für Firefox gibt es eine ältere Version</td><td>Chrome, Firefox</td></tr>
<tr><td>Chrome Web Store</td><td>100.000 Nutzer, 2,7 bei 827 Bewertungen, Version 3.0.5 vom 5. August 2024 (Stand: 7. Dezember 2026)</td><td>Seit dem {SHOO_LIVE_DE} im Store, noch keine Bewertungen</td></tr>
<tr><td>Firefox Add-ons</td><td>7.428 Nutzer pro Tag, 3,78 bei 197 Bewertungen, Version 2.2.4 vom 6. August 2022 (Stand: 7. Dezember 2026)</td><td><a href="{SHOO_FIREFOX}">Seit dem 29. Dezember 2026 im Store (0.3.0)</a></td></tr>
<tr><td>Wo es Videos ausblendet</td><td>Startseite, Suche und Videoseiten</td><td>Suchergebnisse und neben dem Player</td></tr>
<tr><td>Wie es sich einen Kanal merkt</td><td>Am Namen</td><td>Am @Handle oder an der ID, wenn das Video auf den Kanal verlinkt; neben dem Player am Namen</td></tr>
<tr><td>Titelwörter</td><td>Reguläre Ausdrücke</td><td>Wörter, Anführungszeichen und <code>*</code> am Anfang oder Ende</td></tr>
<tr><td>Muster für Kanalnamen</td><td>Reguläre Ausdrücke</td><td>Nein</td></tr>
<tr><td>Kommentare</td><td>Blendet sie nach Autor oder Text aus</td><td>Nach Kanal-Handle. Ab 0.3.0 kannst du auch <a href="../youtube-kommentare-nach-woertern-filtern/">Kommentare nach Wörtern filtern</a>.</td></tr>
<tr><td>Kanäle, die nie ausgeblendet werden</td><td>Ja</td><td>Ausnahmen für den Wortfilter</td></tr>
<tr><td>Sprachen der Store-Seite</td><td>Englisch</td><td>Englisch, Russisch, Spanisch, Spanisch (Lateinamerika), Portugiesisch (Brasilien), Deutsch</td></tr>
</tbody>
</table>
</div>
<p class="small">Store-Zahlen vom 7. Dezember 2026, von den Seiten von Channel Blocker im Chrome Web Store und bei <a href="https://addons.mozilla.org/firefox/addon/youtube-cleaner/">Firefox Add-ons</a>. Was es kann, habe ich aus seinem <a href="{CHANNEL_BLOCKER['url']}">Code auf GitHub</a> gelesen, zuletzt geändert am 4. August 2024. Gemeint ist <a href="{CB_STORE}">Channel Blocker</a> von Time Machine Development; im Store gibt es weitere Erweiterungen mit diesem Namen. Zahlen ändern sich; <a href="{SHOO_GH}/issues">sag mir Bescheid</a>, wenn hier etwas veraltet ist.</p>

<h2>So ziehst du deine Liste um</h2>
<ol>
<li>Öffne die Einstellungen von Channel Blocker: Klick auf sein Symbol in der Chrome-Symbolleiste. Geh zu "Import/Export" und klick auf "Export" (Channel Blocker gibt es nur auf Englisch). Du bekommst eine Datei wie "ChannelBlocker 2026-12-7.save". Mach das, bevor du Channel Blocker entfernst: Mit der Erweiterung wird auch ihre Liste gelöscht.</li>
<li>Installiere Shoo. Die Willkommensseite öffnet sich mit einem Feld: "Datei hierher ziehen oder Liste einfügen".</li>
<li>Zieh die .save-Datei in das Feld oder klick auf "Datei auswählen".</li>
<li>Shoo zeigt, wie viele Kanäle und Wörter es hinzugefügt und wie viele Einträge es übersprungen hat, und warum. "Import rückgängig machen" nimmt nur diesen Import zurück.</li>
</ol>
<p>Ist Channel Blocker schon weg, füg Kanalnamen, Links oder @Handles ins selbe Feld ein, einen pro Zeile. Später kannst du auf Shoos Listenseite mit "Datei importieren" noch einmal importieren. Ein Import ergänzt deine Liste immer.</p>
<p>Was mitkommt: die Kanäle aus Blocked Channels, Ausnahmen aus Excluded Channels (unter "Wörter blenden diese Kanäle nicht aus") und Einträge aus Blocked Titles, die einfache Wörter sind. Was zurückbleibt: komplexe reguläre Ausdrücke sowie Blocked Names und Blocked Comments. Shoo zeigt, wie viele reguläre Ausdrücke und wie viele andere Einträge es übersprungen hat. Die Darstellungseinstellungen von Channel Blocker, etwa Farbe und Größe des Buttons, bleiben ebenfalls zurück, und Shoo erwähnt sie nicht.</p>
<p>Channel Blocker liest jeden Eintrag in Blocked Titles als regulären Ausdruck und sucht ihn überall im Titel, deshalb blendet "reaction" auch "overreaction" aus. In Shoo greift ein Wort ab einem Wortanfang: "reaction" blendet "reactions" aus, aber nicht "overreaction". Wörter mit bis zu 3 Buchstaben zählen nur als ganzes Wort. Groß- und Kleinschreibung unterscheidet Shoo nicht.</p>
<p>Channel Blocker speichert Namen. Shoo kann zwei gleichnamige Kanäle ausblenden. Öffne für Kommentare und Shorts den richtigen Kanal und wähle "Das ist der Kanal", um das @Handle zu speichern.</p>
{shot("de", 3, "Shoos Willkommensseite mit dem Importfeld und dem Ergebnis eines Imports")}

<h2>So funktioniert Shoo</h2>
<p>Wo Channel Blocker seinen Button aufs Video setzt, zeigt Shoo ⊘, wenn du in den Suchergebnissen oder neben dem Player mit der Maus über ein Video fährst. Klick darauf, und die Videos dieses Kanals verschwinden sofort von der Seite. Wo du geklickt hast, steht dann Rückgängig. Auf einer Video- oder Kanalseite steht "Videos dieses Kanals ausblenden" neben dem Abo-Button.</p>
<p>Channel Blocker hat deine Liste auf seiner Einstellungsseite. Shoos Liste öffnest du über sein Menü mit "Liste bearbeiten": Du kannst darin suchen, Wörter direkt in der Zeile ändern und die Liste in eine Datei exportieren.</p>
<p>"Hier Ausgeblendetes zeigen" in Shoos Menü holt ausgeblendete Videos blass zurück, jedes mit seinem Grund. Mehr zu Wörtern: <a href="../youtube-videos-nach-stichwoertern-blockieren/">So blockierst du YouTube-Videos mit bestimmten Wörtern im Titel</a>.</p>
<p>Merkt Shoo, dass YouTube etwas geändert hat und ausgeblendete Videos zurückkommen können, zeigt sein Symbol "!", und das Menü sagt, wo.</p>

<h2>Was Shoo nicht kann</h2>
<ul>
<li>Keine vollständigen regulären Ausdrücke (nur Wörter, Anführungszeichen für ganze Wörter und <code>*</code> am Anfang oder Ende).</li>


<li>Startseite und Abos verspreche ich noch nicht. Versprochen sind Suchergebnisse, die Videos neben dem Player, Kommentare unter Videos und der Shorts-Feed.</li>
<li>Im Shorts-Feed <a href="../shorts-eines-kanals-ueberspringen/">überspringt Shoo Shorts eines gesperrten Kanals</a>, wenn das @Handle bekannt ist. Direkt geöffnete Shorts laufen wie gewohnt.</li>
<li>Playlists und Mixe, die du öffnest, bleiben, wie sie sind.</li>
</ul>

<h2>Funktioniert Channel Blocker noch?</h2>
<p>Am 7. Dezember 2026 war die Seite im Chrome Web Store online, mit Version 3.0.5 vom 5. August 2024 und 100.000 Nutzern. Diese Version nutzt Manifest V3. Dass Chrome ältere Erweiterungen abschaltet, betrifft sie also nicht. Der Code auf GitHub wurde zuletzt am 4. August 2024 geändert. Von August bis Oktober 2026 schreiben manche in Bewertungen, dass blockierte Kanäle weiter auftauchen, andere antworten, dass es nach einem Neustart des Browsers läuft. Mit dem aktuellen YouTube habe ich Channel Blocker nicht getestet.</p>
<p><a href="../../shoo/">Mehr über Shoo (auf Englisch)</a> · Code auf GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "youtube-kanal-in-der-suche-blockieren", "loc": "de", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "YouTube-Kanal in den Suchergebnissen blockieren (PC)",
        "h1": "So blockierst du einen YouTube-Kanal in den Suchergebnissen am PC",
        "desc": "Im ⋮-Menü der YouTube-Suche kannst du einen Kanal nicht als uninteressant markieren. In Chrome blockiert Shoo für YouTube ihn mit einem Klick. Kostenlos.",
        "ld": shoo_question("de", "youtube-kanal-in-der-suche-blockieren", "So blockierst du einen YouTube-Kanal in den Suchergebnissen am PC", "Im ⋮-Menü der YouTube-Suche kannst du einen Kanal nicht als uninteressant markieren. In Chrome blockiert Shoo für YouTube ihn mit einem Klick. Kostenlos.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, Entwickler von Shoo</p>
<p class="lead">Im ⋮-Menü eines YouTube-Suchergebnisses gibt es keinen Eintrag, mit dem du sagst, dass dich ein Video oder sein Kanal nicht interessiert. Diesen Eintrag haben Videos neben dem Player, und die <a href="https://support.google.com/youtube/answer/6342839?hl=de">YouTube-Hilfe</a> beschreibt ihn als Weg, deine Empfehlungen anzupassen. Am PC kann eine Erweiterung einen Kanal in den Suchergebnissen blockieren. In Chrome setzt Shoo für YouTube einen ⊘-Button auf Videos in der Suche, und ein Klick blendet die Videos dieses Kanals auf der Seite aus.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Zu Chrome hinzufügen</a></p>
{shot("de", 1, "YouTube-Suchergebnisse mit Shoos ⊘-Button neben einem Kanalnamen", lazy=False)}

<h2>Schritte</h2>
<ol>
<li>Installiere <a href="{SHOO_STORE}">Shoo für YouTube</a> aus dem Chrome Web Store. Lade YouTube-Tabs neu, die schon offen waren.</li>
<li>Such nach irgendetwas. Fahr mit der Maus über ein Video des Kanals, den du nicht sehen willst, und klick auf ⊘.</li>
<li>Die Videos dieses Kanals verschwinden sofort von der Seite. Wo das angeklickte Video war, steht "Shoo blendet Videos von … aus" mit dem Kanalnamen, dazu ein Rückgängig-Button, falls du dich verklickt hast.</li>
<li>Ab dann blendet Shoo diesen Kanal in deinen Suchen und in der Spalte neben dem Player aus.</li>
</ol>
<p>Auf einer Videoseite steht "Videos dieses Kanals ausblenden" neben dem Kanalnamen. Das Video läuft weiter. Wenn du Videos lieber nach Wörtern im Titel blockierst, lies <a href="../youtube-videos-nach-stichwoertern-blockieren/">So blockierst du YouTube-Videos mit bestimmten Wörtern im Titel</a>.</p>
{shot("de", 2, "Suchergebnisse, nachdem Shoo einen Kanal ausgeblendet hat, an seiner Stelle Rückgängig")}

<h2>Was es nicht kann</h2>
<ul>
<li>Das Shorts-Regal in der Suche zeigt nicht, wer die einzelnen Shorts gepostet hat. Shorts eines blockierten Kanals können dort also noch auftauchen. Titelwörter wirken in diesem Regal trotzdem.</li>
<li>Im Shorts-Feed <a href="../shorts-eines-kanals-ueberspringen/">überspringt Shoo Shorts eines gesperrten Kanals</a>, wenn das @Handle bekannt ist. Direkt geöffnete Shorts laufen wie gewohnt.</li>
<li>Neben dem Player zeigt YouTube nur Kanalnamen. Dort kann Shoo auch einen anderen Kanal mit gleichem Namen ausblenden, und einen umbenannten Kanal verpasst es, bis es ihn in der Suche sieht.</li>
<li>Playlists und Mixe, die du öffnest, bleiben, wie sie sind.</li>
<li>Auf der Kanalseite selbst bleiben seine Videos sichtbar: Dorthin bist du absichtlich gegangen.</li>
</ul>
<p>Die vollständige Liste der Grenzen steht auf der <a href="../../shoo/">Seite von Shoo</a> (auf Englisch).</p>

<h2>Andere Erweiterungen</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 Nutzer, zuletzt aktualisiert am 9. Februar 2026) blockiert ebenfalls Kanäle, dazu Titel, Video-IDs und Kommentare, mit Stichwörtern oder regulären Ausdrücken. <a href="{CB_STORE}">Channel Blocker</a> (100.000 Nutzer, zuletzt aktualisiert am 5. August 2024) blockiert Kanäle, Titelwörter und Kommentare, mit regulären Ausdrücken. Zahlen aus dem Chrome Web Store vom 6. Dezember 2026. Shoo importiert aus beiden Kanäle und einfache Titelwörter. Reguläre Ausdrücke, einzelne Videos, Kommentarfilter, Ausnahmen und BlockTubes JavaScript-Filter bleiben zurück (<a href="../blocktube-alternative/">Umzug von BlockTube</a>, <a href="../channel-blocker-alternative/">Umzug von Channel Blocker</a>).</p>

<h2>Fragen</h2>
<h3>Wie hole ich einen Kanal zurück?</h3>
<p>Öffne Shoos Menü, wähl "Liste bearbeiten" und klick in seiner Zeile auf "Kanal von der Liste nehmen".</p>
<h3>Und YouTubes eigene Blockierfunktion?</h3>
<p>Sie gilt für Livechats, Kommentare und Erwähnungen: Dort siehst du die Nachrichten dieses Kanals nicht mehr. Über seine Videos in der Suche sagt die <a href="https://support.google.com/youtube/answer/7663906?hl=de">YouTube-Hilfe</a> nichts.</p>
<h3>Funktioniert es auf dem Fernseher oder in der YouTube-App?</h3>
<p>Nein. Shoo für YouTube läuft auf youtube.com in Chrome am Computer.</p>

<p>Shoo für YouTube ist kostenlos und Open Source (<a href="{SHOO_GH}">GPL-3.0 auf GitHub</a>). Deine Liste bleibt in Chrome auf deinem Computer, und die Erweiterung stellt keine Netzwerkanfragen.</p>
""",
        "faq": [],
    },
    {
        "slug": "youtube-videos-nach-stichwoertern-blockieren", "loc": "de", "depth": 2, "product": "shoo", "modified": REVIEW_DATE,
        "title": "YouTube-Videos mit bestimmten Wörtern im Titel blockieren",
        "h1": "So blockierst du YouTube-Videos mit bestimmten Wörtern im Titel",
        "desc": "YouTube-Videos nach Stichwörtern blockieren: Füg ein Wort hinzu, und Videos mit diesem Wort im Titel verschwinden aus der Suche. So geht es in Chrome.",
        "ld": shoo_question("de", "youtube-videos-nach-stichwoertern-blockieren", "So blockierst du YouTube-Videos mit bestimmten Wörtern im Titel", "YouTube-Videos nach Stichwörtern blockieren: Füg ein Wort hinzu, und Videos mit diesem Wort im Titel verschwinden aus der Suche. So geht es in Chrome.", modified=REVIEW_DATE),
        "body": f"""
<p class="small">Timur, Entwickler von Shoo</p>
<p class="lead">Im ⋮-Menü eines YouTube-Suchergebnisses gibt es keinen Eintrag, mit dem du sagst, dass dich ein Video oder sein Kanal nicht interessiert. Zum Blockieren von Videos mit bestimmten Wörtern im Titel sagt die <a href="https://support.google.com/youtube/answer/6342839?hl=de">YouTube-Hilfe</a> nichts. Am PC erledigt das eine Erweiterung. In Chrome blendet Shoo für YouTube jedes Video aus, dessen Titel ein Wort oder eine Phrase von deiner Liste enthält, in den Suchergebnissen und neben dem Player.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Zu Chrome hinzufügen</a></p>

<h2>Schritte</h2>
<ol>
<li>Installiere <a href="{SHOO_STORE}">Shoo für YouTube</a> aus dem Chrome Web Store. Lade YouTube-Tabs neu, die schon offen waren.</li>
<li>Klick auf das Puzzle-Symbol in der Chrome-Symbolleiste, öffne Shoo und wähl "Liste bearbeiten".</li>
<li>Tipp ein Wort oder eine Phrase in "Wort oder Phrase hinzufügen" und klick auf Hinzufügen.</li>
</ol>
{shot("de", 5, "Shoos Listenseite mit ausgeblendeten Kanälen und Titelwörtern")}

<h2>Wie Wörter verglichen werden</h2>
<p>Groß- und Kleinschreibung spielt keine Rolle. Ein Wort blockiert auch längere Wörter, die damit beginnen: "Spoiler" trifft "Spoilern" und "Spoilerwarnung". Wörter mit bis zu 3 Buchstaben müssen als ganzes Wort passen, also trifft "GTA" zwar "GTA 6", aber nicht "GTAV". Eine Phrase braucht ihre Wörter direkt hintereinander: "letzte Folge" trifft "Die letzte Folge im Check", aber nicht "Folge 10, die letzte". Unter "Ganze Wörter, * und Titeltest" gibt es auch Anführungszeichen (<code>"News"</code>) und <code>*</code> am Anfang oder Ende (<code>*ball</code>).</p>
<p>Wörter wirken auch im Shorts-Regal der Suche, wo sich Kanäle nicht erkennen lassen: Diese Karten zeigen nicht, wer sie gepostet hat.</p>
<p>Um zu sehen, was deine Wörter erwischt haben, klick in Shoos Menü auf "Hier Ausgeblendetes zeigen". Jedes Video kommt blass zurück, mit seinem Grund, einem Wort oder einem Kanal, und einem Button, der dieses Wort oder diesen Kanal von deiner Liste nimmt.</p>

<h2>Was es nicht kann</h2>
<ul>
<li>Der Titelfilter ignoriert Vorschaubilder und Beschreibungen.</li>
<li>Titelwörter überspringen keine Videos im Shorts-Feed.</li>
<li>Nach Kanal-Handle. Ab 0.3.0 kannst du auch <a href="../youtube-kommentare-nach-woertern-filtern/">Kommentare nach Wörtern filtern</a>.</li>
<li>Playlists und Mixe, die du öffnest, bleiben, wie sie sind.</li>
</ul>
<p>Die vollständige Liste der Grenzen steht auf der <a href="../../shoo/">Seite von Shoo</a> (auf Englisch).</p>

<h2>Andere Erweiterungen</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100.000 Nutzer, zuletzt aktualisiert am 9. Februar 2026) blockiert ebenfalls nach Titeln, dazu Kanäle, Video-IDs und Kommentare, mit Stichwörtern oder regulären Ausdrücken. <a href="{CB_STORE}">Channel Blocker</a> (100.000 Nutzer, zuletzt aktualisiert am 5. August 2024) blockiert Titelwörter, Kanäle und Kommentare, mit regulären Ausdrücken. Zahlen aus dem Chrome Web Store vom 6. Dezember 2026. Shoo importiert aus beiden einfache Titelwörter und Kanäle. Reguläre Ausdrücke, einzelne Videos, Kommentarfilter, Ausnahmen und BlockTubes JavaScript-Filter bleiben zurück (<a href="../blocktube-alternative/">Umzug von BlockTube</a>, <a href="../channel-blocker-alternative/">Umzug von Channel Blocker</a>).</p>

<h2>Fragen</h2>
<h3>Kann es KI-Videos blockieren?</h3>
<p>Von selbst nicht. YouTubes KI-Hinweis steht nur auf der Videoseite, nicht in der Suche. Wenn solche Videos dieselben Wörter im Titel haben, füg diese Wörter hinzu und <a href="../youtube-kanal-in-der-suche-blockieren/">blockier mit ⊘ jeden Kanal</a>, der sie postet.</p>
<h3>Kann ich Spoiler blockieren?</h3>
<p>Trage den Namen der Serie oder des Teams ein. Ab Shoo 0.3.0 kannst du <a href="../youtube-spoiler-ausblenden/">7 oder 30 Tage einstellen</a>. In älteren Versionen entfernst du den Eintrag selbst.</p>

<p>Shoo für YouTube ist kostenlos und Open Source (<a href="{SHOO_GH}">GPL-3.0 auf GitHub</a>). Deine Liste bleibt in Chrome auf deinem Computer, und die Erweiterung stellt keine Netzwerkanfragen.</p>
""",
        "faq": [],
    },
]





INSTALL_LABELS = {
    "en": "Add {} to Chrome", "ru": "Установить {} в Chrome",
    "es": "Agregar {} a Chrome", "pt-BR": "Adicionar {} ao Chrome", "de": "{} zu Chrome hinzufügen",
}


def guide(product, slug, title, description, body, loc="en"):
    depth = 1 if loc == "en" else 2
    home = "ru/" if loc == "ru" else ""
    target = home + ("shoo/" if product == "shoo" else "")
    image = PRODUCTS[product]["og"].get(loc, PRODUCTS[product]["og"]["en"])
    is_shoo = product == "shoo"
    name = PRODUCTS[product]["brand"]
    store = SHOO_STORE if is_shoo else STORE["chrome"]
    label = INSTALL_LABELS[loc].format(name)
    button = "button primary shoo" if is_shoo else "button primary"
    return {
        "slug": slug, "loc": loc, "depth": depth, "product": product,
        "title": title, "h1": title, "desc": description, "modified": GUIDE_DATE, "faq": [],
        "ld": {
            "@context": "https://schema.org", "@type": "TechArticle", "headline": title,
            "description": description, "inLanguage": loc, "datePublished": GUIDE_DATE,
            "dateModified": GUIDE_DATE, "url": page_url(loc, slug), "author": AUTHOR,
            "image": image,
            "about": {"@type": "SoftwareApplication", "name": f"{name} for YouTube", "url": f"{SITE}/{target}"},
        },
        "body": body.lstrip() + f'<p class="cta"><a class="{button}" href="{store}">{label}</a></p>',
    }


PAGES.extend([
    guide(
        "shoo", "hide-youtube-spoilers",
        "How to hide YouTube spoilers for 7 or 30 days",
        "Set a timer on a title keyword in Shoo for YouTube. Check which titles match and keep a trusted channel visible.",
        f"""
<p class="lead">Watching a series a week behind? In <a href="../shoo/">Shoo for YouTube</a> you can hide the series name until you catch up. The timer requires Shoo 0.3.0 or later in desktop Chrome or Firefox.</p>
<h2>Set a spoiler filter</h2>
<ol>
<li>Open Shoo in the Chrome toolbar and choose <strong>Edit list</strong>.</li>
<li>Under <strong>Words</strong>, enter the name of the show and click <strong>Add</strong>. For a football match, use a team name. A filter for <code>final score</code> alone misses titles that give away the result in numbers.</li>
<li>Next to the entry, choose <strong>For 7 days</strong> or <strong>For 30 days</strong>. Check the date beside the word. Choose <strong>Keep</strong> to remove the timer and keep the rule.</li>
</ol>
{shot("en", 5, "The Words section and channel exceptions in Shoo’s list")}
<h2>Try a title before opening YouTube</h2>
<p>Open <strong>Whole words, * and a title check</strong>. If you added <code>Falcons</code>, paste <code>Falcons vs Tigers highlights</code> into <strong>Check a title</strong>. Compare it with <code>Last night's highlights</code>. The second title gives the filter no team name to match.</p>
<p>The title check ignores channel exceptions. To keep a favorite creator visible, add that channel under <strong>Words don't hide these channels</strong>.</p>
<h2>What can still give away a result?</h2>
<p>Shoo reads text. A score shown only in a thumbnail can still get through. Words also leave the Shorts feed alone. To filter discussions under videos, <a href="../hide-youtube-comments-by-keyword/">turn on comment filtering</a>.</p>
<p>When a rule expires it stops hiding matches. Next time you open the list, you can undo the removal. If the timer is missing, check the installed version at <code>chrome://extensions</code> (Chrome) or <code>about:addons</code> (Firefox).</p>
"""),
    guide(
        "shoo", "hide-youtube-comments-by-keyword",
        "How to hide YouTube comments by keyword in Chrome",
        "Use Shoo’s word list for comments under YouTube videos. See what happens to replies and how to keep filtering titles only.",
        f"""
<p class="lead">To hide comments that mention a plot twist while keeping the rest of the discussion, turn on the comment option in <a href="../shoo/">Shoo for YouTube</a> 0.3.0 or later. It starts off.</p>
<h2>Use your list under videos</h2>
<ol>
<li>Click Shoo in the Chrome toolbar, then <strong>Edit list</strong>.</li>
<li>Under <strong>Words</strong>, add a phrase such as <code>final boss</code>. Review your existing entries too. The setting applies to the whole list.</li>
<li>Select <strong>Also hide comments under videos that contain these words</strong>. Open a regular YouTube video and scroll to its comments.</li>
</ol>
{shot("en", 5, "Shoo’s list of words and channel exceptions")}
<h2>Why did a whole thread disappear?</h2>
<p>When the opening comment matches, Shoo hides the thread with its replies. When only a reply matches, the surrounding conversation stays visible. To inspect a match, open Shoo and select <strong>Show hidden on this page</strong>.</p>
<h2>Can I filter comments alone?</h2>
<p>The same words already <a href="../block-youtube-videos-by-keyword/">filter video titles</a>. Clear the checkbox to keep filtering titles only. Removing the phrase from Words removes it from both places.</p>
<p>The checkbox covers comments under regular videos. Live chat, posts and comments under Shorts are outside its scope. If you want one particular author gone, hiding their channel also affects their videos and <a href="../skip-shorts-by-channel/">their Shorts</a>.</p>
"""),
    guide(
        "shoo", "skip-shorts-by-channel",
        "How to skip YouTube Shorts from one channel",
        "Keep the Shorts feed and skip a specific creator in desktop Chrome. Learn why a direct link still plays and how to undo a block.",
        f"""
<p class="lead">If you still want Shorts from other creators, <a href="../shoo/">Shoo for YouTube</a> can skip the channels you pick. This affects their regular videos in search and beside the player too.</p>
<h2>Choose the creator</h2>
<p>In desktop Chrome or Firefox, open the creator's channel and click <strong>Hide this channel's videos</strong>. In Shoo 0.3.0 or later you can also click ⊘ beside the @handle in the Shorts feed. Use <strong>Undo</strong> if you chose the wrong person.</p>
<p>If you imported a list of names, Shoo may only know the display name. Find the channel on YouTube and click <strong>This is the channel</strong> to save its @handle. Two creators can share a display name.</p>
{shot("en", 1, "The hide button beside a channel in YouTube search results")}
<h2>Why did a Short still play?</h2>
<ul>
<li>Shoo presses YouTube's Next button in the feed. A frame or a moment of audio can play first.</li>
<li>A Short you open directly from a link or thumbnail plays normally.</li>
<li>After three skips in a row Shoo stops. Pass a creator outside your list or reopen Shorts to resume skipping.</li>
</ul>
<p>To watch the previous Short, scroll back up. To restore the channel, open <strong>Edit list</strong> and remove it from Channels. In 0.3.0 you can also use <strong>Skipped in this Shorts session</strong> in the popup.</p>
<p>Title words do not skip clips in the feed. To remove the whole section, see <a href="../hide-youtube-shorts/">how to hide Shorts with Errand</a>.</p>
"""),
    guide(
        "errand", "youtube-subscriptions-only",
        "How to open YouTube straight to Subscriptions",
        "Start YouTube on your subscriptions in desktop Chrome, keep search available and hide the Most relevant shelf.",
        """
<p class="lead">Bookmark <a href="https://www.youtube.com/feed/subscriptions">youtube.com/feed/subscriptions</a> to go straight to channels you follow. Sign in to YouTube first. That bookmark only changes where you start. Clicking the YouTube logo still takes you home.</p>
<h2>Make Home open Subscriptions too</h2>
<ol>
<li>On the welcome screen of <a href="../">Errand for YouTube</a> in desktop Chrome, choose <strong>Subscriptions first</strong>. Reload any YouTube tabs you already had open.</li>
<li>If Errand is already installed, click its toolbar icon and set <strong>Home page</strong> to <strong>Subscriptions</strong>. This changes the destination without switching all your other settings.</li>
<li>Open <a href="https://www.youtube.com/">youtube.com</a> again. Look for <code>/feed/subscriptions</code> in the address bar. Try a search to check that you can still find a channel you don't follow.</li>
</ol>
<h2>What changes in the feed?</h2>
<p>Errand hides the <strong>Most relevant</strong> shelf in Subscriptions when you use this setting. The welcome preset also hides Shorts and recommendations. You can still open a video someone sends you or visit a channel directly.</p>
<img class="shot" src="../assets/search-en.png" alt="YouTube search results with Shorts hidden by Errand" width="1280" height="800" loading="lazy">
<h2>Go back to the usual home page</h2>
<p>Set <strong>Home page</strong> to <strong>YouTube's feed</strong>. For a quick look at the original page, use <strong>Pause 15 min</strong>. If the sidebar beside videos is the distraction, see <a href="../youtube-without-recommendations/">how to hide recommendations</a>.</p>
"""),
    guide(
        "errand", "stop-youtube-after-one-video",
        "How to stop YouTube after one video",
        "Stop autoplay, choose a Close tab prompt or leave the player open. Learn why a playlist can still advance in Chrome.",
        """
<p class="lead">To stop the next suggested video, switch off autoplay in the YouTube player. The tab stays open. If you want a reminder to leave, <a href="../">Errand for YouTube</a> offers a <strong>Close tab</strong> button when the video ends. You choose whether to close it.</p>
<h2>Pick what happens at the end</h2>
<p>Open Errand in the desktop Chrome toolbar and find <strong>When a video ends</strong>.</p>
<ul>
<li><strong>Ask if I got it</strong> stops autoplay and gives you a choice. Choose <strong>Close tab</strong> to leave or <strong>Stay</strong> to keep the page open.</li>
<li><strong>Just stop</strong> stops autoplay without a question. Use this when you want to take notes from a tutorial.</li>
<li><strong>YouTube's autoplay</strong> leaves the next video up to the player.</li>
</ul>
<video class="shot" controls muted playsinline preload="none" poster="../assets/demo-en-poster.jpg" width="1280" height="800" src="../assets/demo-en.mp4"></video>
<h2>Why did another video start?</h2>
<p>Playlists and Mixes have their own queue. To test this, open a single video from search outside a playlist and let it finish. Check that Errand is running and that you chose one of the first two options.</p>
<p>If you see thumbnails over the last seconds of a video, those are separate from autoplay. You can <a href="../hide-youtube-end-screen/">hide the end screen</a> or <a href="../youtube-without-recommendations/">remove the recommendation column</a> separately.</p>
"""),
])


def translated_guides():
    for original in PAGES:
        if original["loc"] != "en" or original["slug"] not in TRANSLATIONS:
            continue
        for loc, fields in TRANSLATIONS[original["slug"]].items():
            slug, title, intro, heading, steps, second, details = fields
            paragraphs = [f'<p class="lead">{html.escape(intro)}</p>',
                          f"<h2>{html.escape(heading)}</h2>", f"<p>{html.escape(steps)}</p>"]
            if original["product"] == "shoo":
                image_number = 1 if original["slug"] == "skip-shorts-by-channel" else 5
                paragraphs.append(shot(loc, image_number, SHOO_NAME[loc]))
            elif original["slug"] == "youtube-subscriptions-only":
                paragraphs.append('<p><a href="https://www.youtube.com/feed/subscriptions">youtube.com/feed/subscriptions</a></p>')
            paragraphs.extend([f"<h2>{html.escape(second)}</h2>", f"<p>{html.escape(details)}</p>"])
            related = []
            for other, versions in TRANSLATIONS.items():
                if other != original["slug"]:
                    other_slug, other_title = versions[loc][:2]
                    related.append(f'<a href="../{other_slug}/">{html.escape(other_title)}</a>')
            paragraphs.append('<p class="guides">' + " ".join(related) + "</p>")
            yield guide(original["product"], slug, title, intro, "\n".join(paragraphs) + "\n", loc)


PAGES.extend(list(translated_guides()))


def page_html(p):
    t = TEXT[p["loc"]]
    prod = PRODUCTS[p.get("product", "errand")]
    store = SHOO_STORE if p.get("product") == "shoo" else STORE["chrome"]
    ff_store = SHOO_FIREFOX if p.get("product") == "shoo" else STORE["firefox"]
    campaign = (LANG_DIR[p["loc"]] + p["slug"]).replace("/", "-")
    tagged = f"{store}?utm_source=errand_site&amp;utm_medium=referral&amp;utm_campaign={campaign}"
    body = p["body"].replace(f'href="{store}"', f'href="{tagged}"')
    ff_tagged = f"{ff_store}?utm_source=errand_site&amp;utm_medium=referral&amp;utm_campaign={campaign}"
    ff_btn = f' <a class="button" href="{ff_tagged}">{FIREFOX_CTA[p["loc"]]}</a>'
    body = re.sub(r'(<p class="cta"><a class="button primary[^"]*" href="[^"]+">[^<]+</a>)(</p>)', rf'\1{ff_btn}\2', body)
    up = "../" * p["depth"]
    url = page_url(p["loc"], p["slug"])
    image_locale = p["loc"] if p["loc"] in prod["og"] else "en"
    img = prod["og"][image_locale]
    faq_html = "".join(f"<h3>{html.escape(q)}</h3><p>{html.escape(a)}</p>" for q, a in p["faq"])
    faq_ld = {
        "@context": "https://schema.org", "@type": "FAQPage", "inLanguage": p["loc"],
        "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p["faq"]],
    }
    if p.get("ld"):
        base_ld = p["ld"]
        ld = ([base_ld, faq_ld] if isinstance(base_ld, dict) else list(base_ld) + [faq_ld]) if p["faq"] else base_ld
    else:
        ld = [
            {
                "@context": "https://schema.org", "@type": "TechArticle", "headline": p["h1"], "description": p["desc"],
                "inLanguage": p["loc"], "datePublished": PUBLISHED, "dateModified": p.get("modified", UPDATED), "url": url, "image": img,
                "author": AUTHOR, "about": prod["about"],
            },
            faq_ld,
        ]
    fam = family(p)
    others = [loc for loc in fam if loc != p["loc"]]
    alts = [(p["loc"], url)] + ([("x-default", url)] if p["loc"] == "en" else [])
    if len(fam) > 1:
        en_url = page_url("en", fam["en"])
        member = [(loc, page_url(loc, fam[loc])) for loc in fam]
        # Google matches hreflang="pt" for Portuguese searchers outside Brazil too; same URL as pt-BR.
        member += [("pt", u) for loc, u in list(member) if loc == "pt-BR"]
        # en pages list en, translations, x-default; translations list en, x-default, then the rest (keeps the old en/ru order).
        alts = member + [("x-default", en_url)] if p["loc"] == "en" else [member[0], ("x-default", en_url)] + member[1:]
    alt_html = "".join(f'\n  <link rel="alternate" hreflang="{h}" href="{u}">' for h, u in alts)
    nav = f'<a href="{prod["gh"]}">GitHub</a>'
    if others and "product" in p:
        if len(fam) == 2:
            langs = f'<a href="{link(p, others[0])}" hreflang="{others[0]}">{LANG_NAME[others[0]]}</a>'
        else:
            langs = " ".join(f'<a href="{link(p, loc)}" hreflang="{loc}" lang="{loc}" title="{LANG_NAME[loc]}">{LANG_CODE[loc]}</a>' for loc in others)
        nav = f"{langs} · {nav}"
    updated = "" if "product" in p else f'<p class="small">{t["updated"]}</p>\n        '
    faq = "" if not p["faq"] else f"""
      <section>
        <h2>{t['faq']}</h2>
        {faq_html}
        <p class="small">{t['free']}</p>
      </section>"""
    if prod.get("footer") and "translate" not in t:
        footer = f"""<a href="{t['home']}">Errand</a> · <a href="{GH}">GitHub</a> · <a href="{GH}/issues">{t['report']}</a>"""
    elif prod.get("footer"):
        footer = f"""<a href="{t['home']}">Errand</a> · <a href="{GH}">GitHub</a> · <a href="{GH}/issues">{t['report']}</a> · <a href="{GH}/issues">{t['translate']}</a> · <a href="{SITE}/breakage/">{t['breakage']}</a>"""
    else:
        footer = p.get("footer") or f"""<a href="{shoo_home(p['loc'])}">Shoo</a> · <a href="{prod['gh']}">GitHub</a> · <a href="{prod['gh']}/issues">{t['report']}</a> · <a href="{t['home']}">Errand</a>"""
    return f"""<!DOCTYPE html>
<html lang="{p['loc']}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(p['title'])}</title>
  <meta name="description" content="{html.escape(p['desc'])}">
  <link rel="canonical" href="{url}">{alt_html}
  <link rel="icon" href="{up}{prod['favicon']}">
  <meta property="og:type" content="{p.get('og_type', 'article')}">
  <meta property="og:title" content="{html.escape(p['title'])}">
  <meta property="og:description" content="{html.escape(p['desc'])}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{img}">
  <meta property="og:image:alt" content="{html.escape(prod['og_alt'][image_locale])}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="{up}style.css">
  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
  <header class="top">
    <a class="brand" href="{shoo_home(p['loc']) if 'brand_href' in prod else t['home']}"><img src="{up}{prod['icon']}" alt="" width="32" height="32"> {prod['brand']}</a>
    <nav>{nav}</nav>
  </header>
  <main>
    <article>
      <section class="hero">
        {updated}<h1>{html.escape(p['h1'])}</h1>
        {body}
      </section>{faq}
    </article>
  </main>
  <footer>{footer}</footer>
</body>
</html>
"""


for p in PAGES:
    folder = os.path.join(ROOT, LANG_DIR[p["loc"]].rstrip("/"), p["slug"])
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "index.html"), "w") as f:
        f.write(page_html(p))
    print(os.path.relpath(os.path.join(folder, "index.html"), ROOT))

urls = [(f"{SITE}/", GUIDE_DATE), (f"{SITE}/ru/", SHOO_PUBLISHED)] + [(f"{SITE}/{u}/", V05_UPDATED) for u in ["breakage", "changes", "ru/changes", "es/changes", "pt-br/changes", "de/changes"]] + [(page_url(p["loc"], p["slug"]), p.get("modified", UPDATED)) for p in PAGES]
with open(os.path.join(ROOT, "sitemap.xml"), "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u, mod in urls:
        f.write(f"  <url><loc>{u}</loc><lastmod>{mod}</lastmod></url>\n")
    f.write("</urlset>\n")
with open(os.path.join(ROOT, "sitemap.txt"), "w", encoding="utf-8") as f:
    for url, _ in urls:
        f.write(url + "\n")
print("sitemap:", len(urls))
