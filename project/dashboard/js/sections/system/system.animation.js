import { FADE_MS, HIDDEN_CLASS, SYSTEM_ROOT_SELECTOR } from "../../const/const.sections.js";

async function systemAnimationFadeIn() {
  const root = document.querySelector(SYSTEM_ROOT_SELECTOR);
  if (!root) return;
  root.classList.remove(HIDDEN_CLASS);
  if (document.body.classList.contains("is-initial-load")) return;
  root.classList.add("is-fade-in");
  await new Promise((resolve) => setTimeout(resolve, FADE_MS));
  root.classList.remove("is-fade-in");
}

export { systemAnimationFadeIn };
