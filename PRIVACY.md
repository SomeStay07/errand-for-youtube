# Privacy policy: Errand for YouTube

Last updated: 2026-11-24

Errand does not collect or sell data and makes no network requests. The one exception is a problem report: if you open one yourself, its link passes the details listed under "Report a problem" below to Google.

- It runs only on `www.youtube.com`, where it hides page elements and adds its own buttons.
- After install, the welcome page reloads the YouTube tabs you already had open, but only if you press "Reload open YouTube tabs". To find them, Errand reads the addresses of `www.youtube.com` tabs in your browser. It doesn't store or send them.
- Your settings, your answer to "What are you here for?" on the home page, daily counts of errands done and tabs closed for the last 30 days, the id of the last counted errand, and the end time of a pause are stored in your browser's extension storage. Your answer is deleted once it is older than three hours, the next time you open YouTube.
- For strict mode, two more times are stored: when a 10-second turn-off wait ends, and when the skipped scheduled hours end.
- Also stored: which version's update note you saw and how often, how many times the rating note was shown and whether it is finished (you rated or closed it), and when a 10-second wait before a pause ends. Errand also stores whether it turned YouTube's autoplay switch off, so it can turn it back on if you choose "YouTube's autoplay".
- Until the browser closes, Errand keeps in its extension storage, for each open YouTube tab, the page type, what stopped working there and when it last checked.
- So that the end question still asks about the same video after a reload (F5), Errand saves that video's id in youtube.com's storage for that tab (sessionStorage). It does this only for a video opened from outside YouTube, for example from another site, a messenger, a bookmark or a typed or pasted address. To tell where it came from, Errand checks only whether the previous page's address is on YouTube. It doesn't store or send that address.
- Apart from the Shorts record in the next point, Errand puts nothing else in that storage and doesn't send the id anywhere. While Errand runs, it removes the id as soon as you go to another YouTube page or video in that tab. Closing the tab clears it too, though a closed tab you reopen may bring it back.
- When Errand sends you from a Short to a normal video or to the home page, it saves a record in the same tab storage. The record holds that Short's id, how many times in a row Errand sent you away from it, and when it first and last did. Opening a different Short replaces the record. If the same Short opens a third time, each time within 10 seconds of the last, Errand leaves it there. From then on the record holds only a mark that Errand stopped doing this in that tab, and new Shorts don't change it. Errand doesn't send the record anywhere. Closing the tab clears it, though a closed tab you reopen may bring it back. If you duplicate the tab, the copy gets the record too.
- There is no analytics, no account and no remote code.
- Uninstalling the extension deletes everything in its extension storage. If Errand is uninstalled, disabled or updated while a YouTube tab holds a video id or the Shorts record (see above), they can stay there until the tab closes.
- "Report a problem" opens an anonymous Google Form in a new tab. Its link already carries the extension version, your browser's name, version and language, the page type, what stopped working, your Errand mode, home page and Shorts settings, and the date and time (UTC) of up to 12 recent breakages with their page type and what broke. Opening the form sends these to Google. What you write in the form is sent only when you press Submit.
- To make problem reports useful, Errand keeps a short list of recent breakages in your browser: date and time, page type (home, search, video page…) and what stopped working, last 30 entries, no addresses or video titles. The last 12 go into the form's link, and only when you open "Report a problem" yourself.
- After uninstalling, the browser opens a short page asking what went wrong. It has no analytics.

Questions: https://github.com/SomeStay07/errand-for-youtube/issues

---

# Политика конфиденциальности: Errand для YouTube

Обновлено: 24 ноября 2026 года

Errand сам ничего не собирает, не продаёт и не отправляет в сеть. Исключение одно: отчёт о проблеме, который вы открываете сами. Его ссылка передаёт Google поля из пункта "Сообщить о проблеме" ниже.

- Расширение работает только на `www.youtube.com`: прячет элементы страницы и добавляет свои кнопки.
- После установки страница приветствия может перезагрузить уже открытые вкладки YouTube, если вы нажмёте "Перезагрузить вкладки YouTube". Чтобы найти эти вкладки, Errand читает адреса вкладок `www.youtube.com` в вашем браузере. Он их не хранит и никуда не отправляет.
- Настройки, ваш ответ на вопрос "Что ищете?" на главной, счётчики сделанных дел и закрытых вкладок по дням за последние 30 дней, метка последнего засчитанного дела и время окончания паузы лежат в хранилище расширения в вашем браузере. Ответ удаляется, когда ему больше трёх часов, при следующем заходе на YouTube.
- Для строгого режима хранятся ещё два времени: когда закончится 10-секундное ожидание перед выключением и до какого момента пропущены текущие часы по расписанию.
- Ещё хранятся: о какой версии была заметка об обновлении и сколько раз она показывалась, сколько раз показывалась просьба об оценке и закрыта ли она (оценкой или крестиком). Errand также помнит, выключал ли он переключатель автовоспроизведения YouTube, чтобы включить его обратно, если вы выберете "Автовоспроизведение". Для паузы хранится, когда закончится 10-секундное ожидание.
- До закрытия браузера Errand держит в хранилище расширения для каждой открытой вкладки YouTube тип страницы, что на ней перестало работать и время последней проверки.
- Чтобы после перезагрузки (F5) вопрос в конце был про то же видео, Errand сохраняет id этого видео в хранилище вкладки на youtube.com (sessionStorage). Сохраняет, только если видео открыли не с YouTube, например с другого сайта, из мессенджера, закладок или по адресу, который ввели или вставили. Чтобы это понять, Errand смотрит только, с YouTube ли адрес предыдущей страницы. Сам адрес он не хранит и не отправляет.
- Кроме записи про Shorts из следующего пункта, Errand туда ничего не кладёт и никуда этот id не отправляет. Пока Errand работает, он сразу стирает id, если открыть в этой вкладке другую страницу или другое видео YouTube. Когда вкладку закрывают, id пропадает, но если восстановить закрытую вкладку, он может вернуться вместе с ней.
- Когда Errand уводит с ролика Shorts на обычное видео или на главную, он делает запись в том же хранилище вкладки. В ней id этого ролика, сколько раз подряд Errand уводил с него, когда это было впервые и когда в последний раз. Другой ролик заменяет эту запись. Если тот же ролик откроется в третий раз и между открытиями не пройдёт больше 10 секунд, Errand оставит его на месте. С этого момента в записи только отметка, что в этой вкладке Errand больше не уводит с Shorts, и новые ролики её не меняют. Errand никуда эту запись не отправляет. Когда вкладку закрывают, запись пропадает, но может вернуться, если восстановить вкладку. Если вкладку дублировать, запись окажется и в копии.
- Нет аналитики, аккаунтов и загружаемого кода.
- Когда расширение удаляют, стирается всё из его хранилища. Если Errand удалят, отключат в браузере или обновят, когда во вкладке YouTube уже лежит id видео или запись про Shorts (см. выше), они могут остаться в ней, пока вкладку не закроют.
- "Сообщить о проблеме" открывает анонимную форму Google в новой вкладке. В её ссылке уже записаны версия расширения, название, версия и язык браузера, тип страницы, что перестало работать, ваш режим Errand, настройки главной и Shorts, дата и время (UTC) до 12 последних поломок с типом страницы и тем, что сломалось. Поэтому при открытии формы эти поля уже уходят в Google. То, что вы напишете в форме, отправится, только когда вы нажмёте "Отправить".
- Чтобы отчёты о проблемах были полезными, Errand хранит в браузере список последних поломок: дата и время, тип страницы (главная, поиск, страница видео…) и что перестало работать, последние 30 записей, без адресов и названий видео. В ссылку формы попадают только 12 последних, и только когда вы сами открываете "Сообщить о проблеме".
- После удаления браузер откроет короткую страницу с вопросом, что пошло не так. Аналитики на ней нет.

Вопросы: https://github.com/SomeStay07/errand-for-youtube/issues
