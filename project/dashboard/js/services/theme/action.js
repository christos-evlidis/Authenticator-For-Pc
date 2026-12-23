import {
  THEME_DARK,
  THEME_DARK_CLASS,
  THEME_LIGHT,
  THEME_STORAGE_KEY,
  THEME_TOGGLE_SELECTOR,
} from "../../const/const.theme.js";

/** Returns the active theme ("dark" or "light"). */
function themeActionGet() {
  return document.body.classList.contains(THEME_DARK_CLASS) ? THEME_DARK : THEME_LIGHT;
}

/** Applies the requested theme and persists it to localStorage. */
function themeActionApply(theme) {
  const isDark = theme !== THEME_LIGHT;
  document.body.classList.toggle(THEME_DARK_CLASS, isDark);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? THEME_DARK : THEME_LIGHT);
  } catch {
    // ignore storage restrictions
  }
}

let themeSwitchTimer = null;

/** Toggles between dark and light mode with a synchronized cross-element transition. */
function themeActionToggle() {
  document.body.classList.add("is-theme-switching");
  const next = themeActionGet() === THEME_DARK ? THEME_LIGHT : THEME_DARK;
  themeActionApply(next);
  clearTimeout(themeSwitchTimer);
  themeSwitchTimer = setTimeout(() => {
    document.body.classList.remove("is-theme-switching");
  }, 320);
  return next;
}

/** Initializes saved theme preference (default dark) and binds toggle buttons. */
function themeActionInit() {
  let saved = THEME_DARK;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY) || THEME_DARK;
  } catch {
    saved = THEME_DARK;
  }
  themeActionApply(saved);

  document.querySelectorAll(THEME_TOGGLE_SELECTOR).forEach((button) => {
    button.addEventListener("click", () => {
      themeActionToggle();
    });
  });
}

export { themeActionGet, themeActionInit, themeActionToggle };
