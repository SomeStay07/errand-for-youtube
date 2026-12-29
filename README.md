# Errand for YouTube

> **Try it:** [Chrome Web Store](https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg) · [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/errand-for-youtube/) · [Website](https://somestay07.github.io/errand-for-youtube)

YouTube always has one more video for you. **Errand for YouTube is a free, open-source Chrome and Firefox extension that hides YouTube Shorts, the home feed, recommendations and the end screen, and offers to close the tab when your video ends.**

An alternative to Unhook, UnTrap and Remove YouTube Suggestions ([comparison](https://somestay07.github.io/errand-for-youtube/alternatives/)). To hide particular channels, see [Shoo for YouTube](https://somestay07.github.io/errand-for-youtube/shoo/).

[Chrome Web Store](https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg) · [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/errand-for-youtube/) · [Website](https://somestay07.github.io/errand-for-youtube) · [По-русски](#по-русски)

Status, 2026-12-29: version 0.5.0 is live in the Chrome Web Store and on Firefox Add-ons. Automated end-to-end tests run every week on live YouTube in a signed-out browser, last on 2026-12-07, and a test checks that the shipped code makes no network requests. Video playback and the end-of-video question were last checked by hand on 2026-11-10, for 0.4.0.

![Errand: YouTube home asks what you came for](store/images/en/screenshot-1.png)

## What it does

- Home shows one question, "What are you here for?", instead of the feed. It can also open Subscriptions, Watch later or YouTube's feed.
- Shorts are hidden on home, search, subscriptions, channel pages and the sidebar. Their links open as normal videos with no endless scrolling, or are blocked. If YouTube keeps bouncing a Short back to its player, Errand stops pulling you out of that player in that tab, and the icon shows "!". In a new tab, Errand pulls you out of it again. Playables, YouTube's games, are hidden on home and in the sidebar.
- Video pages have no recommendations column. "Show recommendations" reveals it after 10 seconds. Comments are behind a button.
- At the end of a video the next one doesn't start by itself, and the end screen, end cards and fullscreen "More videos" grid are hidden. Errand asks "Got what you came for?" and offers to close the tab. The menu can also skip the question, or leave autoplay to YouTube.
- With the default look, Mix tiles and empty-search suggestions are hidden too. Playlists and Mixes you open keep playing. Optional: live chat, the notification bell, view, like and subscriber counts, dimmed thumbnails.
- "Just hide Shorts" on install hides only Shorts and leaves the rest of YouTube as it is.
- Strict mode runs on a schedule and removes the "show" buttons during the hours you pick. Turning it off takes a 10-second wait, and on a schedule it skips only the current hours.
- A 7-day count of errands done, stored only in your browser.
- "Pause 15 min" for when you need the feed for a moment; it turns itself back on. Strict mode has no pause.
- If a YouTube change breaks Errand and its checks catch it, the icon shows "!" and the menu says what stopped working. Errand checks home, search, subscriptions, channel and video pages for Shorts that slipped through. On home, search and video pages it also looks for six parts it hides or changes: the home feed, search results, recommendations, comments, the autoplay button and the end screen. It skips any of these you've left as YouTube shows them. Fixes are listed on [Known breakages and fixes](https://somestay07.github.io/errand-for-youtube/breakage/).

## Privacy

Errand makes no network requests and needs no account. The one exception is "Report a problem": it opens a Google Form whose link carries a few details about the problem (see PRIVACY.md). Permissions: `www.youtube.com` (to hide elements, and to reload the YouTube tabs you already had open when you press the button on the welcome page) and `storage` (settings). See [PRIVACY.md](PRIVACY.md).

## Install from source

1. `npm run build` creates `dist/chrome` and `dist/errand-chrome-<version>.zip`. Other browsers: `node scripts/build.mjs firefox edge opera`.
2. Chrome: open `chrome://extensions`, turn on Developer mode, press Load unpacked and pick `dist/chrome`.

## Development

- `npm test`: logic, i18n key parity and store length limits.
- `node scripts/render.mjs`: icons from `assets/mark.svg`.
- `node scripts/store-images.mjs`: store screenshots per locale from `store/shots/`, promo tiles for en only (tiles are global in the Chrome Web Store).
- Languages: `_locales/{en,ru,es,pt_BR,de}`. The extension follows the browser's language.

Something leaked through after a YouTube update? Press "Report a problem" in Errand's menu or [open an issue](https://github.com/SomeStay07/errand-for-youtube/issues), ideally with a screenshot.

Help translate: Errand is in English, Russian, Spanish, Brazilian Portuguese and German. To add a language or fix a string, [open an issue](https://github.com/SomeStay07/errand-for-youtube/issues).

License: GPL-3.0.

---

## По-русски

YouTube всегда подсунет ещё одно видео. Errand прячет Shorts, главную ленту, рекомендации и конечную заставку. Вместо ленты главная спрашивает: "Что ищете?" В конце видео следующее не включается само, если это не плейлист или микс, и Errand предлагает закрыть вкладку. Рекомендации открываются по кнопке через 10 секунд, комментарии по кнопке сразу.

Бесплатно, код открыт, аккаунт не нужен. Запросов в сеть расширение не делает. Ставится из Chrome Web Store (в том числе в Яндекс Браузер, Brave и Vivaldi) и Firefox Add-ons. Скрыть отдельные каналы можно в [Shoo for YouTube](https://somestay07.github.io/errand-for-youtube/ru/shoo/).

[Установить из Chrome Web Store](https://chromewebstore.google.com/detail/jhpaobkpbnidoaemnkojmkmnddoegdhg) · [Установить в Firefox](https://addons.mozilla.org/en-US/firefox/addon/errand-for-youtube/)

Состояние на 2026-12-29: версия 0.5.0 опубликована в Chrome Web Store и Firefox Add-ons. Автотесты гоняются раз в неделю на живом YouTube без входа в аккаунт, последний раз 2026-12-07. Отдельный тест проверяет, что код расширения не делает запросов в сеть. Воспроизведение видео и вопрос в конце видео последний раз проверяли вручную 2026-11-10, на версии 0.4.0.

Помочь с переводом: Errand есть на английском, русском, испанском, португальском (Бразилия) и немецком. Чтобы добавить язык или поправить строку, [напишите на GitHub](https://github.com/SomeStay07/errand-for-youtube/issues).
