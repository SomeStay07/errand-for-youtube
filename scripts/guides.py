import html
import json
import os
import re
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "docs")
SITE = "https://somestay07.github.io/errand-for-youtube"
GH = "https://github.com/SomeStay07/errand-for-youtube"
PUBLISHED = "2026-11-03"
UPDATED = "2026-11-07"
V05_UPDATED = "2026-11-25"
STORE = {"chrome": "https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg", "firefox": GH, "edge": GH}

SHOO_LIVE = "2026-11-25"
SHOO_PUBLISHED = "2026-11-25"
SHOO_QUESTIONS = "2026-12-06"
SHOO_STORE = "https://chromewebstore.google.com/detail/pcihlbcfalicbiclgcfndjhigpeffbcl"
SHOO_GH = "https://github.com/SomeStay07/shoo-for-youtube"
MONTHS = {
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    "ru": ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
}


def day(iso, loc):
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", iso):
        return iso
    y, m, d = (int(x) for x in iso.split("-"))
    return f"{MONTHS['en'][m - 1]} {d}, {y}" if loc == "en" else f"{d} {MONTHS['ru'][m - 1]} {y}"


SHOO_LIVE_EN = day(SHOO_LIVE, "en")
SHOO_LIVE_RU = day(SHOO_LIVE, "ru")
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
        "og": {"en": f"{SITE}/assets/shoo/screenshot-1.png", "ru": f"{SITE}/assets/shoo/ru/screenshot-1.png"}, "og_alt": {"en": "Shoo for YouTube", "ru": "Shoo для YouTube"},
    },
}


def shot(loc, n, alt, lazy=True):
    src = f"../assets/shoo/screenshot-{n}.png" if loc == "en" else f"../../assets/shoo/ru/screenshot-{n}.png"
    load = ' loading="lazy"' if lazy else ""
    return f'<img class="shot" src="{src}" alt="{html.escape(alt)}" width="1280" height="800"{load}>'


def shoo_app(loc):
    ru = loc == "ru"
    ld = {
        "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Shoo for YouTube", "applicationCategory": "BrowserApplication", "operatingSystem": "Chrome", "inLanguage": loc,
        "description": "Блокирует каналы YouTube и слова в названиях в поиске и рядом с плеером, принимает списки из BlockTube." if ru else "Blocks YouTube channels and title keywords in search and next to the player, and imports BlockTube lists.",
        "url": f"{SITE}/{'ru/' if ru else ''}shoo/", "image": PRODUCTS["shoo"]["og"][loc], "installUrl": SHOO_STORE, "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "license": "https://www.gnu.org/licenses/gpl-3.0.html", "author": AUTHOR, "sameAs": [SHOO_GH],
    }
    if ru:
        ld["alternateName"] = "Shoo для YouTube"
    return ld


def blocktube_article(loc, headline):
    ru = loc == "ru"
    return {
        "@context": "https://schema.org", "@type": "TechArticle", "headline": headline, "inLanguage": loc,
        "url": f"{SITE}/{'ru/zamena-blocktube' if ru else 'blocktube-alternative'}/", "image": PRODUCTS["shoo"]["og"][loc],
        "datePublished": SHOO_PUBLISHED, "dateModified": SHOO_PUBLISHED, "author": AUTHOR,
        "about": {"@type": "SoftwareApplication", "name": "Shoo for YouTube", "url": f"{SITE}/{'ru/' if ru else ''}shoo/"},
        "mentions": {"@type": "SoftwareApplication", "name": "BlockTube", "url": "https://github.com/amitbl/blocktube"},
    }

def shoo_question(loc, slug, headline, desc):
    ru = loc == "ru"
    about = {"@type": "SoftwareApplication", "name": "Shoo for YouTube", "url": f"{SITE}/{'ru/' if ru else ''}shoo/"}
    if ru:
        about["alternateName"] = "Shoo для YouTube"
    return {
        "@context": "https://schema.org", "@type": "TechArticle", "headline": headline, "description": desc, "inLanguage": loc,
        "url": f"{SITE}/{'ru/' if ru else ''}{slug}/", "image": PRODUCTS["shoo"]["og"][loc],
        "datePublished": SHOO_QUESTIONS, "dateModified": SHOO_QUESTIONS, "author": AUTHOR, "about": about,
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
}


PAIRS = {
    "hide-youtube-shorts": "kak-ubrat-shorts-youtube",
    "youtube-without-recommendations": "youtube-bez-rekomendaciy",
    "hide-youtube-end-screen": "kak-ubrat-konechnuyu-zastavku-youtube",
    "shoo": "shoo",
    "blocktube-alternative": "zamena-blocktube",
    "block-youtube-channel-from-search": "kak-ubrat-kanal-iz-poiska-youtube",
    "block-youtube-videos-by-keyword": "kak-zablokirovat-video-po-slovam-youtube",
}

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
        "desc": "Free and paid extensions that hide YouTube Shorts and recommendations, compared by price, source code, browsers and last update, as of November 2026.",
        "modified": SHOO_PUBLISHED,
        "body": f"""
<p class="lead">Most of these hide Shorts and recommendations. They differ in price, whether you can read the code, which browsers they run in, and the one thing each does best. If another one fits you better, use it.</p>
<div class="table">
<table>
<thead><tr><th>Extension</th><th>Price</th><th>Source code</th><th>Browsers</th><th>Last update</th><th>Best at</th></tr></thead>
<tbody>
<tr><td><a href="../">Errand</a></td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome</td><td>November 2026, in the Chrome Web Store</td><td>Ending the visit: it asks what you came for and offers to close the tab. Shows "!" if Shorts slip through or it can't find a part it checks after a YouTube change</td></tr>
<tr><td>Unhook</td><td>Free</td><td>Closed</td><td>Chrome, Firefox, Edge</td><td>March 2026 (Chrome), April 2026 (Firefox)</td><td>Simple on/off switches for many page parts</td></tr>
<tr><td>UnTrap</td><td>Free core features, paid upgrade</td><td>Closed</td><td>Chrome, Firefox, Edge, Safari (also iPhone and iPad)</td><td>October 2026</td><td>A very long list of settings, content filters, AI video summaries</td></tr>
<tr><td>Remove YouTube Suggestions</td><td>Free core features, premium for a few dollars a month</td><td>Open, MPL-2.0</td><td>Chrome, Firefox</td><td>October 2026</td><td>Many options, including a schedule and a 10-second timer before settings change</td></tr>
<tr><td>BlockTube</td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome, Firefox</td><td>February 2026</td><td>Blocking specific channels and keywords. <a href="../blocktube-alternative/">Moving a BlockTube list to Shoo</a></td></tr>
<tr><td><a href="../shoo/">Shoo</a>, same maker as Errand</td><td>Free</td><td>Open, GPL-3.0</td><td>Chrome</td><td>{SHOO_LIVE_EN}, in the Chrome Web Store</td><td>Hiding channels and title words you pick, with a button on videos in search and next to the player. Imports BlockTube lists</td></tr>
<tr><td>Control Panel for YouTube</td><td>Free in Chrome, Firefox and Edge</td><td>Published on GitHub</td><td>Chrome, Firefox, Edge, Safari</td><td>October 2026</td><td>Fine-grained layout tweaks</td></tr>
</tbody>
</table>
</div>
<p class="small">As of November 3, 2026, from each extension's own site and store pages: <a href="https://unhook.app/">unhook.app</a>, <a href="https://untrap.app/">untrap.app</a>, <a href="https://lawrencehook.com/rys/premium/">Remove YouTube Suggestions premium</a>, <a href="https://github.com/amitbl/blocktube">BlockTube on GitHub</a>, <a href="https://soitis.dev/control-panel-for-youtube">soitis.dev</a>, and their Chrome Web Store and Firefox Add-ons pages. Shoo: as of {SHOO_LIVE_EN}. Prices and features change; <a href="https://github.com/SomeStay07/errand-for-youtube/issues">tell me</a> if something here is out of date.</p>

<h2>When to pick something else</h2>
<ul>
<li>You want to block particular channels or words: <a href="../shoo/">Shoo for YouTube</a>, which I also make. It hides the channels and title words you pick, in search and next to the player, and imports BlockTube lists. BlockTube works in Chrome and Firefox and also has regex, comment and JavaScript filters.</li>
<li>You watch in Safari on an iPhone or iPad: UnTrap or Control Panel for YouTube. Neither changes the YouTube app itself.</li>
<li>You want every possible switch: Control Panel for YouTube, UnTrap or Remove YouTube Suggestions.</li>
</ul>

<h2>Coming from Unhook</h2>
<p>Most of Unhook's main switches have a match in Errand: the home feed, recommendations, Shorts, comments, the end screen and end cards, Mixes, live chat, the bell and autoplay. Errand starts from three presets instead of a list of switches. The default one hides the home feed, recommendations, comments and the end screen, stops autoplay, and keeps search and your subscriptions. "Subscriptions first" does the same but opens your subscriptions in place of home. "Just hide Shorts" leaves all of that as YouTube has it. The menu lets you change single parts later. Unhook can also hide things Errand doesn't touch, such as the video description or the top header. Settings don't carry over, so turn Unhook off while you try Errand.</p>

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
        "slug": "shoo", "loc": "en", "depth": 1, "product": "shoo", "og_type": "website", "modified": SHOO_QUESTIONS,
        "title": "Free YouTube channel blocker for Chrome: Shoo for YouTube",
        "h1": "Block a YouTube channel in one click",
        "desc": "Free Chrome extension: block a YouTube channel in one click from search or next to the player, hide videos by title words, import your BlockTube list.",
        "ld": shoo_app("en"),
        "body": f"""
<p class="lead">You press "Not interested" or "Don't recommend channel", and the same channel turns up in your search again. YouTube's own Block keeps a channel out of your comments, live chats and mentions. Its videos still show up in your search. Shoo puts a block button on the videos themselves: hover a video, press ⊘, and that channel's videos leave the page at once. After that Shoo keeps hiding them in search results and next to the player.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Add to Chrome</a></p>
<p class="small">Free and open source, no account needed. Shoo makes no network requests.</p>
{shot("en", 1, "YouTube search results with Shoo's ⊘ button next to a channel name", lazy=False)}

<h2>Block a channel where you see it</h2>
<p>In search results and next to the player, ⊘ appears when you hover a video. After you press it, that video's slot says "Shoo hid videos from" and the channel's name, with Undo in case you picked the wrong one. Only that video keeps the line. The channel's other videos disappear with no gap and no "blocked" sign.</p>
<p>On a video page, "Hide this channel's videos" sits next to the channel name under the video. The video keeps playing.</p>
<p>A collab video is hidden if any of the names it shows is on your list. Its button asks which of them you want to hide.</p>
<p><a href="../block-youtube-channel-from-search/">How to block a YouTube channel from search results on desktop</a></p>
{shot("en", 2, "Search results after Shoo hid a channel, with Undo in its place")}

<h2>Hide videos by words in the title</h2>
<p>Add a word or a short phrase to your list, and a video with it in the title is hidden, whoever posted it. Shoo checks titles only, not channel names or descriptions. Case doesn't matter. A word also hides longer words that start with it, so "alpha" hides "alphas". Words of 3 letters or fewer match whole words only: "AI" hides "AI tools" but not "air". There are no regex or wildcard fields.</p>
<p>Words help with spoilers too. Add the name of a game or a show you haven't seen yet, and the names of its characters. Shoo reads titles only, so a spoiler in a thumbnail or a description still gets through.</p>
<p><a href="../block-youtube-videos-by-keyword/">How to block YouTube videos with certain words in the title</a></p>
{shot("en", 5, "Shoo's list page with hidden channels and title words")}

<h2>Moving from BlockTube or Channel Blocker</h2>
<p>Shoo's welcome page starts with an import box: drop a BlockTube backup (blocktube_backup.json) or a Channel Blocker .save file there, or paste channel links, @handles or names. Shoo adds the channels and plain title words it can read, and counts the regex patterns and other entries it skipped.</p>
<p>Export your list from the old extension before you remove it. Removing an extension deletes its list.</p>
<p><a href="../blocktube-alternative/">What moves over from BlockTube, and what stays behind</a></p>
{shot("en", 3, "Shoo's welcome page with the import box and the result of a BlockTube import")}

<h2>See what's hidden, and undo it</h2>
<p>Shoo's menu shows how many channels and words are on your list. "Show hidden on this page" brings hidden videos back, dimmed. Each one shows why it was hidden, a channel or a word, and a button that takes that channel or word off your list. On the next page they're hidden again. If Shoo hid every result of a search, it says so in their place and offers "Show them".</p>
<p>The list page has a search field and words you can edit in place. Each row has "Stop hiding this channel" or "Remove word from list", with Undo after it. Export gives you one file you can import again.</p>
{shot("en", 4, "Shoo's menu with Show hidden on this page and dimmed videos with their reasons")}

<h2>If YouTube changes something, you'll know</h2>
<p>Channel blockers break when YouTube changes its pages, and their reviews say "still shows up". Shoo watches for two signs where it hides videos. One: video cards no longer say who posted them. Two: a channel from your list stays on screen for several seconds. When it sees either, Shoo's icon shows "!" and its menu says where.</p>
<p>YouTube's ad-blocker warning usually appears when an extension blocks requests or rewrites the data YouTube sends. Shoo does neither: it hides cards on the page and adds its own button.</p>

<h2>What Shoo doesn't do yet</h2>
<ul>
<li>Home and Subscriptions use the same video cards, but I haven't checked them with a signed-in account yet. Until I do, Shoo promises search results and the videos next to the player.</li>
<li>Playlists and mixes you open stay as they are, on the playlist page and next to the player. Videos Shoo hides elsewhere can still show up and play there.</li>
<li>It doesn't touch the Shorts player or comments. In the row of Shorts in search, cards don't say who posted them, so only your words work there.</li>
<li>A creator's own channel page still shows their videos: you went there on purpose.</li>
<li>Next to the player YouTube shows only names. There Shoo may also hide another channel with the same name, and it misses a renamed channel until it sees one of its videos in search.</li>
<li>It doesn't detect AI videos. YouTube marks them only on the video page, so Shoo has nothing to go on in search. If AI slop is why you're here, hide each slop channel you run into with one click.</li>
<li>It works on youtube.com in desktop Chrome. Not on a phone, a TV or in the YouTube app.</li>
<li>It doesn't block ads. Use uBlock Origin Lite for that.</li>
<li>There's no password. Anyone at this computer can open the list and change it.</li>
</ul>

<h2>Privacy</h2>
<p>Your list stays in your browser. Shoo makes no network requests, and there's no AI in it. "Report a problem" in the menu opens a Google Form you fill in yourself. Its link already carries the Shoo version, your browser with its version and language, the page type and where Shoo found a problem. Opening the form sends those to Google. Your list and the addresses of pages you opened are not in the link.</p>
<p>Permissions: storage, to keep your list, and access to www.youtube.com, to hide videos there. The same access lets the welcome page reload YouTube tabs you already had open, when you press its button.</p>
<p><a href="{SHOO_GH}/blob/main/PRIVACY.md">Privacy policy</a></p>
""",
        "footer": f"""Shoo is free and open source under GPL-3.0. Code on GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a><br>I also make <a href="../">Errand for YouTube</a>, which hides Shorts, the home feed and recommendations.""",
        "faq": [],
    },
    {
        "slug": "shoo", "loc": "ru", "depth": 2, "product": "shoo", "og_type": "website", "modified": SHOO_QUESTIONS,
        "title": "Как заблокировать канал на YouTube: расширение Shoo",
        "h1": "Заблокировать канал на YouTube в один клик",
        "desc": "Бесплатное расширение для Chrome: блокируйте канал YouTube в один клик в поиске и рядом с плеером, скрывайте видео по словам, переносите список BlockTube.",
        "ld": shoo_app("ru"),
        "body": f"""
<p class="lead">Вы отмечаете видео как неинтересное, просите YouTube не рекомендовать канал, и всё равно этот канал снова появляется в поиске. Блокировка в самом YouTube не пускает канал в ваши комментарии, чаты трансляций и упоминания. Его видео в поиске остаются. Shoo ставит кнопку блокировки на сами видео: наведите курсор на ролик, нажмите ⊘, и видео этого канала сразу уйдут со страницы. Дальше Shoo будет прятать их в поиске и в колонке рядом с плеером.</p>
<p class="cta"><a class="button primary shoo" href="{SHOO_STORE}">Установить в Chrome</a></p>
<p class="small">Бесплатно, код открыт, аккаунт не нужен. Shoo ничего не отправляет в сеть.</p>
{shot("ru", 1, "Поиск YouTube, рядом с именем канала кнопка Shoo ⊘", lazy=False)}

<h2>Блокируйте канал там, где его увидели</h2>
<p>В поиске и рядом с плеером кнопка ⊘ появляется, когда вы наводите курсор на видео. После нажатия на месте этого видео появится строка "Shoo скрыл видео канала" с его именем и кнопка "Отменить", если промахнулись. Строка остаётся только на этом видео. Остальные ролики канала исчезают без пустого места и без надписи "заблокировано".</p>
<p>На странице видео кнопка "Скрыть видео этого канала" стоит рядом с именем автора. Само видео продолжает играть.</p>
<p>Совместное видео скрывается, если в вашем списке есть хотя бы один из авторов, названных на нём. Кнопка на таком видео спросит, кого из них скрыть.</p>
<p><a href="../kak-ubrat-kanal-iz-poiska-youtube/">Как убрать канал YouTube из поиска на компьютере</a></p>
{shot("ru", 2, "Поиск после того, как Shoo скрыл канал, на его месте кнопка Отменить")}

<h2>Скрывайте видео по словам в названии</h2>
<p>Добавьте в список слово или короткую фразу, и видео с этим словом в названии пропадут, кто бы их ни выложил. Shoo ищет только в названиях, не в именах каналов и не в описаниях. Регистр не важен. Слово находит и более длинные слова с тем же началом, так что пишите начало: "нейросет" скроет и "нейросеть", и "нейросети". Слова из трёх букв и короче ищутся только целиком: "кот" не скроет "котлеты". Регулярных выражений и масок нет.</p>
<p>Так же можно спрятаться от спойлеров. Впишите название игры или сериала, который ещё не видели, и имена героев. Shoo читает только названия, поэтому спойлер на обложке или в описании он пропустит.</p>
<p><a href="../kak-zablokirovat-video-po-slovam-youtube/">Как заблокировать видео на YouTube по словам в названии</a></p>
{shot("ru", 5, "Список Shoo: скрытые каналы и слова")}

<h2>Переезд с BlockTube или Channel Blocker</h2>
<p>Страница приветствия Shoo начинается с поля для импорта. Перетащите туда файл BlockTube (blocktube_backup.json) или Channel Blocker (.save) либо вставьте ссылки на каналы, @name или имена. Shoo добавит каналы и обычные слова, которые сможет прочитать, и посчитает пропущенные регулярные выражения и другие записи.</p>
<p>Выгрузите список из старого расширения до того, как его удалить. Вместе с расширением удаляется и его список.</p>
<p><a href="../zamena-blocktube/">Что переносится из BlockTube, а что остаётся</a></p>
{shot("ru", 3, "Страница приветствия Shoo: поле импорта и итог переноса из BlockTube")}

<h2>Посмотреть скрытое и вернуть</h2>
<p>В меню Shoo видно, сколько каналов и слов в списке. "Показать скрытое на странице" возвращает скрытые видео бледными. На каждом написана причина, канал или слово, и есть кнопка, которая убирает этот канал или слово из списка. На следующей странице они снова спрятаны. Если в поиске скрыты все результаты, Shoo скажет об этом на их месте и предложит показать.</p>
<p>На странице списка есть поиск, а слова можно править прямо там. В каждой строке кнопка "Больше не скрывать канал" или "Убрать слово из списка", после неё "Отменить". Весь список Shoo сохраняет в один файл, и его можно загрузить обратно.</p>
{shot("ru", 4, "Меню Shoo: Показать скрытое на странице, бледные видео с причиной")}

<h2>Если YouTube что-то поменяет, вы узнаете</h2>
<p>Блокировщики каналов ломаются, когда YouTube меняет страницу, и в отзывах жалуются, что скрытый канал снова на экране. Shoo следит за двумя признаками там же, где прячет видео. Первый: на карточках больше не видно, кто выложил видео. Второй: канал из вашего списка виден несколько секунд. Если Shoo заметит одно из двух, на значке появится "!", а в меню будет написано, где сломалось.</p>
<p>Предупреждение YouTube про блокировщик рекламы обычно появляется, когда расширение блокирует запросы или переписывает данные, которые присылает YouTube. Shoo не делает ни того, ни другого: он прячет карточки на странице и добавляет свою кнопку.</p>

<h2>Чего Shoo пока не умеет</h2>
<ul>
<li>Главная и подписки собраны из тех же карточек, но с входом в аккаунт я их ещё не проверил. Пока обещаю только поиск и колонку рядом с плеером.</li>
<li>Плейлисты и миксы, которые вы открыли, Shoo не трогает ни на странице плейлиста, ни рядом с плеером. Там может попасться и заиграть то, что он прячет в других местах.</li>
<li>Плеер Shorts и комментарии он не трогает. На полке Shorts в поиске автор не указан, там работают только слова.</li>
<li>На странице самого автора его видео остаются: туда вы пришли сами.</li>
<li>Рядом с плеером YouTube показывает только имена. Там Shoo может заодно скрыть тёзку, а канал, сменивший имя, пропустит, пока не увидит его видео в поиске.</li>
<li>Ролики, сделанные ИИ, он сам не распознаёт. YouTube помечает их только на странице видео, в поиске метки нет. Если вы здесь из-за мусорных роликов от нейросетей, каждый такой канал можно скрыть одним кликом.</li>
<li>Работает на youtube.com в Chrome на компьютере. На телефоне, телевизоре и в приложении YouTube нет.</li>
<li>Рекламу Shoo не блокирует, для этого есть uBlock Origin Lite.</li>
<li>Пароля нет. Любой, кто сидит за этим компьютером, может открыть список и поменять его.</li>
</ul>

<h2>Приватность</h2>
<p>Список хранится в вашем браузере. Shoo сам ничего не отправляет в сеть, ИИ в нём нет. Кнопка "Сообщить о проблеме" в меню открывает форму Google, которую вы заполняете сами. В её ссылке уже записаны версия Shoo, ваш браузер, его версия и язык, тип страницы и где Shoo заметил поломку. Когда вы открываете форму, это уходит в Google. Вашего списка и адресов страниц в ссылке нет.</p>
<p>Разрешения: хранилище, чтобы помнить список, и доступ к www.youtube.com, чтобы прятать там видео. Этот же доступ нужен странице приветствия, чтобы по кнопке перезагрузить уже открытые вкладки YouTube.</p>
<p><a href="{SHOO_GH}/blob/main/PRIVACY.md">Политика конфиденциальности (на английском)</a></p>
""",
        "footer": f"""Shoo бесплатный, код открыт под GPL-3.0. Код на GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a><br>Ещё я делаю <a href="../">Errand для YouTube</a>: он прячет Shorts, ленту и рекомендации.""",
        "faq": [],
    },
    {
        "slug": "blocktube-alternative", "loc": "en", "depth": 1, "product": "shoo", "modified": SHOO_PUBLISHED,
        "title": "BlockTube alternative for Chrome: Shoo for YouTube",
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
<tr><td>Browsers</td><td>Chrome, Firefox</td><td>Chrome</td></tr>
<tr><td>Chrome Web Store</td><td>100,000 users, 3.9 from 832 ratings, version 0.4.8 from February 9, 2026 (as of November 25, 2026)</td><td>Live since {SHOO_LIVE_EN}, no ratings yet</td></tr>
<tr><td>Firefox Add-ons</td><td>34,527 daily users, 3.87 from 538 ratings, updated February 20, 2026 (as of November 25, 2026)</td><td>Not there</td></tr>
<tr><td>Channels</td><td>Yes</td><td>Yes</td></tr>
<tr><td>Title words</td><td>Plain words or regex</td><td>Plain words only</td></tr>
<tr><td>Single videos</td><td>Yes</td><td>No</td></tr>
<tr><td>Video length filter</td><td>Yes</td><td>No</td></tr>
<tr><td>Comment filters</td><td>Yes</td><td>No</td></tr>
<tr><td>JavaScript filters</td><td>Yes</td><td>No</td></tr>
<tr><td>Store page languages</td><td>English (United States)</td><td>English, Russian, Spanish, Spanish (Latin America), Portuguese (Brazil), German</td></tr>
</tbody>
</table>
</div>
<p>Shoo hides videos in search results and next to the player. Home and Subscriptions aren't promised yet: I haven't checked them with a signed-in account.</p>
<p class="small">Store numbers as of November 25, 2026, from BlockTube's Chrome Web Store and Firefox Add-ons pages. I read BlockTube's features from its code on GitHub (version of February 7, 2026). Numbers change; <a href="{SHOO_GH}/issues">tell me</a> if something here is out of date.</p>

<h2>How to move your list</h2>
<ol>
<li>In BlockTube, open its settings and export. You get a file called blocktube_backup.json. Do this before you remove BlockTube: removing an extension deletes its list.</li>
<li>Install Shoo. Its welcome page opens with a box that says "Drop the file here or paste the list".</li>
<li>Drop blocktube_backup.json into the box, or press "Choose a file".</li>
<li>Shoo shows how many channels and words it added, and how many entries it skipped and why. "Undo import" takes back only that import.</li>
</ol>
<p>If BlockTube is already gone, paste channel links, @handles or names into the same box, one per line. Later you can import again from Shoo's list page with "Import a file". Imports always add to your list.</p>
<p>What moves over: channels by ID, channels by name, and plain title words. BlockTube matches a plain word as a whole word; in Shoo it follows the two word rules below. What stays behind: regex patterns, single videos, comment filters and JavaScript filters. Shoo shows how many regex patterns and how many other entries it skipped. BlockTube's video length filter and its other settings stay behind too, and Shoo doesn't mention them.</p>
<p>Channels you blocked from BlockTube's menu on YouTube usually arrive with their names, because BlockTube writes the name next to the ID. Channels whose ID you typed into its settings arrive with the ID only, and Shoo's import says how many. At first Shoo misses those in most places. If one of their videos still shows up, hide it once and Shoo will remember the channel.</p>
{shot("en", 3, "Shoo's welcome page after a BlockTube import: Channels added: 279, words: 3, and Undo import")}

<h2>How Shoo works</h2>
<p>When you hover a video in search results or next to the player, ⊘ appears on it. Press it and that channel's videos leave the page at once, with Undo where you clicked. On a video page, "Hide this channel's videos" sits next to the channel name, and the video keeps playing.</p>
<p>Instead of regex, title words follow two rules. A word also hides longer words that start with it, and words of 3 letters or fewer match whole words only.</p>
<p>"Show hidden on this page" in Shoo's menu brings hidden videos back, dimmed, each with its reason and a button that takes that channel or word off your list.</p>
<p>When Shoo sees that YouTube changed something and hidden videos may come back, its icon shows "!" and the menu says where.</p>

<h2>What Shoo doesn't do</h2>
<ul>
<li>No regex, no wildcards. Only plain words and phrases.</li>
<li>No comment filters, no video length filter, no JavaScript filters.</li>
<li>It can't hide a single video, only a channel or a word.</li>
<li>No Firefox version.</li>
<li>It doesn't touch the Shorts player or comments.</li>
<li>Playlists and mixes you open are left alone.</li>
</ul>

<h2>Does BlockTube still work in Chrome?</h2>
<p>On November 25, 2026, its Chrome Web Store listing was up, with version 0.4.8 from February 9, 2026 and 100,000 users. That version is built on Manifest V3, so Chrome turning off older extensions doesn't affect it. Its Firefox version was last updated February 20, 2026. If it still hides what you need, there's no reason to switch.</p>
<p><a href="../shoo/">More about Shoo</a> · Code on GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "zamena-blocktube", "loc": "ru", "depth": 2, "product": "shoo", "modified": SHOO_PUBLISHED,
        "title": "Аналог BlockTube для Chrome: Shoo для YouTube",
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
<tr><td>Браузеры</td><td>Chrome, Firefox</td><td>Chrome</td></tr>
<tr><td>Chrome Web Store</td><td>100 000 пользователей, 3,9 по 832 оценкам, версия 0.4.8 от 9 февраля 2026 (на 25 ноября 2026)</td><td>Вышел {SHOO_LIVE_RU}, оценок пока нет</td></tr>
<tr><td>Firefox Add-ons</td><td>34 527 пользователей в день, 3,87 по 538 оценкам, обновлён 20 февраля 2026 (на 25 ноября 2026)</td><td>Нет</td></tr>
<tr><td>Каналы</td><td>Да</td><td>Да</td></tr>
<tr><td>Слова в названиях</td><td>Обычные слова или регулярные выражения</td><td>Только обычные слова</td></tr>
<tr><td>Отдельные видео</td><td>Да</td><td>Нет</td></tr>
<tr><td>Фильтр по длине видео</td><td>Да</td><td>Нет</td></tr>
<tr><td>Фильтры комментариев</td><td>Да</td><td>Нет</td></tr>
<tr><td>Фильтры на JavaScript</td><td>Да</td><td>Нет</td></tr>
<tr><td>Языки страницы в магазине</td><td>Английский (США)</td><td>Английский, русский, испанский, испанский (Латинская Америка), португальский (Бразилия), немецкий</td></tr>
</tbody>
</table>
</div>
<p>Shoo прячет видео в поиске и рядом с плеером. Главную и подписки пока не обещаю: с входом в аккаунт я их ещё не проверил.</p>
<p class="small">Цифры магазинов на 25 ноября 2026, со страниц BlockTube в Chrome Web Store и Firefox Add-ons. Что умеет BlockTube, видно по его коду на GitHub (версия от 7 февраля 2026). Цифры меняются; если что-то устарело, <a href="{SHOO_GH}/issues">напишите мне</a>.</p>

<h2>Как перенести список</h2>
<ol>
<li>В BlockTube откройте настройки и выгрузите список. Сохранится файл blocktube_backup.json. Сделайте это до того, как удалить BlockTube: вместе с расширением удаляется и его список.</li>
<li>Установите Shoo. Откроется страница приветствия с полем "Перетащите файл сюда или вставьте список".</li>
<li>Перетащите туда blocktube_backup.json или нажмите "Выбрать файл".</li>
<li>Shoo покажет, сколько каналов и слов добавил, сколько записей пропустил и почему. "Отменить импорт" убирает только то, что пришло с этим импортом.</li>
</ol>
<p>Если BlockTube уже удалён, вставьте в то же поле ссылки на каналы, @name или имена, по одному на строку. Позже можно загрузить файл и со страницы списка Shoo, кнопкой "Загрузить файл". Импорт всегда добавляет записи к вашему списку.</p>
<p>Что переносится: каналы по ID, каналы по имени и обычные слова из названий. В BlockTube такое слово ищется только целиком, а в Shoo для него работают два правила, о них ниже. Что не переносится: регулярные выражения, отдельные видео, фильтры комментариев и фильтры на JavaScript. Shoo покажет, сколько регулярных выражений и других записей пропустил. Фильтр по длине видео и остальные настройки BlockTube тоже не переносятся, и о них Shoo не пишет.</p>
<p>Каналы, которые вы блокировали через меню BlockTube на YouTube, обычно приходят с именами: BlockTube записывает имя рядом с ID. Каналы, чей ID вы вписали в его настройки, придут только с ID, и Shoo скажет, сколько их. Такие он поначалу узнаёт далеко не везде. Если их видео всё же попадётся, скройте его один раз, и Shoo запомнит канал.</p>
{shot("ru", 3, "Страница приветствия Shoo после импорта из BlockTube: сколько каналов и слов добавлено, кнопка Отменить импорт")}

<h2>Как работает Shoo</h2>
<p>Когда вы наводите курсор на видео в поиске или в колонке рядом с плеером, на нём появляется ⊘. Нажмите, и ролики этого канала сразу уйдут со страницы, а там, где вы нажали, появится кнопка "Отменить". На странице видео рядом с именем автора стоит кнопка "Скрыть видео этого канала", и видео при этом продолжает играть.</p>
<p>Для слов вместо регулярных выражений два правила. Слово находит и более длинные слова с тем же началом, а слова из трёх букв и короче ищутся только целиком.</p>
<p>В меню Shoo есть "Показать скрытое на странице": скрытые видео возвращаются бледными, на каждом причина и кнопка, которая убирает этот канал или слово из списка.</p>
<p>Если Shoo заметит, что YouTube что-то поменял и скрытые видео могут вернуться, на значке появится "!", а в меню будет написано, где сломалось.</p>

<h2>Чего Shoo не умеет</h2>
<ul>
<li>Регулярных выражений и масок нет, только обычные слова и фразы.</li>
<li>Нет фильтров комментариев, фильтра по длине видео и фильтров на JavaScript.</li>
<li>Скрыть одно видео нельзя, только канал или слово.</li>
<li>Версии для Firefox нет.</li>
<li>Плеер Shorts и комментарии Shoo не трогает.</li>
<li>Плейлисты и миксы, которые вы открыли, Shoo тоже не трогает.</li>
</ul>

<h2>BlockTube ещё работает в Chrome?</h2>
<p>На 25 ноября 2026 года страница BlockTube в Chrome Web Store открывалась: версия 0.4.8 от 9 февраля 2026 года, 100 000 пользователей. Версия там уже на Manifest V3, так что отключение старых расширений в Chrome её не касается. Версию для Firefox последний раз обновляли 20 февраля 2026 года. Если BlockTube у вас всё ещё прячет то, что нужно, менять его незачем.</p>
<p><a href="../shoo/">Подробнее о Shoo</a> · Код на GitHub: <a href="{SHOO_GH}">github.com/SomeStay07/shoo-for-youtube</a></p>
""",
        "faq": [],
    },
    {
        "slug": "block-youtube-channel-from-search", "loc": "en", "depth": 1, "product": "shoo", "modified": SHOO_QUESTIONS,
        "title": "How to block a YouTube channel from search results (desktop)",
        "h1": "How to block a YouTube channel from search results on desktop",
        "desc": "YouTube search has no ⋮ menu item to say you're not interested in a channel. In Chrome, Shoo for YouTube blocks it from search results in one click. Free.",
        "ld": shoo_question("en", "block-youtube-channel-from-search", "How to block a YouTube channel from search results on desktop", "YouTube search has no ⋮ menu item to say you're not interested in a channel. In Chrome, Shoo for YouTube blocks it from search results in one click. Free."),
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
<li>Shoo doesn't hide Shorts in the Shorts player: as you scroll there, a blocked channel's Shorts can still come up.</li>
<li>Next to the player YouTube shows only channel names. There Shoo may also hide another channel with the same name, and it misses a renamed channel until it sees it in search.</li>
<li>Playlists and mixes you open stay as they are.</li>
<li>The channel's own page still shows its videos: you went there on purpose.</li>
</ul>
<p>The full list of limits is on <a href="../shoo/">Shoo's page</a>.</p>

<h2>Other extensions</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100,000 users, last updated 2026-02-09) blocks channels too, plus titles, video IDs and comments, with keywords or regex. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100,000 users, last updated 2024-08-05) blocks channels, title words and comments, with regex. Figures are from the Chrome Web Store, 2026-12-06. Shoo imports channels and plain title words from both. Regex, single videos, comment filters, exceptions and BlockTube's JavaScript filters stay behind (<a href="../blocktube-alternative/">moving from BlockTube</a>).</p>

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
        "slug": "kak-ubrat-kanal-iz-poiska-youtube", "loc": "ru", "depth": 2, "product": "shoo", "modified": SHOO_QUESTIONS,
        "title": "Как убрать канал YouTube из поиска на компьютере",
        "h1": "Как убрать канал YouTube из поиска на компьютере",
        "desc": "В меню видео в поиске YouTube нет пункта \"Не рекомендовать видео с этого канала\". В Chrome канал из поиска убирает Shoo для YouTube. Бесплатно.",
        "ld": shoo_question("ru", "kak-ubrat-kanal-iz-poiska-youtube", "Как убрать канал YouTube из поиска на компьютере", "В меню видео в поиске YouTube нет пункта \"Не рекомендовать видео с этого канала\". В Chrome канал из поиска убирает Shoo для YouTube. Бесплатно."),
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
<li>Shoo не скрывает ролики в плеере Shorts: пока вы их листаете, там могут попасться Shorts скрытого канала.</li>
<li>Рядом с плеером YouTube показывает только имя канала. Там Shoo может заодно скрыть тёзку, а переименованный канал пропустит, пока не увидит его в поиске.</li>
<li>Плейлисты и миксы, которые вы открыли, остаются как есть.</li>
<li>На странице самого канала его видео остаются: туда вы пришли сами.</li>
</ul>
<p>Все ограничения перечислены на <a href="../shoo/">странице Shoo</a>.</p>

<h2>Другие расширения</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100 000 пользователей, последнее обновление 9 февраля 2026) тоже блокирует каналы, а ещё названия, отдельные видео и комментарии, по словам или регулярным выражениям. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100 000 пользователей, последнее обновление 5 августа 2024) блокирует каналы, слова в названиях и комментарии, тоже с регулярными выражениями. Цифры из Chrome Web Store на 6 декабря 2026. Shoo переносит из обоих каналы и обычные слова. Регулярные выражения, отдельные видео, фильтры комментариев, исключения и фильтры BlockTube на JavaScript он пропускает (<a href="../zamena-blocktube/">переезд с BlockTube</a>).</p>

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
        "slug": "block-youtube-videos-by-keyword", "loc": "en", "depth": 1, "product": "shoo", "modified": SHOO_QUESTIONS,
        "title": "How to block YouTube videos with certain words in the title",
        "h1": "How to block YouTube videos with certain words in the title",
        "desc": "Block YouTube videos by keyword: add a word, and videos with it in the title leave search. How to do it in Chrome with Shoo for YouTube, and its limits.",
        "ld": shoo_question("en", "block-youtube-videos-by-keyword", "How to block YouTube videos with certain words in the title", "Block YouTube videos by keyword: add a word, and videos with it in the title leave search. How to do it in Chrome with Shoo for YouTube, and its limits."),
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
<p>Shoo checks video titles only. Capital letters don't matter. A word also blocks longer words that start with it: "spoiler" catches "spoilers" and "spoilered". Words of 3 letters or fewer must match a whole word, so "GTA" catches "GTA 6" but not "GTAV". A phrase needs its words in a row: "season finale" catches "Season Finale Reaction" but not "finale of the season". There's no regex and no wildcards.</p>
<p>Words also work in the row of Shorts in search, where channels can't be matched: those cards don't say who posted them.</p>
<p>To see what your words caught, press "Show hidden on this page" in Shoo's menu. Each one comes back dimmed with its reason, a word or a channel, and a button that takes it off your list.</p>

<h2>What it doesn't do</h2>
<ul>
<li>Words in thumbnails and descriptions get through: Shoo reads titles only.</li>
<li>Shoo doesn't hide Shorts in the Shorts player: as you scroll there, Shorts with your words in the title can still come up.</li>
<li>It doesn't filter comments.</li>
<li>Playlists and mixes you open stay as they are.</li>
</ul>
<p>The full list of limits is on <a href="../shoo/">Shoo's page</a>.</p>

<h2>Other extensions</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100,000 users, last updated 2026-02-09) blocks by title too, plus channels, video IDs and comments, with keywords or regex. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100,000 users, last updated 2024-08-05) blocks title words, channels and comments, with regex. Figures are from the Chrome Web Store, 2026-12-06. Shoo imports plain title words and channels from both. Regex, single videos, comment filters, exceptions and BlockTube's JavaScript filters stay behind (<a href="../blocktube-alternative/">moving from BlockTube</a>).</p>

<h2>Questions</h2>
<h3>Can it block AI videos?</h3>
<p>Not by itself. YouTube's AI label shows only on the video page, not in search. If those videos share words in their titles, add the words, and <a href="../block-youtube-channel-from-search/">block each channel</a> that posts them with ⊘.</p>
<h3>Can I block spoilers?</h3>
<p>In titles, yes: add the game or show and its characters' names. Words stay on your list until you remove them, so take them off once you've seen it.</p>

<p>Shoo for YouTube is free and open source (<a href="{SHOO_GH}">GPL-3.0 on GitHub</a>). Your list stays in Chrome on your computer, and the extension makes no network requests.</p>
""",
        "faq": [],
    },
    {
        "slug": "kak-zablokirovat-video-po-slovam-youtube", "loc": "ru", "depth": 2, "product": "shoo", "modified": SHOO_QUESTIONS,
        "title": "Как заблокировать видео на YouTube по ключевым словам",
        "h1": "Как заблокировать видео на YouTube по словам в названии",
        "desc": "Добавьте слово, и видео с ним в названии пропадут из поиска YouTube. Как заблокировать видео по ключевым словам в Chrome с Shoo для YouTube.",
        "ld": shoo_question("ru", "kak-zablokirovat-video-po-slovam-youtube", "Как заблокировать видео на YouTube по словам в названии", "Добавьте слово, и видео с ним в названии пропадут из поиска YouTube. Как заблокировать видео по ключевым словам в Chrome с Shoo для YouTube."),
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
<p>Shoo проверяет только названия видео. Заглавные буквы не важны. Слово ловит и более длинные слова с тем же началом: "спойлер" скроет и "спойлеры", и "спойлерами". Слова из трёх букв и короче должны совпасть целиком, поэтому "GTA" скроет "GTA 6", но не "GTAV". Слова фразы должны идти подряд: "финал сезона" скроет "Финал сезона: разбор", но не "сезона финал". Регулярных выражений и масок нет.</p>
<p>На полке Shorts в поиске слова тоже работают, хотя каналы там не распознать: на этих карточках не указано, кто выложил ролик.</p>
<p>Чтобы увидеть, какие видео спрятали слова, откройте меню Shoo и нажмите "Показать скрытое на странице". Скрытые видео вернутся бледными. На каждом написано, почему его скрыли: из-за слова или из-за канала. Рядом кнопка, которая убирает это слово или канал из списка.</p>

<h2>Чего Shoo не делает</h2>
<ul>
<li>Слова на обложках и в описаниях Shoo пропустит: он читает только названия.</li>
<li>Shoo не скрывает ролики в плеере Shorts: пока вы их листаете, там могут попасться Shorts с вашими словами в названии.</li>
<li>Комментарии Shoo не фильтрует.</li>
<li>Плейлисты и миксы, которые вы открыли, остаются как есть.</li>
</ul>
<p>Все ограничения перечислены на <a href="../shoo/">странице Shoo</a>.</p>

<h2>Другие расширения</h2>
<p><a href="https://chromewebstore.google.com/detail/bbeaicapbccfllodepmimpkgecanonai">BlockTube</a> (100 000 пользователей, последнее обновление 9 февраля 2026) тоже блокирует по названиям, а ещё каналы, отдельные видео и комментарии, по словам или регулярным выражениям. <a href="https://chromewebstore.google.com/detail/nfkmalbckemmklibjddenhnofgnfcdfp">Channel Blocker</a> (100 000 пользователей, последнее обновление 5 августа 2024) блокирует слова в названиях, каналы и комментарии, тоже с регулярными выражениями. Цифры из Chrome Web Store на 6 декабря 2026. Shoo переносит из обоих обычные слова и каналы. Регулярные выражения, отдельные видео, фильтры комментариев, исключения и фильтры BlockTube на JavaScript он пропускает (<a href="../zamena-blocktube/">переезд с BlockTube</a>).</p>

<h2>Вопросы</h2>
<h3>Можно ли заблокировать ролики, сделанные нейросетью?</h3>
<p>Сам Shoo их не распознаёт. Метка YouTube про ИИ видна только на странице видео, в поиске её нет. Если в названиях таких роликов повторяются одни и те же слова, добавьте их, а каналы, которые их выкладывают, <a href="../kak-ubrat-kanal-iz-poiska-youtube/">скройте кнопкой ⊘</a>.</p>
<h3>Можно ли спрятаться от спойлеров?</h3>
<p>В названиях да: добавьте название игры или сериала и имена героев. Слова остаются в списке, пока вы их не уберёте, так что после просмотра их можно удалить.</p>

<p>Shoo для YouTube бесплатный, код открыт (<a href="{SHOO_GH}">GPL-3.0 на GitHub</a>). Список хранится в Chrome на вашем компьютере, а расширение ничего не отправляет в сеть.</p>
""",
        "faq": [],
    },
]


def page_html(p):
    t = TEXT[p["loc"]]
    prod = PRODUCTS[p.get("product", "errand")]
    up = "../" * p["depth"]
    url = f"{SITE}/{'ru/' if p['loc'] == 'ru' else ''}{p['slug']}/"
    img = prod["og"][p["loc"]]
    faq_html = "".join(f"<h3>{html.escape(q)}</h3><p>{html.escape(a)}</p>" for q, a in p["faq"])
    ld = p.get("ld") or [
        {
            "@context": "https://schema.org", "@type": "TechArticle", "headline": p["h1"], "description": p["desc"],
            "inLanguage": p["loc"], "datePublished": PUBLISHED, "dateModified": p.get("modified", UPDATED), "url": url, "image": img,
            "author": AUTHOR, "about": prod["about"],
        },
        {
            "@context": "https://schema.org", "@type": "FAQPage", "inLanguage": p["loc"],
            "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p["faq"]],
        },
    ]
    alts = []
    twin = None
    if p["loc"] == "en":
        alts.append(("en", url))
        if p["slug"] in PAIRS:
            twin = ("ru", f"../ru/{PAIRS[p['slug']]}/", "Русский")
            alts.append(("ru", f"{SITE}/ru/{PAIRS[p['slug']]}/"))
        alts.append(("x-default", url))
    else:
        en = next((k for k, v in PAIRS.items() if v == p["slug"]), None)
        if en:
            twin = ("en", f"../../{en}/", "English")
            alts += [("en", f"{SITE}/{en}/"), ("x-default", f"{SITE}/{en}/")]
        alts.append(("ru", url))
    alt_html = "".join(f'\n  <link rel="alternate" hreflang="{h}" href="{u}">' for h, u in alts)
    nav = f'<a href="{prod["gh"]}">GitHub</a>'
    if twin and "product" in p:
        nav = f'<a href="{twin[1]}" hreflang="{twin[0]}">{twin[2]}</a> · {nav}'
    updated = "" if "product" in p else f'<p class="small">{t["updated"]}</p>\n        '
    faq = "" if not p["faq"] else f"""
      <section>
        <h2>{t['faq']}</h2>
        {faq_html}
        <p class="small">{t['free']}</p>
      </section>"""
    if prod.get("footer"):
        footer = f"""<a href="{t['home']}">Errand</a> · <a href="{GH}">GitHub</a> · <a href="{GH}/issues">{t['report']}</a> · <a href="{GH}/issues">{t['translate']}</a> · <a href="{SITE}/breakage/">{t['breakage']}</a>"""
    else:
        footer = p.get("footer") or f"""<a href="../shoo/">Shoo</a> · <a href="{prod['gh']}">GitHub</a> · <a href="{prod['gh']}/issues">{t['report']}</a> · <a href="{t['home']}">Errand</a>"""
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
  <meta property="og:image:alt" content="{html.escape(prod['og_alt'][p['loc']])}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="{up}style.css">
  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
  <header class="top">
    <a class="brand" href="{prod.get('brand_href', t['home'])}"><img src="{up}{prod['icon']}" alt="" width="32" height="32"> {prod['brand']}</a>
    <nav>{nav}</nav>
  </header>
  <main>
    <article>
      <section class="hero">
        {updated}<h1>{html.escape(p['h1'])}</h1>
        {p['body']}
      </section>{faq}
    </article>
  </main>
  <footer>{footer}</footer>
</body>
</html>
"""


for p in PAGES:
    folder = os.path.join(ROOT, "ru" if p["loc"] == "ru" else "", p["slug"])
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "index.html"), "w") as f:
        f.write(page_html(p))
    print(os.path.relpath(os.path.join(folder, "index.html"), ROOT))

urls = [(f"{SITE}/", SHOO_PUBLISHED), (f"{SITE}/ru/", SHOO_PUBLISHED)] + [(f"{SITE}/{u}/", V05_UPDATED) for u in ["breakage", "changes", "ru/changes", "es/changes", "pt-br/changes", "de/changes"]] + [(f"{SITE}/{'ru/' if p['loc'] == 'ru' else ''}{p['slug']}/", p.get("modified", UPDATED)) for p in PAGES]
with open(os.path.join(ROOT, "sitemap.xml"), "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u, mod in urls:
        f.write(f"  <url><loc>{u}</loc><lastmod>{mod}</lastmod></url>\n")
    f.write("</urlset>\n")
print("sitemap:", len(urls))
