const L = globalThis.ErrandLib;
const t = L.translator(chrome.i18n);

const PIN_KEYS = { default: "welcomePin", edge: "welcomePin", opera: "welcomePinOpera", yandex: "welcomePinYandex", any: "welcomePinAny" };
const YOUTUBE_TABS = "https://www.youtube.com/*";
const again = new URLSearchParams(location.search).has("again");

function pinStep() {
  try {
    const key = PIN_KEYS[L.browserHint(navigator, getComputedStyle(document.documentElement))];
    if (key && t(key)) document.getElementById("pin").dataset.i18n = key;
  } catch {}
}

function returningVisit() {
  document.querySelector(".steps").hidden = true;
  for (const node of document.querySelectorAll('[data-i18n="welcomeTitle"]')) node.dataset.i18n = "lookAgain";
}

const youtubeTabs = () => chrome.tabs.query({ url: YOUTUBE_TABS }).catch(() => null);

async function reloadStep() {
  if (!chrome.runtime.getManifest().host_permissions?.includes(YOUTUBE_TABS)) return;
  const tabs = await youtubeTabs();
  if (!tabs) return;
  const step = document.getElementById("reload");
  if (!tabs.length) return step.remove();
  const button = document.createElement("button");
  button.type = "button";
  button.id = "reloadTabs";
  button.textContent = t("welcomeReloadTabs", tabs.length);
  button.addEventListener(
    "click",
    async () => {
      button.disabled = true;
      const open = (await youtubeTabs()) || [];
      await Promise.all(open.map((tab) => chrome.tabs.reload(tab.id).catch(() => {})));
      button.textContent = t("welcomeReloadDone");
    },
    { once: true },
  );
  delete step.dataset.i18n;
  step.replaceChildren(button);
}

function renderLines(id) {
  const list = document.getElementById("lines");
  document.querySelector('h2[data-i18n="welcomeChanges"]').hidden = !id;
  document.getElementById("custom").hidden = Boolean(id);
  const choices = document.querySelector("fieldset");
  if (id) choices.removeAttribute("aria-describedby");
  else choices.setAttribute("aria-describedby", "custom");
  list.replaceChildren(
    ...(id ? L.welcomeLines(id) : []).map((key) => {
      const item = document.createElement("li");
      item.textContent = t(key);
      return item;
    }),
  );
}

async function init() {
  pinStep();
  if (again) returningVisit();
  else await reloadStep();
  L.localizeDocument(document, t, chrome.i18n.getUILanguage());
  const data = await chrome.storage.local.get("settings");
  const current = L.presetOf(data.settings);
  for (const radio of document.querySelectorAll('input[name="preset"]')) {
    radio.checked = radio.value === current;
    radio.addEventListener("change", async () => {
      await chrome.runtime.sendMessage({ type: "preset", id: radio.value }).catch(async () => {
        const fresh = await chrome.storage.local.get("settings");
        await chrome.storage.local.set({ settings: L.applyPreset(L.mergeSettings(fresh.settings), radio.value) });
      });
      renderLines(radio.value);
    });
  }
  renderLines(current);
}

init();
