import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_OVERVIEW, PAGE_TRAFFIC, ROUTE_DASHBOARD, ROUTE_LOGIN } from "../../const/const.api.js";
import {
  ACTIVE_CLASS,
  HEADER_LOGOUT_BTN_SELECTOR,
  HEADER_NAV_BTN_SELECTOR,
  HEADER_NAV_TRACK_SELECTOR,
  HEADER_REFRESH_BTN_SELECTOR,
  HIDDEN_CLASS,
  SHELL_SELECTOR,
} from "../../const/const.sections.js";
import { authActionLogout } from "../../services/auth/action.js";
import { overviewLoad } from "../overview/overview.index.js";
import { trafficLoad } from "../traffic/traffic.index.js";
import { headerAnimationFadeIn, headerAnimationRefresh } from "./header.animation.js";

function headerRender(state = appStateGet()) {
  const shell = document.querySelector(SHELL_SELECTOR);
  const track = document.querySelector(HEADER_NAV_TRACK_SELECTOR);
  const navButtons = document.querySelectorAll(HEADER_NAV_BTN_SELECTOR);

  if (state.authenticated) {
    const wasHidden = shell?.classList.contains(HIDDEN_CLASS);
    shell?.classList.remove(HIDDEN_CLASS);
    if (wasHidden) {
      void headerAnimationFadeIn();
    }
  } else {
    shell?.classList.add(HIDDEN_CLASS);
  }

  if (track) {
    track.dataset.activePage = state.page;
  }

  navButtons.forEach((btn) => {
    btn.classList.toggle(ACTIVE_CLASS, btn.dataset.page === state.page);
  });

  const pageTitle = state.page === PAGE_TRAFFIC ? "Traffic" : "Overview";
  const topbarTitle = document.querySelector('[data-field="topbar-title"]');
  if (topbarTitle) topbarTitle.textContent = pageTitle;

  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.classList.toggle(ACTIVE_CLASS, btn.dataset.range === state.range);
  });
}

function headerInit() {
  const navButtons = document.querySelectorAll(HEADER_NAV_BTN_SELECTOR);
  const refreshBtn = document.querySelector(HEADER_REFRESH_BTN_SELECTOR);
  const logoutBtn = document.querySelector(HEADER_LOGOUT_BTN_SELECTOR);

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const page = btn.dataset.page;
      if (page !== PAGE_OVERVIEW && page !== PAGE_TRAFFIC) return;
      const nextUrl = page === PAGE_OVERVIEW ? ROUTE_DASHBOARD : `${ROUTE_DASHBOARD}/${page}`;
      window.history.replaceState(null, "", nextUrl);
      appStateSet({ page });
    });
  });

  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const range = btn.dataset.range;
      if (!range) return;
      appStateSet({ range });
    });
  });

  refreshBtn?.addEventListener("click", async () => {
    void headerAnimationRefresh();
    const { page } = appStateGet();
    if (page === PAGE_TRAFFIC) {
      await trafficLoad();
    } else {
      await overviewLoad();
    }
  });

  logoutBtn?.addEventListener("click", async () => {
    await authActionLogout();
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false, page: PAGE_OVERVIEW });
  });

  headerRender();
  appStateSubscribe(headerRender);
}

export { headerInit, headerRender };
