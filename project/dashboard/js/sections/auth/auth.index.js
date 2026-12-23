import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { ROUTE_DASHBOARD } from "../../const/const.api.js";
import {
  AUTH_ERROR_SELECTOR,
  AUTH_FORM_SELECTOR,
  AUTH_ROOT_SELECTOR,
  AUTH_SUBMIT_SELECTOR,
  HIDDEN_CLASS,
} from "../../const/const.sections.js";
import { authActionLogin } from "../../services/auth/action.js";
import { authAnimationEnter, authAnimationError } from "./auth.animation.js";

function authRender(state = appStateGet()) {
  const root = document.querySelector(AUTH_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated) {
    root.classList.add(HIDDEN_CLASS);
  } else {
    void authAnimationEnter();
  }
}

function authInit() {
  const form = document.querySelector(AUTH_FORM_SELECTOR);
  const errorEl = document.querySelector(AUTH_ERROR_SELECTOR);
  const submitBtn = document.querySelector(AUTH_SUBMIT_SELECTOR);

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    errorEl?.classList.add(HIDDEN_CLASS);
    if (submitBtn) submitBtn.disabled = true;

    const result = await authActionLogin(email, password);
    if (submitBtn) submitBtn.disabled = false;

    if (result.ok) {
      form.reset();
      if (window.location.pathname !== ROUTE_DASHBOARD) {
        window.history.replaceState(null, "", ROUTE_DASHBOARD);
      }
      appStateSet({ authenticated: true });
    } else {
      if (errorEl) {
        errorEl.textContent = result.message;
        errorEl.classList.remove(HIDDEN_CLASS);
      }
      void authAnimationError();
    }
  });

  authRender();
  appStateSubscribe(authRender);
}

export { authInit, authRender };
