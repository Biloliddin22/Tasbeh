const freestyleKey = "tasbeh";
const dailyKey = "tasbeh.daily";
const preferencesKey = "tasbeh.prefs";
const sessionWelcomeKey = "tasbeh.sessionWelcome";
const limits = [11, 33, 99, 1000];
const dailySize = 5;
const languages = ["uz", "ru", "en"];
const wishes = translations.uz.wishes;

const openZikrMenu = document.getElementById("openZikrMenu");
const selectedZikr = document.getElementById("selectedZikr");
const zikrMenu = document.getElementById("zikrMenu");
const zikrChoices = document.getElementById("zikrList");
const favoritesToggle = document.getElementById("favoritesToggle");
const browseZikrs = document.getElementById("browseZikrs");
const reorderFavorites = document.getElementById("reorderFavorites");
const favoriteOrderStatus = document.getElementById("favoriteOrderStatus");
const favoritesEmpty = document.getElementById("favoritesEmpty");
const favoriteLimit = document.getElementById("favoriteLimit");
const repeatMenu = document.getElementById("repeatMenu");
const repeatForm = document.getElementById("repeatForm");
const repeatInput = document.getElementById("repeatInput");
const repeatError = document.getElementById("repeatError");
const nativePopover = "showPopover" in HTMLElement.prototype;
const limitSelect = document.getElementById("limitSelect");
const zikrText = document.getElementById("zikrText");
const counter = document.getElementById("counter");
const count = document.getElementById("count");
const counterLimit = document.getElementById("counterLimit");
const cycles = document.getElementById("cycles");
const reset = document.getElementById("reset");
const freestyleMode = document.getElementById("freestyleMode");
const dailyMode = document.getElementById("dailyMode");
const freestyleControls = document.getElementById("freestyleControls");
const optionsMenu = document.getElementById("optionsMenu");
const optionsToggle = document.getElementById("optionsToggle");
const resetCycles = document.getElementById("resetCycles");
const themeToggle = document.getElementById("themeToggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const languageButtons = document.querySelectorAll("[data-language]");
const languageSwitch = document.querySelector(".language-switch");
const guideDemo = document.getElementById("guideDemo");
const guideDemoCount = document.getElementById("guideDemoCount");
const guideDemoHint = guideDemo.querySelector("[data-i18n]");
const greeting = document.getElementById("greeting");
const sessionWelcome = document.getElementById("sessionWelcome");
const openDaily = document.getElementById("openDaily");
const dailyPreview = document.getElementById("dailyPreview");
const dailyMenu = document.getElementById("dailyMenu");
const dailyToday = document.getElementById("dailyToday");
const dailyTotal = document.getElementById("dailyTotal");
const dailyList = document.getElementById("dailyList");
const freestyleSound = document.getElementById("freestyleSound");
const dailySound = document.getElementById("dailySound");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let freestyle = loadFreestyle();
let zikrRows;
let browseAllZikrs = false;
let reorderingFavorites = false;
let pickerHeightAnimation;
let pickerListAnimation;
let editingFavorite;
let returnToZikrMenu = false;
let { mode, daily, draws } = loadDaily();
let preferences = loadPreferences();
let renderedDaily;
let menuRows = [];
let textAnimation;
let countAnimation;
let demoAnimation;
let resetAnimation;
let demoTaps = 0;
let greetingTimer;
let visibleWish;
let sessionWelcomeHandled = false;
let themeTransitionTimer;

function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn("Tasbeh progress could not be saved", error);
  }
}

function nonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function loadFreestyle() {
  const saved = readSaved(freestyleKey);
  const items = {};
  for (const [key, item] of Object.entries(saved?.favorites?.items || {})) {
    const index = Number(key);
    if (!nonnegativeInteger(index) || index >= zikrList.length || String(index) !== key
      || !item || typeof item !== "object" || Array.isArray(item)) continue;
    const limit = validRepeatLimit(item.limit) ? item.limit : 33;
    items[index] = { limit, count: nonnegativeInteger(item.count) && item.count < limit ? item.count : 0 };
  }
  const savedOrder = Array.isArray(saved?.favorites?.order) ? saved.favorites.order : [];
  const order = [...new Set([...savedOrder, ...freestyleOrder])]
    .filter(index => nonnegativeInteger(index) && Object.hasOwn(items, index));
  const index = order.includes(saved?.favorites?.index) ? saved.favorites.index : order[0];
  return {
    count: nonnegativeInteger(saved?.count) ? saved.count : 0,
    limit: limits.includes(saved?.limit) ? saved.limit : 33,
    cycles: nonnegativeInteger(saved?.cycles) ? saved.cycles : 0,
    index: nonnegativeInteger(saved?.index) && saved.index < zikrList.length ? saved.index : 0,
    favorites: { enabled: saved?.favorites?.enabled === true, index, items, order },
  };
}

function validRepeatLimit(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function favoriteOrder() {
  return freestyle.favorites.order;
}

function moveFavorite(index, direction) {
  const order = favoriteOrder().slice();
  const position = order.indexOf(index);
  const next = position + direction;
  if (position < 0 || next < 0 || next >= order.length) return;
  const movingRows = [index, order[next]].map(value => zikrRows.find(entry => entry.index === value).row);
  const previousTops = reduceMotion.matches ? [] : movingRows.map(row => row.getBoundingClientRect().top);
  movingRows.forEach(row => row.getAnimations().forEach(animation => animation.cancel()));
  [order[position], order[next]] = [order[next], order[position]];
  freestyle.favorites.order = order;
  save(freestyleKey, freestyle);
  render();
  const entry = zikrRows.find(entry => entry.index === index);
  (direction < 0 ? entry.up : entry.down).focus({ preventScroll: true });
  entry.row.scrollIntoView({ block: "nearest" });
  if (!reduceMotion.matches) {
    const nextTops = movingRows.map(row => row.getBoundingClientRect().top);
    movingRows.forEach((row, rowIndex) => {
      row.animate([
        { transform: `translateY(${previousTops[rowIndex] - nextTops[rowIndex]}px)` },
        { transform: "translateY(0)" },
      ], { duration: 280, easing: "cubic-bezier(.22, 1, .36, 1)" });
    });
  }
  favoriteOrderStatus.textContent = messages().favoritePosition(zikrList[index].text, next + 1, order.length);
}

function animateZikrFilter(update) {
  const animate = zikrMenuOpen() && !reduceMotion.matches;
  // Read the current animated height before cancelling, so rapid toggles continue smoothly.
  const previousHeight = animate ? zikrMenu.getBoundingClientRect().height : 0;
  pickerHeightAnimation?.cancel();
  pickerListAnimation?.cancel();
  zikrRows?.forEach(entry => entry.row.getAnimations().forEach(animation => animation.cancel()));
  update();
  if (!animate) return;
  const nextHeight = zikrMenu.getBoundingClientRect().height;
  if (Math.abs(nextHeight - previousHeight) > .5) {
    pickerHeightAnimation = zikrMenu.animate([
      { height: `${previousHeight}px` },
      { height: `${nextHeight}px` },
    ], { duration: 320, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }
  pickerListAnimation = zikrChoices.animate([
    { opacity: .45, transform: "translateY(4px)" },
    { opacity: 1, transform: "translateY(0)" },
  ], { duration: 220, easing: "cubic-bezier(.22, 1, .36, 1)" });
}

reduceMotion.addEventListener("change", () => {
  if (!reduceMotion.matches) return;
  pickerHeightAnimation?.cancel();
  pickerListAnimation?.cancel();
  zikrRows?.forEach(entry => entry.row.getAnimations().forEach(animation => animation.cancel()));
});

function currentFreestyle() {
  if (!freestyle.favorites.enabled) return freestyle;
  const index = freestyle.favorites.index;
  const item = freestyle.favorites.items[index];
  return item ? { ...item, index } : null;
}

function renderZikrMenu() {
  if (!zikrRows) {
    zikrRows = freestyleOrder.map(index => {
      const row = document.createElement("li");
      row.className = "zikr-choice";
      const select = document.createElement("button");
      select.type = "button";
      select.className = "choose-zikr";
      select.textContent = zikrList[index].text;
      select.addEventListener("click", () => {
        if (freestyle.favorites.enabled) freestyle.favorites.index = index;
        else freestyle.index = index;
        save(freestyleKey, freestyle);
        render();
        closeZikrMenu();
        openZikrMenu.focus();
      });
      const repeats = document.createElement("button");
      repeats.type = "button";
      repeats.className = "favorite-repeats";
      repeats.setAttribute("aria-haspopup", "dialog");
      repeats.addEventListener("click", () => showRepeatMenu(index, true));
      const star = document.createElement("button");
      star.type = "button";
      star.className = "favorite-star";
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.classList.add("favorite-icon");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("aria-hidden", "true");
      icon.setAttribute("focusable", "false");
      const shape = document.createElementNS("http://www.w3.org/2000/svg", "use");
      shape.setAttribute("href", "#tasbeh-star");
      icon.append(shape);
      star.append(icon);
      star.addEventListener("click", () => {
        const favorites = freestyle.favorites;
        if (Object.hasOwn(favorites.items, index)) {
          const order = favoriteOrder();
          const position = order.indexOf(index);
          delete favorites.items[index];
          favorites.order = order.filter(value => value !== index);
          if (favorites.index === index) favorites.index = order[(position + 1) % order.length];
          if (!Object.hasOwn(favorites.items, favorites.index)) favorites.index = favoriteOrder()[0];
          // Keep the newly unstarred row visible while managing the list.
          if (favorites.enabled) browseAllZikrs = true;
        } else {
          favorites.items[index] = { count: 0, limit: 33 };
          favorites.order.push(index);
          if (favorites.index === undefined) favorites.index = index;
        }
        save(freestyleKey, freestyle);
        render();
      });
      const moves = document.createElement("div");
      moves.className = "favorite-moves";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "favorite-move move-up";
      up.addEventListener("click", () => moveFavorite(index, -1));
      const down = document.createElement("button");
      down.type = "button";
      down.className = "favorite-move move-down";
      down.addEventListener("click", () => moveFavorite(index, 1));
      moves.append(up, down);
      row.append(select, repeats, star, moves);
      return { index, row, select, repeats, star, moves, up, down };
    });
    zikrChoices.replaceChildren(...zikrRows.map(entry => entry.row));
  }
  const favorites = freestyle.favorites;
  const current = currentFreestyle();
  const text = messages();
  const order = favoriteOrder();
  if (!favorites.enabled || browseAllZikrs || order.length < 2) reorderingFavorites = false;
  favoritesToggle.setAttribute("aria-checked", String(favorites.enabled));
  browseZikrs.hidden = !favorites.enabled;
  browseZikrs.textContent = browseAllZikrs ? text.onlyFavorites : text.allZikrs;
  browseZikrs.setAttribute("aria-pressed", String(browseAllZikrs));
  reorderFavorites.hidden = !favorites.enabled || order.length < 2;
  reorderFavorites.textContent = reorderingFavorites ? text.done : text.reorderFavorites;
  reorderFavorites.setAttribute("aria-pressed", String(reorderingFavorites));
  favoritesEmpty.hidden = !favorites.enabled || order.length > 0 || browseAllZikrs;
  zikrRows.forEach(({ index, row, select, repeats, star, moves, up, down }) => {
    const item = favorites.items[index];
    row.hidden = favorites.enabled && !browseAllZikrs && !item;
    row.classList.toggle("selected", current?.index === index);
    select.disabled = favorites.enabled && !item;
    select.setAttribute("aria-pressed", String(current?.index === index));
    repeats.hidden = !favorites.enabled || !item || reorderingFavorites;
    repeats.textContent = item?.limit ?? "";
    repeats.setAttribute("aria-label", text.repeatsFor(zikrList[index].text, item?.limit ?? 33));
    star.setAttribute("aria-pressed", String(Boolean(item)));
    star.setAttribute("aria-label", text.favoriteAction(zikrList[index].text, Boolean(item)));
    star.hidden = reorderingFavorites;
    moves.hidden = !reorderingFavorites || !item;
    const position = order.indexOf(index);
    up.setAttribute("aria-disabled", String(position <= 0));
    down.setAttribute("aria-disabled", String(position === order.length - 1));
    up.setAttribute("aria-label", `${text.moveUp} — ${zikrList[index].text}`);
    down.setAttribute("aria-label", `${text.moveDown} — ${zikrList[index].text}`);
  });
  const displayOrder = favorites.enabled && !browseAllZikrs
    ? [...order, ...freestyleOrder.filter(index => !Object.hasOwn(favorites.items, index))]
    : freestyleOrder;
  const rowsByIndex = new Map(zikrRows.map(entry => [entry.index, entry.row]));
  let nextRow = zikrChoices.firstElementChild;
  for (const index of displayOrder) {
    const row = rowsByIndex.get(index);
    if (row === nextRow) nextRow = nextRow.nextElementSibling;
    else if (zikrChoices.moveBefore) zikrChoices.moveBefore(row, nextRow);
    else zikrChoices.insertBefore(row, nextRow);
  }
}

function positionZikrMenu() {
  const rect = openZikrMenu.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, 360), window.innerWidth - 24);
  const below = window.innerHeight - rect.bottom - 18;
  const above = rect.top - 18;
  const upwards = below < 200 && above > below;
  const height = Math.min(480, Math.max(120, upwards ? above : below));
  zikrMenu.style.width = `${width}px`;
  zikrMenu.style.maxHeight = `${height}px`;
  zikrMenu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`;
  zikrMenu.style.top = upwards ? "auto" : `${rect.bottom + 6}px`;
  zikrMenu.style.bottom = upwards ? `${window.innerHeight - rect.top + 6}px` : "auto";
}

function zikrMenuOpen() {
  return nativePopover ? zikrMenu.matches(":popover-open") : zikrMenu.hasAttribute("data-fallback-open");
}

function showZikrMenu() {
  if (mode !== "freestyle") return;
  renderZikrMenu();
  positionZikrMenu();
  if (nativePopover) zikrMenu.showPopover();
  else zikrMenu.setAttribute("data-fallback-open", "");
  openZikrMenu.setAttribute("aria-expanded", "true");
}

function closeZikrMenu() {
  if (nativePopover && zikrMenuOpen()) zikrMenu.hidePopover();
  zikrMenu.removeAttribute("data-fallback-open");
  openZikrMenu.setAttribute("aria-expanded", "false");
}

function showRepeatMenu(index, returnToList = false) {
  const item = freestyle.favorites.items[index];
  if (!item) return;
  editingFavorite = index;
  returnToZikrMenu = returnToList;
  closeZikrMenu();
  document.getElementById("repeatZikr").textContent = zikrList[index].text;
  repeatInput.value = item.limit;
  repeatInput.setCustomValidity("");
  repeatInput.setAttribute("aria-invalid", "false");
  repeatInput.setAttribute("aria-describedby", "repeatHint");
  repeatError.hidden = true;
  repeatMenu.removeAttribute("data-closing");
  repeatMenu.showModal();
}

function repeatValidation() {
  const valid = repeatInput.validity.valid && validRepeatLimit(repeatInput.valueAsNumber);
  repeatInput.setAttribute("aria-invalid", String(!valid));
  repeatInput.setAttribute("aria-describedby", valid ? "repeatHint" : "repeatHint repeatError");
  repeatError.textContent = messages().invalidRepeats;
  repeatError.hidden = valid;
  return valid;
}

function loadDaily() {
  const saved = readSaved(dailyKey);
  const mode = saved?.mode === "daily" ? "daily" : "freestyle";
  const draws = Array.isArray(saved?.draws) ? saved.draws : [];
  const session = saved?.daily;
  const valid = typeof session?.date === "string"
    && nonnegativeInteger(session.previousTotal)
    && Array.isArray(session.items)
    && session.items.length === dailySize
    && session.items.every(item => item && nonnegativeInteger(item.index)
      && item.index < zikrList.length && Number.isSafeInteger(item.limit)
      && item.limit > 0 && nonnegativeInteger(item.count) && item.count <= item.limit);
  if (!valid) return { mode, daily: null, draws };

  // Update today's limits while preserving partial counts and completed items.
  if (session.date === localDate()) {
    let changed = false;
    for (const item of session.items) {
      const limit = dailyLimit(item.index);
      if (item.limit === limit) continue;
      item.count = item.count === item.limit ? limit : Math.min(item.count, limit);
      item.limit = limit;
      changed = true;
    }
    if (changed) save(dailyKey, { mode, daily: session, draws });
  }
  return { mode, daily: session, draws };
}

function saveDaily() {
  save(dailyKey, { mode, daily, draws });
}

function loadPreferences() {
  const saved = readSaved(preferencesKey);
  return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
}

function currentLanguage() {
  return languages.includes(preferences.language) ? preferences.language : "en";
}

function messages() {
  return translations[currentLanguage()];
}

function applyLanguage() {
  const language = currentLanguage();
  const text = messages();
  document.documentElement.lang = language;
  document.querySelectorAll("[data-i18n]").forEach(element => {
    const value = text[element.dataset.i18n];
    if (element.hasAttribute("data-menu-example")) {
      const [before, after] = value.split("⋯");
      const icon = document.createElement("span");
      icon.className = "menu-example";
      icon.setAttribute("aria-hidden", "true");
      element.replaceChildren(before, icon, after);
    } else {
      element.textContent = value;
    }
  });
  document.querySelectorAll("[data-i18n-label]").forEach(element => {
    const label = text[element.dataset.i18nLabel];
    element.setAttribute("aria-label", label);
    if (element.hasAttribute("title")) element.title = label;
  });
  languageSwitch.style.setProperty("--language-index", languages.indexOf(language));
  languageButtons.forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  });
  if (demoTaps === 5) guideDemoHint.textContent = text.demoComplete;
  if (!greeting.hidden) renderGreeting();
}

function applyTheme() {
  const dark = preferences.theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeColor.content = dark ? "#15231a" : "#4CAF50";
  const text = messages();
  const action = dark ? text.switchLight : text.switchDark;
  themeToggle.setAttribute("aria-label", action);
  themeToggle.title = action;
}

function localDate() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
}

function completedItems(session) {
  return session.items.filter(item => item.count === item.limit).length;
}

function dailyLimit(index) {
  const zikr = zikrList[index];
  return Array.from(zikr.full || zikr.text).length <= 50 ? 100 : 33;
}

function maskFor(pool, values) {
  let used = 0n;
  pool.forEach((value, index) => {
    if (values.includes(value)) used |= 1n << BigInt(index);
  });
  return used.toString(16);
}

// One bit per pool entry is enough to remember the current cycle.
function drawFromCycle(pool, mask, excluded = []) {
  const full = (1n << BigInt(pool.length)) - 1n;
  let used = typeof mask === "string" && mask.length <= Math.ceil(pool.length / 4) && /^[0-9a-f]+$/i.test(mask)
    ? BigInt(`0x${mask}`) & full : 0n;
  if (used === full) used = 0n;

  const available = [];
  const preferred = [];
  pool.forEach((value, index) => {
    if (used & (1n << BigInt(index))) return;
    available.push(index);
    if (!excluded.includes(value)) preferred.push(index);
  });
  const candidates = preferred.length ? preferred : available;
  const index = candidates[Math.floor(Math.random() * candidates.length)];
  return { value: pool[index], mask: (used | (1n << BigInt(index))).toString(16) };
}

function ensureDaily() {
  const date = localDate();
  if (daily?.date === date) return false;

  const previousTotal = daily ? daily.previousTotal + completedItems(daily) : 0;
  const previous = daily?.items.map(item => item.index) ?? [];
  const name = drawFromCycle(nameIndices, draws[0] ?? maskFor(nameIndices, previous), previous.slice(0, 1));
  const indices = [name.value];
  let phraseMask = draws[1] ?? maskFor(phraseIndices, previous);
  while (indices.length < dailySize) {
    const phrase = drawFromCycle(phraseIndices, phraseMask, indices);
    indices.push(phrase.value);
    phraseMask = phrase.mask;
  }
  draws = [name.mask, phraseMask];

  daily = {
    date,
    previousTotal,
    active: 0,
    items: indices.map(index => ({ index, limit: dailyLimit(index), count: 0 })),
  };
  return true;
}

function showGreeting() {
  if (document.hidden) return;
  const date = localDate();
  preferences = { ...preferences, ...loadPreferences() };
  if (preferences.welcomeDate === date) return;

  const wish = drawFromCycle(wishes, preferences.welcomeMask, [wishes[preferences.welcomeLast]]);
  preferences.welcomeDate = date;
  preferences.welcomeMask = wish.mask;
  preferences.welcomeLast = wishes.indexOf(wish.value);
  visibleWish = preferences.welcomeLast;
  save(preferencesKey, preferences);

  renderGreeting();
  greeting.hidden = false;
  window.clearTimeout(greetingTimer);
  greetingTimer = window.setTimeout(() => { greeting.hidden = true; }, 4200);
}

function showWelcome() {
  if (document.hidden || !sessionWelcome.hidden || document.documentElement.classList.contains("app-loading")) return;
  if (!sessionWelcomeHandled) {
    sessionWelcomeHandled = true;
    let alreadyShown = false;
    try {
      alreadyShown = sessionStorage.getItem(sessionWelcomeKey) === "1";
      if (!alreadyShown) sessionStorage.setItem(sessionWelcomeKey, "1");
    } catch {
      // In this tab, the in-memory flag still covers background and foreground changes.
    }
    if (!alreadyShown) {
      sessionWelcome.hidden = false;
      window.setTimeout(() => {
        sessionWelcome.hidden = true;
        showGreeting();
      }, 2600);
      return;
    }
  }
  showGreeting();
}

function renderGreeting() {
  const text = messages();
  greeting.replaceChildren(text.hello, document.createElement("br"), text.wishes[visibleWish]);
}

function activeDailyIndex() {
  const active = daily.items[daily.active];
  if (active && active.count < active.limit) return daily.active;
  return daily.items.findIndex(item => item.count < item.limit);
}

function setZikrText(text) {
  if (zikrText.textContent === text) return;

  const previousText = zikrText.textContent;
  zikrText.textContent = text;
  zikrText.scrollTop = 0;
  textAnimation?.cancel();
  if (previousText && !reduceMotion.matches) {
    textAnimation = zikrText.animate([
      { opacity: 0, transform: "translateY(18px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 400, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }
}

function setStatistic(element, value, animate = true) {
  const text = String(value);
  if (element.textContent === text) return;
  const previous = element.textContent;
  element.textContent = text;
  element.getAnimations().forEach(animation => animation.cancel());
  if (!previous || !animate || reduceMotion.matches) return;
  element.animate([
    { opacity: .5, transform: "translateY(4px)" },
    { opacity: 1, transform: "translateY(0)" },
  ], { duration: 220, easing: "cubic-bezier(.22, 1, .36, 1)" });
}

function animateNumber(element, animation) {
  animation?.cancel();
  if (reduceMotion.matches) return;
  return element.animate([
    { transform: "translateY(6px) scale(.92)", opacity: .75 },
    { transform: "translateY(-4px) scale(1.07)", opacity: 1, offset: .48 },
    { transform: "translateY(0) scale(1)", opacity: 1 },
  ], { duration: 230, easing: "ease-out" });
}

function renderDailyMenu(active, completed) {
  if (renderedDaily !== daily) {
    renderedDaily = daily;
    menuRows = daily.items.map((item, position) => {
      const text = zikrList[item.index].text;
      const row = document.createElement("li");
      row.className = "daily-item";

      const select = document.createElement("button");
      select.type = "button";
      select.append(text);
      const progress = document.createElement("span");
      select.append(progress);
      select.addEventListener("click", () => {
        if (refreshDaily()) return;
        daily.active = position;
        saveDaily();
        render();
        closeAnimatedDialog(dailyMenu).then(() => counter.focus());
      });

      const label = document.createElement("label");
      label.className = "daily-check";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.addEventListener("change", () => {
        if (refreshDaily()) return;
        item.count = check.checked ? item.limit : 0;
        daily.active = check.checked ? activeDailyIndex() : position;
        saveDaily();
        render();
      });
      label.append(check);
      row.append(select, label);
      return { row, select, progress, check };
    });
    dailyList.replaceChildren(...menuRows.map(entry => entry.row));
  }

  setStatistic(dailyToday, `${completed} / ${dailySize}`, dailyMenu.open);
  setStatistic(dailyTotal, daily.previousTotal + completed, dailyMenu.open);
  const text = messages();
  daily.items.forEach((item, position) => {
    const { row, select, progress, check } = menuRows[position];
    const done = item.count === item.limit;
    const isActive = active === position;
    row.classList.toggle("active", isActive);
    if (isActive) {
      select.setAttribute("aria-current", "step");
    } else {
      select.removeAttribute("aria-current");
    }
    select.disabled = done;
    progress.textContent = `${item.count} / ${item.limit}`;
    check.checked = done;
    check.setAttribute("aria-label", text.markComplete(zikrList[item.index].text));
  });
}

function render() {
  const isDaily = mode === "daily";
  freestyleMode.setAttribute("aria-pressed", String(!isDaily));
  dailyMode.setAttribute("aria-pressed", String(isDaily));
  freestyleControls.hidden = isDaily;
  resetCycles.hidden = isDaily;
  openDaily.hidden = !isDaily;

  let current = currentFreestyle();
  let completed = freestyle.cycles;
  if (isDaily) {
    const active = activeDailyIndex();
    current = daily.items[active];
    completed = completedItems(daily);
    setStatistic(dailyPreview, `${completed} / ${dailySize}`);
    if (dailyMenu.open) renderDailyMenu(active, completed);
  } else {
    selectedZikr.textContent = current ? zikrList[current.index].text : messages().favorites;
    limitSelect.value = freestyle.limit;
    limitSelect.hidden = freestyle.favorites.enabled;
    favoriteLimit.hidden = !freestyle.favorites.enabled;
    favoriteLimit.disabled = !current;
    favoriteLimit.textContent = current?.limit ?? "—";
  }

  if (isDaily) {
    closeZikrMenu();
    if (repeatMenu.open) closeAnimatedDialog(repeatMenu);
  }
  if (zikrMenuOpen()) renderZikrMenu();

  const zikr = current && zikrList[current.index];
  const text = messages();
  zikrText.classList.toggle("long-zikr", Boolean(zikr?.full));
  const emptyText = isDaily ? text.complete : text.chooseFavorites;
  setZikrText(zikr ? (zikr.full || zikr.text) : emptyText);
  count.textContent = current ? current.count : (isDaily ? "✓" : "☆");
  setStatistic(counterLimit, current ? `/ ${current.limit}` : "/ —");
  setStatistic(cycles, `× ${completed}`);
  counter.classList.toggle("pulse", current?.count === 0);
  counter.disabled = !current;
  reset.disabled = !current;
  counter.setAttribute("aria-label", current ? text.countLabel(current.count, current.limit) : emptyText);
}

function refreshDaily() {
  if (mode !== "daily" || !ensureDaily()) return false;
  saveDaily();
  render();
  return true;
}

function playSound(audio) {
  // Called directly from the counter click so the browser can authorize playback.
  audio.currentTime = 0;
  audio.play().catch(error => console.warn("Tasbeh sound could not play", error));
}

counter.addEventListener("click", () => {
  if (refreshDaily()) return;
  let sound;
  if (mode === "daily") {
    const item = daily.items[activeDailyIndex()];
    if (!item) return;
    item.count++;
    if (item.count === item.limit) {
      daily.active = activeDailyIndex();
      sound = dailySound;
    }
    saveDaily();
  } else {
    const favorites = freestyle.favorites;
    const item = favorites.enabled ? favorites.items[favorites.index] : freestyle;
    if (!item) return;
    item.count++;
    if (item.count >= item.limit) {
      item.count = 0;
      freestyle.cycles++;
      const order = favorites.enabled ? favoriteOrder() : freestyleOrder;
      const position = order.indexOf(favorites.enabled ? favorites.index : freestyle.index);
      if (favorites.enabled) favorites.index = order[(position + 1) % order.length];
      else freestyle.index = order[(position + 1) % order.length];
      sound = freestyleSound;
    }
    save(freestyleKey, freestyle);
  }
  render();
  countAnimation = animateNumber(count, countAnimation);
  if (sound) playSound(sound);
});

document.addEventListener("keydown", event => {
  if (event.code !== "Space" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  const target = event.target;
  const otherControl = target.closest("button, input, textarea, select, summary, a[href], [role='switch']");
  if (target.isContentEditable || (otherControl && otherControl !== counter)) return;
  if (counter.disabled || optionsMenu.open || zikrMenuOpen() || document.querySelector("dialog[open]")) return;
  // Prevent native Space activation as well, so a focused counter counts once.
  event.preventDefault();
  if (event.repeat) return;
  counter.classList.add("keyboard-pressed");
  counter.click();
});

document.addEventListener("keyup", event => {
  if (event.code === "Space") counter.classList.remove("keyboard-pressed");
});
window.addEventListener("blur", () => counter.classList.remove("keyboard-pressed"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) counter.classList.remove("keyboard-pressed");
});

limitSelect.addEventListener("change", () => {
  freestyle.limit = Number(limitSelect.value);
  save(freestyleKey, freestyle);
  render();
});

openZikrMenu.addEventListener("click", () => {
  if (nativePopover) return;
  if (zikrMenuOpen()) closeZikrMenu();
  else showZikrMenu();
});

zikrMenu.addEventListener("beforetoggle", event => {
  if (event.newState !== "open") return;
  renderZikrMenu();
  positionZikrMenu();
});

zikrMenu.addEventListener("toggle", event => {
  openZikrMenu.setAttribute("aria-expanded", String(event.newState === "open"));
});

if (!nativePopover) {
  document.addEventListener("click", event => {
    if (!zikrMenu.contains(event.target) && !openZikrMenu.contains(event.target)) closeZikrMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && zikrMenuOpen()) {
      closeZikrMenu();
      openZikrMenu.focus();
    }
  });
}

window.addEventListener("resize", () => {
  if (zikrMenuOpen()) positionZikrMenu();
});
window.addEventListener("scroll", closeZikrMenu, { passive: true });

favoritesToggle.addEventListener("click", () => {
  animateZikrFilter(() => {
    freestyle.favorites.enabled = !freestyle.favorites.enabled;
    browseAllZikrs = false;
    save(freestyleKey, freestyle);
    render();
  });
});

browseZikrs.addEventListener("click", () => {
  animateZikrFilter(() => {
    browseAllZikrs = !browseAllZikrs;
    renderZikrMenu();
  });
});

reorderFavorites.addEventListener("click", () => {
  animateZikrFilter(() => {
    browseAllZikrs = false;
    reorderingFavorites = !reorderingFavorites;
    renderZikrMenu();
  });
});

favoriteLimit.addEventListener("click", () => showRepeatMenu(freestyle.favorites.index));

document.querySelectorAll("[data-repeat]").forEach(button => {
  button.addEventListener("click", () => {
    repeatInput.value = button.dataset.repeat;
    repeatInput.setCustomValidity("");
    repeatValidation();
  });
});

repeatInput.addEventListener("invalid", () => {
  repeatValidation();
  repeatInput.setCustomValidity(messages().invalidRepeats);
});
repeatInput.addEventListener("input", () => {
  repeatInput.setCustomValidity("");
  if (repeatInput.getAttribute("aria-invalid") === "true") repeatValidation();
});

repeatForm.addEventListener("submit", event => {
  event.preventDefault();
  const item = freestyle.favorites.items[editingFavorite];
  if (!item) return;
  if (!repeatValidation()) {
    repeatInput.setCustomValidity(messages().invalidRepeats);
    repeatInput.reportValidity();
    return;
  }
  item.limit = repeatInput.valueAsNumber;
  if (item.count >= item.limit) item.count = 0;
  save(freestyleKey, freestyle);
  render();
  closeAnimatedDialog(repeatMenu);
});

repeatMenu.addEventListener("close", async () => {
  await Promise.allSettled(repeatMenu.getAnimations().map(animation => animation.finished));
  if (!returnToZikrMenu || repeatMenu.open || mode !== "freestyle") return;
  showZikrMenu();
  const entry = zikrRows.find(entry => entry.index === editingFavorite);
  if (entry && !entry.repeats.hidden && !entry.row.hidden) entry.repeats.focus();
});

reset.addEventListener("click", () => {
  if (refreshDaily()) return;
  if (mode === "daily") {
    daily.items[activeDailyIndex()].count = 0;
    saveDaily();
  } else {
    if (freestyle.favorites.enabled) freestyle.favorites.items[freestyle.favorites.index].count = 0;
    else freestyle.count = 0;
    save(freestyleKey, freestyle);
  }
  render();
  resetAnimation?.cancel();
  if (!reduceMotion.matches) {
    resetAnimation = reset.querySelector("svg").animate([
      { transform: "rotate(0deg)" },
      { transform: "rotate(-180deg)" },
    ], { duration: 320, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }
});

resetCycles.addEventListener("click", () => {
  freestyle.cycles = 0;
  save(freestyleKey, freestyle);
  render();
  optionsMenu.open = false;
  optionsToggle.focus();
});

themeToggle.addEventListener("click", () => {
  if (!reduceMotion.matches) {
    const root = document.documentElement;
    root.classList.add("theme-transition");
    window.clearTimeout(themeTransitionTimer);
    themeTransitionTimer = window.setTimeout(() => root.classList.remove("theme-transition"), 380);
  }
  preferences.theme = preferences.theme === "dark" ? "light" : "dark";
  save(preferencesKey, preferences);
  applyTheme();
});

languageButtons.forEach(button => {
  button.addEventListener("click", () => {
    preferences.language = button.dataset.language;
    save(preferencesKey, preferences);
    applyLanguage();
    applyTheme();
    render();
  });
});

document.querySelectorAll("[data-open-page]").forEach(button => {
  button.addEventListener("click", () => {
    optionsMenu.open = false;
    optionsToggle.focus();
    document.getElementById(button.dataset.openPage).showModal();
  });
});

guideDemo.addEventListener("click", () => {
  demoTaps = (demoTaps + 1) % 6;
  guideDemoCount.textContent = demoTaps;
  guideDemoHint.textContent = demoTaps === 5 ? messages().demoComplete : messages().tryDemo;
  demoAnimation = animateNumber(guideDemoCount, demoAnimation);
});

document.getElementById("guidePage").addEventListener("close", async event => {
  const guide = event.currentTarget;
  // Preserve the visible content while the page is sliding out.
  await Promise.allSettled(guide.getAnimations().map(animation => animation.finished));
  if (guide.open) return;
  guide.querySelectorAll(".guide-topic[open]").forEach(topic => { topic.open = false; });
  guide.scrollTop = 0;
});

optionsMenu.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !optionsMenu.open) return;
  optionsMenu.open = false;
  optionsToggle.focus();
});

document.addEventListener("click", event => {
  if (optionsMenu.open && !optionsMenu.contains(event.target)) optionsMenu.open = false;
});

function showDailyMenu() {
  dailyMenu.removeAttribute("data-closing");
  if (dailyMenu.open) return;
  renderDailyMenu(activeDailyIndex(), completedItems(daily));
  dailyMenu.showModal();
}

async function closeAnimatedDialog(dialog) {
  if (!dialog.open) return;
  // Browsers without top-layer transitions keep the modal open during the fade.
  if (!CSS.supports("overlay", "auto")) {
    dialog.setAttribute("data-closing", "");
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
    if (!dialog.hasAttribute("data-closing")) return;
  }
  dialog.close();
  dialog.removeAttribute("data-closing");
}

document.querySelectorAll("#dailyMenu, .info-page, .animated-dialog").forEach(dialog => {
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeAnimatedDialog(dialog);
  });
  dialog.querySelector('form[method="dialog"]').addEventListener("submit", event => {
    event.preventDefault();
    closeAnimatedDialog(dialog);
  });
});

dailyMode.addEventListener("click", () => {
  mode = "daily";
  ensureDaily();
  saveDaily();
  render();
});

freestyleMode.addEventListener("click", () => {
  mode = "freestyle";
  saveDaily();
  render();
});

openDaily.addEventListener("click", () => {
  refreshDaily();
  showDailyMenu();
});

function scheduleDailyRefresh() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  window.setTimeout(() => {
    refreshDaily();
    scheduleDailyRefresh();
  }, midnight - now);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  refreshDaily();
  showWelcome();
});

window.addEventListener("storage", event => {
  if (event.key === preferencesKey || event.key === null) {
    preferences = loadPreferences();
    applyLanguage();
    applyTheme();
  }
  if (event.key === freestyleKey || event.key === null) freestyle = loadFreestyle();
  if (repeatMenu.open && !freestyle.favorites.items[editingFavorite]) closeAnimatedDialog(repeatMenu);
  if (event.key === dailyKey || event.key === null) {
    ({ mode, daily, draws } = loadDaily());
    if (mode === "freestyle" && dailyMenu.open) closeAnimatedDialog(dailyMenu);
    if (mode === "daily" && ensureDaily()) saveDaily();
  }
  render();
});

applyLanguage();
applyTheme();
if (!refreshDaily()) render();
document.addEventListener("tasbeh:ready", showWelcome, { once: true });
scheduleDailyRefresh();

async function setupAppUpdates() {
  const registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  let lastCheck = -Infinity;
  function checkForUpdate() {
    if (document.hidden || !navigator.onLine || !registration.active) return;
    const now = Date.now();
    if (now - lastCheck < 30_000) return;
    lastCheck = now;
    // The browser keeps the open pages on their current shell until they close.
    registration.update().catch(() => {});
  }

  document.addEventListener("visibilitychange", checkForUpdate);
  window.addEventListener("online", () => {
    lastCheck = -Infinity;
    checkForUpdate();
  });
  checkForUpdate();
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  setupAppUpdates().catch(error => {
    console.warn("Tasbeh service worker could not register", error);
  });
}
