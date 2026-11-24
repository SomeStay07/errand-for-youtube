(() => {
  const L = globalThis.ErrandLib;
  const t = L.translator(chrome.i18n);
  const root = document.documentElement;
  root.dataset.erPage = L.pageType(location.pathname);
  let settings = L.mergeSettings();
  let intent = null;
  let pausedUntil = null;
  let resumeTimer = 0;
  let waitingVisible = false;
  let lastHref = null;
  let navToken = 0;
  let navAt = 0;
  let shownKey = null;
  let shownSearch = null;
  let pagesTrusted = true;
  let ambiguousNavs = 0;
  let ambiguousAt = 0;
  let redirecting = false;
  let shownVideo = null;
  let pageObserver = null;
  let observedManager = null;
  let observedPages = new WeakSet();
  let playerVideo = null;
  let stoppedVideo = null;
  let stopTriedAt = 0;
  let finishedHref = null;
  let healthTimer = 0;
  let currentVideo = null;
  let pollTimer = 0;
  let heartbeatTimer = 0;
  let shownState = null;
  let prefilled = null;
  let landing;
  let autoplayFlag = false;
  let endCleanup = null;
  let fitTimer = 0;
  let fitPlayer = null;
  const fitObserver = new ResizeObserver(() => scheduleFit());
  const mountGen = { related: 0, comments: 0, strictNote: 0 };
  const LANDING_KEY = "errandLanding";
  const SHORTS_KEY = "errandShorts";
  const AUTOPLAY_BUTTON = 'button[data-tooltip-target-id="ytp-autonav-toggle-button"]';
  const SHORTS_LINK_ALLOWED = "#description, ytd-text-inline-expander, ytd-comments, ytd-multi-page-menu-renderer, tp-yt-iron-dropdown";
  const COMMENTS_PANEL = L.SELECTORS.commentsPanel;
  const COMMENTS = L.SELECTORS.comments;
  const SHORTS_GUIDE = 'ytd-guide-entry-renderer a[href^="/shorts"], ytd-mini-guide-entry-renderer a[href^="/shorts"]';
  const NAV_EVENTS = ["yt-navigate-start", "yt-page-type-changed", "yt-navigate-finish"];
  const onNavEvent = (event) => {
    if (event?.type === "yt-navigate-finish") finishedHref = location.href;
    sync();
  };
  const FOOTER_KEYS = { default: "intentFooter", edge: "intentFooter", opera: "intentFooterOpera", yandex: "intentFooterYandex", any: "intentFooterAny" };

  function alive() {
    return Boolean(globalThis.chrome?.runtime?.id);
  }

  function send(message) {
    if (!alive()) return false;
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  let isShutDown = false;

  function shutdown() {
    if (isShutDown) return;
    isShutDown = true;
    clearInterval(pollTimer);
    clearInterval(heartbeatTimer);
    clearTimeout(healthTimer);
    clearTimeout(resumeTimer);
    navToken += 1;
    for (const type of NAV_EVENTS) document.removeEventListener(type, onNavEvent);
    window.removeEventListener("popstate", onNavEvent);
    pageObserver?.disconnect();
    document.removeEventListener("ended", onEnded, true);
    document.removeEventListener("play", onPlay, true);
    document.removeEventListener("click", onClick, true);
    window.removeEventListener("keydown", onKeydown, true);
    watchObserver?.disconnect();
    fitObserver.disconnect();
    clearTimeout(fitTimer);
    window.removeEventListener("resize", scheduleFit);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("fullscreenchange", scheduleFit);
    endCleanup?.();
    for (const id of ["er-intent", "er-pill", "er-reveal", "er-comments", "er-strict-note", "er-end"]) document.getElementById(id)?.remove();
    root.removeAttribute("data-er-chat");
    document.addEventListener("yt-navigate-finish", () => {
      root.dataset.erPage = L.pageType(location.pathname);
    });
  }

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  }

  function waitFor(selector, callback, tries = 40) {
    const token = navToken;
    const attempt = (left) => {
      if (token !== navToken) return;
      const found = typeof selector === "function" ? selector() : document.querySelector(selector);
      if (found) callback(found);
      else if (left > 0) setTimeout(() => attempt(left - 1), 250);
    };
    attempt(tries);
  }

  function effective() {
    const strict = L.isStrict(settings, new Date());
    const paused = !strict && L.isPaused(pausedUntil, Date.now());
    return { hide: L.hiddenParts(settings, strict, paused), strict, paused };
  }

  function apply() {
    const { hide, strict, paused } = effective();
    for (const key of L.DEFAULT_HIDDEN) root.toggleAttribute(`data-er-show-${key}`, !hide[key]);
    for (const key of L.OPT_IN) root.toggleAttribute(`data-er-hide-${key}`, Boolean(hide[key]));
    root.toggleAttribute("data-er-strict", strict);
    root.toggleAttribute("data-er-no-autoplay", Boolean(settings.stopAutoplay) && !paused);
    if (paused) root.removeAttribute("data-er-autoplay-off");
    root.toggleAttribute("data-er-playlist", inList());
    renderPill(paused);
    return { hide, strict, paused };
  }

  function reconcileButtons(state, force = false) {
    const before = shownState;
    const page = root.dataset.erPage;
    const strictLine = strictText(state.strict);
    const now = {
      related: L.wantsButton("related", page, state),
      comments: L.wantsButton("comments", page, state),
      strictNote: page === "watch" ? strictLine : null,
      footnote: strictLine,
      paused: state.paused,
    };
    shownState = now;
    if (!before && !force) return;
    if (force || now.related !== before.related) mountReveal(now.related);
    if (force || now.comments !== before.comments) mountCommentsButton(now.comments);
    if (force || now.strictNote !== before.strictNote) mountStrictNote(now.strictNote);
    if (force || now.footnote !== before.footnote) renderFootnote();
    if (!force && before.paused && !now.paused && root.dataset.erPage === "watch") stopAutoplay();
  }

  function update() {
    reconcileButtons(apply());
  }

  function redirect() {
    if (effective().paused) return false;
    const onShorts = L.pageType(location.pathname) === "shorts" && effective().hide.shorts;
    const shortsTarget = onShorts && (settings.shortsMode === "block" ? "/" : L.shortsToWatch(location.pathname, location.search));
    if (shortsTarget && !passShortsGuard()) return false;
    const target = shortsTarget || (L.pageType(location.pathname) === "home" && L.homeRedirect(settings));
    if (!target) return false;
    redirecting = true;
    location.replace(target);
    return true;
  }

  function shortsRecord() {
    try {
      return JSON.parse(sessionStorage.getItem(SHORTS_KEY));
    } catch {
      return null;
    }
  }

  function passShortsGuard() {
    const verdict = L.shortsGuard(shortsRecord(), L.shortsId(location.pathname), Date.now());
    try {
      if (verdict.record) sessionStorage.setItem(SHORTS_KEY, JSON.stringify(verdict.record));
    } catch {}
    return verdict.redirect;
  }

  function shortsTripped() {
    return shortsRecord()?.tripped === true;
  }

  function onClick(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href^="/shorts/"]') : null;
    if (!link || !effective().hide.shorts) return;
    const url = new URL(link.href);
    const target = settings.shortsMode === "block" ? null : L.shortsToWatch(url.pathname, url.search);
    event.preventDefault();
    event.stopImmediatePropagation();
    if (target) location.assign(target);
  }

  function onKeydown(event) {
    if (!event.shiftKey || event.key.toLowerCase() !== "n" || event.metaKey || event.ctrlKey || event.altKey) return;
    // While a video loads, the page on screen can still be another one: block for the URL's video as well.
    if (!settings.stopAutoplay || (root.dataset.erPage !== "watch" && L.pageType(location.pathname) !== "watch") || inList()) return;
    if (effective().paused) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, [contenteditable]")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function startIntent(raw) {
    const text = raw.trim();
    if (!text) return;
    const go = () => location.assign(L.searchUrl(text));
    const ts = L.activeIntent(intent, Date.now()) === text ? intent.ts : Date.now();
    try {
      chrome.storage.local.set({ intent: { text, ts } }).then(go, go);
    } catch {
      go();
    }
  }

  function mountIntentPanel() {
    if (document.getElementById("er-intent")) return;
    const input = el("input", {
      type: "search",
      placeholder: t("intentPlaceholder"),
      "aria-label": t("intentAria"),
      autocomplete: "off",
    });
    const form = el(
      "form",
      {
        onsubmit: (event) => {
          event.preventDefault();
          startIntent(input.value);
        },
      },
      el("h1", {}, t("intentTitle")),
      input,
      el(
        "nav",
        {},
        el("a", { href: "/feed/subscriptions" }, t("linkSubscriptions")),
        el("a", { href: "/playlist?list=WL" }, t("linkWatchLater")),
        el("a", { href: "/feed/history" }, t("linkHistory")),
      ),
      el("p", { class: "er-footnote" }, footnoteText()),
    );
    document.body.append(el("div", { id: "er-intent" }, form));
  }

  function strictText(strict) {
    const status = L.strictStatus(settings, strict);
    if (!status) return null;
    const [key, time] = status;
    const line = time ? t(key, L.clockOf(time, chrome.i18n.getUILanguage())) : t(key);
    return line ? `${t("brandName")} · ${line}` : null;
  }

  function footnoteText() {
    return strictText(effective().strict) || footnote();
  }

  function renderFootnote() {
    const node = document.querySelector("#er-intent .er-footnote");
    const text = footnoteText();
    if (node && node.textContent !== text) node.textContent = text;
  }

  function mountStrictNote(text) {
    const gen = ++mountGen.strictNote;
    document.getElementById("er-strict-note")?.remove();
    if (!text) return;
    waitFor(COMMENTS, (comments) => {
      if (gen !== mountGen.strictNote) return;
      document.getElementById("er-strict-note")?.remove();
      comments.before(el("p", { id: "er-strict-note" }, text));
    });
  }

  function footnote() {
    try {
      const text = t(FOOTER_KEYS[L.browserHint(navigator, getComputedStyle(root))]);
      if (text) return text;
    } catch {}
    return t("intentFooter");
  }

  function renderPill(paused = effective().paused) {
    if (!document.body) return;
    const text = L.activeIntent(intent, Date.now());
    if (intent && !text) {
      intent = null;
      try {
        chrome.storage.local.remove("intent");
      } catch {}
    }
    let pill = document.getElementById("er-pill");
    if (!text || root.dataset.erPage === "home" || paused || onLanding()) {
      pill?.remove();
      return;
    }
    if (!pill) {
      pill = el(
        "div",
        { id: "er-pill", onfocusout: scheduleFit },
        el("a", { onclick: onPillLink }, searchIcon(), el("span")),
        el(
          "button",
          { type: "button", "aria-label": t("pillClear"), title: t("pillClear"), onclick: () => clearIntent(pill) },
          "×",
        ),
      );
      document.body.append(pill);
    }
    const link = pill.firstChild;
    const back = t("pillBack", text);
    link.lastChild.textContent = t("pillLabel", text);
    link.setAttribute("href", L.searchUrl(text));
    if (back) link.setAttribute("title", back);
    else link.removeAttribute("title");
    fitPill();
  }

  function fitPill() {
    clearTimeout(fitTimer);
    const pill = document.getElementById("er-pill");
    const player = root.dataset.erPage === "watch" ? document.getElementById("movie_player") : null;
    if (player !== fitPlayer) {
      fitObserver.disconnect();
      if (player) fitObserver.observe(player);
      fitPlayer = player;
    }
    if (!pill) return;
    const covers = Boolean(player) && !pill.contains(document.activeElement) && L.pillCovers(pill.getBoundingClientRect(), player.getBoundingClientRect());
    if (pill.hasAttribute("data-er-covered") !== covers) pill.toggleAttribute("data-er-covered", covers);
  }

  function scheduleFit() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitPill, 150);
  }

  function onScroll() {
    if (root.dataset.erPage === "watch" && document.getElementById("er-pill")) scheduleFit();
  }

  function searchIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z");
    svg.append(path);
    return svg;
  }

  function onPillLink(event) {
    const target = new URL(event.currentTarget.href);
    const same = target.pathname === location.pathname && target.searchParams.get("search_query") === new URLSearchParams(location.search).get("search_query");
    if (same && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      scrollTo({ top: 0 });
    }
  }

  function clearIntent(pill) {
    if (pill.contains(document.activeElement)) document.querySelector('input[name="search_query"]')?.focus();
    try {
      chrome.storage.local.remove("intent");
    } catch {
      intent = null;
      pill.remove();
    }
  }

  function mountReveal(want) {
    const gen = ++mountGen.related;
    document.getElementById("er-reveal")?.remove();
    root.removeAttribute("data-er-reveal");
    if (!want) return;
    waitFor(relatedAnchor, (related) => {
      if (gen === mountGen.related && L.wantsButton("related", root.dataset.erPage, effective())) placeReveal(related);
    });
  }

  function relatedAnchor() {
    return document.querySelector("ytd-watch-grid #bottom-grid") || document.querySelector(`${L.SELECTORS.watchScope} #related`);
  }

  function placeReveal(related) {
    let button = document.getElementById("er-reveal");
    if (!button) {
      button = el("button", { id: "er-reveal", type: "button", "aria-live": "polite" }, t("revealButton"));
      button.addEventListener("click", () => countdown(button), { once: true });
    }
    if (button.nextElementSibling !== related) related.before(button);
  }

  function keepRevealInPlace() {
    const button = document.getElementById("er-reveal");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    const related = relatedAnchor();
    if (related) placeReveal(related);
  }

  function keepCommentsInPlace() {
    const comments = document.querySelector(COMMENTS);
    if (!comments) return;
    for (const id of ["er-strict-note", "er-comments"]) {
      const node = document.getElementById(id);
      if (node && node.nextElementSibling !== comments) comments.before(node);
    }
  }

  function mountCommentsButton(want) {
    const gen = ++mountGen.comments;
    document.getElementById("er-comments")?.remove();
    root.removeAttribute("data-er-reveal-comments");
    for (const node of document.querySelectorAll(`${COMMENTS}, ${COMMENTS_PANEL}`)) node.removeAttribute("tabindex");
    if (!want) return;
    waitFor(COMMENTS, (comments) => {
      if (gen !== mountGen.comments || !L.wantsButton("comments", root.dataset.erPage, effective())) return;
      document.getElementById("er-comments")?.remove();
      const button = el(
        "button",
        {
          id: "er-comments",
          type: "button",
          onclick: () => {
            root.setAttribute("data-er-reveal-comments", "");
            button.remove();
            const target = (comments.hidden && document.querySelector(COMMENTS_PANEL)) || comments;
            target.setAttribute("tabindex", "-1");
            target.focus({ preventScroll: true });
          },
        },
        t("commentsButton"),
      );
      comments.before(button);
    });
  }

  function countdown(button) {
    let left = settings.revealSeconds;
    const total = left;
    button.setAttribute("aria-disabled", "true");
    const tick = () => {
      if (!button.isConnected) return;
      if (left <= 0) {
        const hadFocus = button === document.activeElement;
        root.setAttribute("data-er-reveal", "");
        button.remove();
        const related = relatedAnchor();
        if (hadFocus && related) {
          related.setAttribute("tabindex", "-1");
          related.focus({ preventScroll: true });
        }
        return;
      }
      if (left < total) button.removeAttribute("aria-live");
      button.textContent = t("revealCountdown", left);
      left -= 1;
      setTimeout(tick, 1000);
    };
    tick();
  }

  function inList() {
    const watch = document.querySelector("ytd-watch-flexy, ytd-watch-grid");
    return L.inList(shownSearch ?? location.search, watch ? watch.hasAttribute("playlist") : null);
  }

  let watchObserver = null;

  function watchListPanel() {
    waitFor("ytd-watch-flexy, ytd-watch-grid", (watch) => {
      if (watchObserver) return;
      const sync = () => {
        if (!alive()) return shutdown();
        root.toggleAttribute("data-er-playlist", inList());
      };
      watchObserver = new MutationObserver(sync);
      watchObserver.observe(watch, { attributes: true, attributeFilter: ["playlist"] });
      sync();
    });
  }

  function setAutoplayFlag(on) {
    if (autoplayFlag === on) return;
    autoplayFlag = on;
    try {
      if (on) chrome.storage.local.set({ autoplayOff: true });
      else chrome.storage.local.remove("autoplayOff");
    } catch {}
  }

  function stopAutoplay() {
    if (!settings.stopAutoplay || root.dataset.erPage !== "watch" || effective().paused) return;
    waitFor(`${AUTOPLAY_BUTTON}:not([style*="none"])`, (button) => {
      if (!settings.stopAutoplay || effective().paused) return;
      const toggle = button.querySelector(".ytp-autonav-toggle-button");
      const clicked = toggle?.getAttribute("aria-checked") === "true";
      const video = playerVideo;
      stopTriedAt = Date.now();
      if (clicked) button.click();
      setTimeout(() => {
        const off = toggle?.getAttribute("aria-checked") === "false";
        if (off && video === playerVideo && !adShowing()) stoppedVideo = video;
        root.toggleAttribute("data-er-autoplay-off", off);
        if (clicked && off) setAutoplayFlag(true);
        restoreAutoplay();
      }, 300);
    });
  }

  function restoreAutoplay() {
    if (settings.stopAutoplay || !autoplayFlag || root.dataset.erPage !== "watch") return;
    const owed = autoplayFlag;
    waitFor(`${AUTOPLAY_BUTTON}:not([style*="none"])`, (button) => {
      if (settings.stopAutoplay || !owed) return;
      if (button.querySelector(".ytp-autonav-toggle-button")?.getAttribute("aria-checked") !== "false") return;
      button.click();
      setTimeout(syncAutoplayOff, 300);
    });
  }

  function autoplayChecked() {
    return document.querySelector(`${AUTOPLAY_BUTTON}:not([style*="none"]) .ytp-autonav-toggle-button`)?.getAttribute("aria-checked");
  }

  function syncAutoplayOff() {
    if (autoplayChecked() !== "true") return;
    root.removeAttribute("data-er-autoplay-off");
    if (root.dataset.erPage !== "watch" || inList()) return;
    if (settings.stopAutoplay && effective().paused) return;
    if (settings.stopAutoplay && (!playerVideo || stoppedVideo !== playerVideo)) return;
    setAutoplayFlag(false);
  }

  function cancelUpNext() {
    if (!settings.stopAutoplay || autoplayChecked() === "false" || effective().paused) return;
    document.querySelector(".ytp-autonav-endscreen-upnext-cancel-button")?.click();
  }

  function onLanding() {
    return Boolean(landing) && landing === shownVideo;
  }

  function landingTitle() {
    if (!onLanding()) return null;
    const title = Array.from((document.querySelector("ytd-watch-metadata h1")?.textContent || "").replace(/\s+/g, " ").trim());
    return title.length > 80 ? `${title.slice(0, 79).join("").trimEnd()}…` : title.join("") || null;
  }

  function removeEndPrompt() {
    endCleanup?.();
    document.getElementById("er-end")?.remove();
  }

  function showEndPrompt(player, landed) {
    removeEndPrompt();
    const text = landed ? null : L.activeIntent(intent, Date.now());
    const errand = landed ? null : activeErrandId();
    const came = landed || text;
    const dismiss = () => {
      const prompt = document.getElementById("er-end");
      const hadFocus = Boolean(prompt?.contains(document.activeElement));
      removeEndPrompt();
      if (hadFocus) player.focus({ preventScroll: true });
    };
    const actions = [
      el(
        "button",
        { type: "button", class: "er-primary", onclick: () => send({ type: "close-tab", errand }) || dismiss() },
        t("endClose"),
      ),
    ];
    if (text) {
      actions.push(el("button", { type: "button", onclick: () => location.assign(L.searchUrl(text)) }, t("endBack")));
    }
    actions.push(el("button", { type: "button", onclick: dismiss }, t("endStay")));
    const question = came ? t("endQuestionWithIntent", came) : t("endQuestion");
    const onkeydown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    const prompt = el("div", { id: "er-end", role: "dialog", tabindex: "-1", "aria-label": question, onkeydown }, el("p", {}, question), el("div", { class: "er-actions" }, ...actions));
    const fit = () => {
      const bottom = controlBarInset(player);
      if (bottom === null) prompt.style.removeProperty("--er-end-bottom");
      else prompt.style.setProperty("--er-end-bottom", `${bottom}px`);
    };
    fit();
    const focusable = L.canTakeFocus(document.activeElement, document.body, player);
    player.append(prompt);
    if (focusable) prompt.focus({ preventScroll: true });
    const refit = () => requestAnimationFrame(() => prompt.isConnected && fit());
    const resize = new ResizeObserver(refit);
    resize.observe(player);
    const bar = player.querySelector(".ytp-chrome-bottom");
    if (bar) resize.observe(bar);
    document.addEventListener("fullscreenchange", refit);
    endCleanup = () => {
      resize.disconnect();
      document.removeEventListener("fullscreenchange", refit);
      endCleanup = null;
    };
  }

  function controlBarInset(player) {
    const bar = player.querySelector(".ytp-chrome-bottom")?.getBoundingClientRect();
    const box = player.getBoundingClientRect();
    if (!bar || bar.height <= 0) return null;
    const inset = Math.ceil(box.bottom - bar.top);
    return inset > 0 && inset < box.height / 2 ? inset : null;
  }

  function activeErrandId() {
    return L.activeIntent(intent, Date.now()) ? intent.ts : null;
  }

  function onEnded(event) {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    if (!video.classList.contains("html5-main-video") || root.dataset.erPage !== "watch") return;
    const player = document.getElementById("movie_player");
    if (!player || player.classList.contains("ad-showing")) return;
    if (!alive()) return shutdown();
    if (effective().paused) return;
    syncAutoplayOff();
    const landed = landingTitle();
    const errand = landed ? null : activeErrandId();
    if (errand !== null) send({ type: "errand", kind: "done", id: errand });
    if (!settings.endPrompt || inList()) return;
    setTimeout(cancelUpNext, 300);
    showEndPrompt(player, landed);
  }

  function reportHealth(page, missing) {
    if (missing) root.setAttribute("data-er-health", missing.join(",") || "ok");
    else root.removeAttribute("data-er-health");
    send({ type: "health", page, missing: missing || [] });
  }

  function scheduleHealth() {
    clearTimeout(healthTimer);
    let pending = null;
    let runs = 0;
    const page = root.dataset.erPage;
    const checks = L.HEALTH[page];
    if (!checks) {
      const { hide, paused } = effective();
      reportHealth(page, paused ? null : page === "shorts" && hide.shorts && shortsTripped() ? ["shorts"] : []);
      return;
    }
    if (effective().paused) {
      reportHealth(page, null);
      return;
    }
    healthTimer = setTimeout(function check() {
      if (document.hidden) {
        if (!waitingVisible) {
          waitingVisible = true;
          document.addEventListener(
            "visibilitychange",
            () => {
              waitingVisible = false;
              scheduleHealth();
            },
            { once: true },
          );
        }
        return;
      }
      const { hide, paused } = effective();
      if (paused) {
        reportHealth(page, null);
        return;
      }
      const live = Boolean(document.querySelector("ytd-live-chat-frame"));
      const playable = Number.isFinite(document.querySelector("video.html5-main-video")?.duration);
      const active = { ...hide, autoplay: Boolean(settings.stopAutoplay) };
      const missing = L.healthChecks(page, active, { live, playable })
        .filter(([, selector]) => !document.querySelector(selector))
        .map(([name]) => name);
      if (hide.shorts && visibleShorts() > 0) missing.push("shorts");
      for (const [name, selector] of L.LEAKS[page] || []) {
        if (hide[name] && !missing.includes(name) && isVisible(selector)) missing.push(name);
      }
      runs += 1;
      const verdict = L.confirmHealth(pending, missing);
      pending = verdict.pending;
      if (verdict.report) reportHealth(page, verdict.report);
      else if (runs < L.HEALTH_MAX_CHECKS) healthTimer = setTimeout(check, L.HEALTH_DELAY_MS);
      else reportHealth(page, pending);
    }, L.HEALTH_DELAY_MS);
  }

  function tagShorts() {
    if (!effective().hide.shorts) return;
    const guide = document.querySelector(SHORTS_GUIDE);
    const guideLabel = guide?.getAttribute("title") || guide?.textContent || "";
    for (const node of document.querySelectorAll("yt-tab-shape, yt-chip-cloud-chip-renderer")) {
      node.toggleAttribute("data-er-shorts", L.isShortsTitle(node.getAttribute("tab-title") || node.textContent, guideLabel));
    }
  }

  function isVisible(selector) {
    return [...document.querySelectorAll(selector)].some((node) => node.getBoundingClientRect().height > 0);
  }

  function visibleShorts() {
    return [...document.querySelectorAll('a[href^="/shorts/"]')].filter(
      (link) => link.getClientRects().length > 0 && !link.closest(SHORTS_LINK_ALLOWED),
    ).length;
  }

  // What the URL decides, at once: redirects, the landing video, Shorts tabs. Returns false after a redirect.
  function onRoute() {
    lastHref = location.href;
    navAt = Date.now();
    const video = L.pageType(location.pathname) === "watch" ? L.watchVideoId(location.pathname, location.search) : null;
    if (!video || video !== currentVideo) currentVideo = video;
    if (landing === undefined) {
      landing = L.landingVideo(document.referrer, performance.getEntriesByType("navigation")[0]?.type === "navigate", video, storedLanding());
      keepLanding();
    }
    if (redirect()) return false;
    setTimeout(tagShorts, 1500);
    return true;
  }

  // The one place that decides which page Errand acts on: the page YouTube shows (L.shownPage), with the
  // video it shows. Everything visual reads data-er-page and runs again only when that changes.
  function sync(initial = false) {
    if (!alive()) return shutdown();
    if (redirecting && location.href === lastHref) return; // a redirect is unloading this page
    redirecting = false;
    const routed = location.href !== lastHref;
    if (routed && !onRoute()) return;
    observePages();
    const { page, src, video } = currentShown();
    if (root.dataset.erPageSrc !== src) root.dataset.erPageSrc = src;
    const key = `${page}:${video ?? ""}`;
    if (key === shownKey) {
      // Same kind of page at a new URL (another search, another channel; the same video with other params):
      // nothing to swap on screen, but the new page gets its own filter check, as before.
      if (routed && L.pageType(location.pathname) === page && (page !== "watch" || video === currentVideo)) {
        shownSearch = location.search;
        update();
        if (page !== "watch") scheduleHealth();
      }
    } else {
      shownKey = key;
      shownSearch = location.search;
      shownVideo = video;
      // The landing video stops being one once another page or video is on screen (the end question after F5 is
      // for that video only).
      if (landing && landing !== video) {
        landing = null;
        keepLanding();
      }
      root.dataset.erPage = page;
      onShownChange(initial);
    }
    syncPlayer();
  }

  // The player ignores the autoplay toggle while it is still loading the next video, which is after the watch
  // page is already on screen. So the toggle waits for the video itself: video-id on the watch page, or
  // yt-navigate-finish if YouTube ever drops that attribute.
  function syncPlayer() {
    if (root.dataset.erPage !== "watch") {
      playerVideo = null;
      stoppedVideo = null;
      return;
    }
    const loaded = shownWatch()?.getAttribute("video-id") || (finishedHref === location.href ? currentVideo : null);
    if (!loaded || loaded === playerVideo) return;
    playerVideo = loaded;
    root.removeAttribute("data-er-autoplay-off");
    stopAutoplay();
    restoreAutoplay();
  }

  function shownWatch() {
    const manager = observedManager?.isConnected ? observedManager : document.querySelector("ytd-page-manager");
    return manager ? [...manager.children].find((node) => L.pageOf(node.tagName) === "watch" && !node.hasAttribute("hidden")) : null;
  }

  function onShownChange(initial) {
    navToken += 1;
    const state = apply();
    if (root.dataset.erPage === "watch") watchListPanel();
    removeEndPrompt();
    reconcileButtons(state, true);
    syncChat();
    fitPill();
    scheduleHealth();
    if (root.dataset.erPage === "home") focusIntentBox(!initial);
  }

  function currentShown() {
    const manager = observedManager?.isConnected ? observedManager : document.querySelector("ytd-page-manager");
    const children = manager ? [...manager.children] : [];
    const { paused } = effective();
    const shown = L.shownPage({
      pages: children.map((node) => ({ tag: node.tagName, subtype: node.getAttribute("page-subtype"), hidden: node.hasAttribute("hidden") })),
      urlPage: L.pageType(location.pathname),
      prevPage: shownKey === null ? null : root.dataset.erPage,
      sinceNav: Date.now() - navAt,
      trusted: pagesTrusted,
      // Back to a cached home shows it before the URL turns "/" and the home redirect runs.
      homeBlocked: !paused && Boolean(L.homeRedirect(settings)) && L.pageType(location.pathname) !== "home",
    });
    // Two pages still shown after a navigation settled, on two different navigations: YouTube no longer hides old
    // pages, so the URL is the better guide for this tab (one slow navigation alone doesn't decide it).
    if (shown.ambiguous && Date.now() - navAt >= L.SETTLE_MS && ambiguousAt !== navAt) {
      ambiguousAt = navAt;
      ambiguousNavs += 1;
      if (ambiguousNavs >= 2) {
        pagesTrusted = false;
        root.setAttribute("data-er-pages-untrusted", "");
      }
    }
    if (shown.page !== "watch") return { ...shown, video: null };
    const watch = shown.src === "dom" ? shownWatch() : null;
    return { ...shown, video: watch?.getAttribute("video-id") || currentVideo };
  }

  // Wakes sync() the moment YouTube shows or hides a page, or swaps the video on the watch page.
  function observePages() {
    const manager = document.querySelector("ytd-page-manager");
    if (!manager) return;
    if (manager !== observedManager) {
      pageObserver?.disconnect();
      pageObserver = new MutationObserver(() => sync());
      pageObserver.observe(manager, { childList: true });
      observedManager = manager;
      observedPages = new WeakSet();
    }
    for (const page of manager.children) {
      if (observedPages.has(page)) continue;
      pageObserver.observe(page, { attributes: true, attributeFilter: ["hidden", "page-subtype", "video-id"] });
      observedPages.add(page);
    }
  }

  function syncChat() {
    const height = Math.max(0, ...[...document.querySelectorAll("ytd-live-chat-frame")].map((frame) => frame.getBoundingClientRect().height));
    const chat = L.chatShown(root.dataset.erPage, height);
    if (root.hasAttribute("data-er-chat") === chat) return;
    root.toggleAttribute("data-er-chat", chat);
    fitPill();
  }

  function storedLanding() {
    try {
      return sessionStorage.getItem(LANDING_KEY);
    } catch {
      return null;
    }
  }

  function keepLanding() {
    try {
      if (landing) sessionStorage.setItem(LANDING_KEY, landing);
      else sessionStorage.removeItem(LANDING_KEY);
    } catch {}
  }

  function focusIntentBox(late = false) {
    const input = document.querySelector("#er-intent input");
    if (!input) return;
    const text = L.activeIntent(intent, Date.now());
    if (text) input.value = text;
    else if (prefilled !== null && input.value === prefilled) input.value = "";
    prefilled = text;
    // Shown late: don't take the cursor from a field the person has already started typing in.
    if (late && document.activeElement !== input && document.activeElement?.matches("input, textarea, [contenteditable]:not([contenteditable='false'])")) return;
    input.focus();
    input.select();
  }

  function whenBody(callback) {
    if (document.body) return callback();
    const observer = new MutationObserver(() => {
      if (!document.body) return;
      observer.disconnect();
      callback();
    });
    observer.observe(root, { childList: true });
  }

  function onPlay(event) {
    if (event.target instanceof HTMLVideoElement && event.target.classList.contains("html5-main-video")) removeEndPrompt();
  }

  // The player ignores the toggle while it loads a video or plays an ad. Until Errand has seen it off once for
  // this video, try again every 2 s (the 1 s poll). After that the person's own choice stands.
  function retryStopAutoplay() {
    if (root.dataset.erPage !== "watch" || !playerVideo || effective().paused || adShowing() || Date.now() - stopTriedAt < 2000) return;
    const checked = autoplayChecked();
    if (settings.stopAutoplay) {
      if (stoppedVideo === playerVideo) return;
      if (checked === "false") stoppedVideo = playerVideo; // off and held 2 s since the last try, outside an ad
      else if (checked === "true") stopAutoplay();
    } else if (autoplayFlag && checked === "false") {
      // "Leave it to YouTube": give back autoplay Errand turned off, also once the player is ready for it.
      stopTriedAt = Date.now();
      restoreAutoplay();
    }
  }

  function adShowing() {
    return Boolean(document.getElementById("movie_player")?.classList.contains("ad-showing"));
  }

  function scheduleResume() {
    clearTimeout(resumeTimer);
    if (!L.isPaused(pausedUntil, Date.now())) return;
    resumeTimer = setTimeout(resume, pausedUntil - Date.now() + 250);
  }

  function resume() {
    update();
    send({ type: "pause-ended" });
  }

  function load() {
    return chrome.storage.local.get(["settings", "intent", "pausedUntil", "autoplayOff"]).then((data) => {
      settings = L.mergeSettings(data.settings);
      autoplayFlag = data.autoplayOff === true;
      intent = data.intent ?? null;
      pausedUntil = data.pausedUntil ?? null;
      scheduleResume();
    });
  }

  load().then(() => {
    apply();
    if (redirect()) return;
    for (const type of NAV_EVENTS) document.addEventListener(type, onNavEvent);
    window.addEventListener("popstate", onNavEvent);
    document.addEventListener("ended", onEnded, true);
    document.addEventListener("play", onPlay, true);
    whenBody(() => {
      mountIntentPanel();
      finishedHref ??= location.href; // a full load is finished; yt-navigate-finish may have fired before we listened
      sync(true);
      watchListPanel();
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.settings) {
      const wasStopping = L.mergeSettings(changes.settings.oldValue).stopAutoplay;
      settings = L.mergeSettings(changes.settings.newValue);
      update();
      if (settings.stopAutoplay && !wasStopping) stopAutoplay();
      restoreAutoplay();
      scheduleHealth();
    }
    if (changes.autoplayOff) autoplayFlag = changes.autoplayOff.newValue === true;
    if (changes.intent) {
      intent = changes.intent.newValue ?? null;
      renderPill();
    }
    if (changes.pausedUntil) {
      pausedUntil = changes.pausedUntil.newValue ?? null;
      update();
      scheduleResume();
      scheduleHealth();
    }
  });

  document.addEventListener("click", onClick, true);
  window.addEventListener("keydown", onKeydown, true);
  window.addEventListener("resize", scheduleFit);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("fullscreenchange", scheduleFit);

  pollTimer = setInterval(() => {
    if (!alive()) return shutdown();
    if (document.hidden || lastHref === null) return;
    const href = lastHref;
    sync();
    if (location.href === href) {
      keepRevealInPlace();
      keepCommentsInPlace();
      syncAutoplayOff();
      retryStopAutoplay();
    }
    tagShorts();
    syncChat();
    if (root.dataset.erPage === "watch" && !fitPlayer?.isConnected) fitPill();
  }, 1000);

  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || !alive() || lastHref === null) return;
    load().then(() => {
      sync();
      update();
      scheduleHealth();
    });
  });

  heartbeatTimer = setInterval(() => {
    if (!alive()) return shutdown();
    const wasStrict = root.hasAttribute("data-er-strict");
    update();
    if (root.hasAttribute("data-er-strict") !== wasStrict) send({ type: "sync" });
  }, 60_000);
})();
