import {
  AUTH_CARD_SELECTOR,
  AUTH_ENTER_CLASS,
  AUTH_ERROR_SHAKE_CLASS,
  AUTH_ROOT_SELECTOR,
  FADE_MS,
  HIDDEN_CLASS,
} from "../../const/const.sections.js";

/** Plays entrance animation for the login card. */
async function authAnimationEnter() {
  const root = document.querySelector(AUTH_ROOT_SELECTOR);
  if (!root) return;
  root.classList.remove(HIDDEN_CLASS);
  if (document.body.classList.contains("is-initial-load")) return;
  root.classList.add(AUTH_ENTER_CLASS);
  await new Promise((resolve) => setTimeout(resolve, FADE_MS));
  root.classList.remove(AUTH_ENTER_CLASS);
}

/** Shakes the login card on invalid credentials. */
async function authAnimationError() {
  const card = document.querySelector(AUTH_CARD_SELECTOR);
  if (!card) return;
  card.classList.remove(AUTH_ERROR_SHAKE_CLASS);
  void card.offsetWidth;
  card.classList.add(AUTH_ERROR_SHAKE_CLASS);
  await new Promise((resolve) => setTimeout(resolve, 260));
  card.classList.remove(AUTH_ERROR_SHAKE_CLASS);
}

export { authAnimationEnter, authAnimationError };
