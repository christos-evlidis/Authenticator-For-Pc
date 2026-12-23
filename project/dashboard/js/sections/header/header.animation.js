import {
  FADE_MS,
  HEADER_FADE_IN_CLASS,
  HEADER_REFRESH_BTN_SELECTOR,
  HEADER_ROOT_SELECTOR,
  HEADER_SPIN_CLASS,
} from "../../const/const.sections.js";

/** Fades the dashboard header in. */
async function headerAnimationFadeIn() {
  if (document.body.classList.contains("is-initial-load")) return;
  const root = document.querySelector(HEADER_ROOT_SELECTOR);
  if (!root) return;
  root.classList.add(HEADER_FADE_IN_CLASS);
  await new Promise((resolve) => setTimeout(resolve, FADE_MS));
  root.classList.remove(HEADER_FADE_IN_CLASS);
}

/** Spins the refresh icon briefly when refreshing data. */
async function headerAnimationRefresh() {
  const btn = document.querySelector(HEADER_REFRESH_BTN_SELECTOR);
  if (!btn) return;
  btn.classList.remove(HEADER_SPIN_CLASS);
  void btn.offsetWidth;
  btn.classList.add(HEADER_SPIN_CLASS);
  await new Promise((resolve) => setTimeout(resolve, 550));
  btn.classList.remove(HEADER_SPIN_CLASS);
}

export { headerAnimationFadeIn, headerAnimationRefresh };
