import {
  FADE_MS,
  HIDDEN_CLASS,
  OVERVIEW_FADE_IN_CLASS,
  OVERVIEW_ROOT_SELECTOR,
} from "../../const/const.sections.js";

/** Fades the overview section into view. */
async function overviewAnimationFadeIn() {
  const root = document.querySelector(OVERVIEW_ROOT_SELECTOR);
  if (!root) return;
  root.classList.remove(HIDDEN_CLASS);
  if (document.body.classList.contains("is-initial-load")) return;
  root.classList.add(OVERVIEW_FADE_IN_CLASS);
  await new Promise((resolve) => setTimeout(resolve, FADE_MS));
  root.classList.remove(OVERVIEW_FADE_IN_CLASS);
}

export { overviewAnimationFadeIn };
