import {
  FADE_MS,
  HIDDEN_CLASS,
  TRAFFIC_FADE_IN_CLASS,
  TRAFFIC_ROOT_SELECTOR,
} from "../../const/const.sections.js";

/** Fades the traffic section into view. */
async function trafficAnimationFadeIn() {
  const root = document.querySelector(TRAFFIC_ROOT_SELECTOR);
  if (!root) return;
  root.classList.remove(HIDDEN_CLASS);
  if (document.body.classList.contains("is-initial-load")) return;
  root.classList.add(TRAFFIC_FADE_IN_CLASS);
  await new Promise((resolve) => setTimeout(resolve, FADE_MS));
  root.classList.remove(TRAFFIC_FADE_IN_CLASS);
}

export { trafficAnimationFadeIn };
