import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import {
  PAGE_OVERVIEW,
  PAGE_SYSTEM,
  PAGE_TRAFFIC,
  PAGE_USERS,
  PAGE_VAULTS,
  ROUTE_DASHBOARD,
  ROUTE_LOGIN,
} from "../../const/const.api.js";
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
import { systemLoad } from "../system/system.index.js";
import { trafficLoad } from "../traffic/traffic.index.js";
import { usersLoad } from "../users/users.index.js";
import { vaultsLoad } from "../vaults/vaults.index.js";
import { headerAnimationFadeIn, headerAnimationRefresh } from "./header.animation.js";

const VALID_PAGES = new Set([PAGE_OVERVIEW, PAGE_USERS, PAGE_VAULTS, PAGE_TRAFFIC, PAGE_SYSTEM]);
const PAGE_TITLES = {
  [PAGE_OVERVIEW]: "Overview",
  [PAGE_USERS]: "Users",
  [PAGE_VAULTS]: "Vaults",
  [PAGE_TRAFFIC]: "Traffic",
  [PAGE_SYSTEM]: "System",
};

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

  const pageTitle = PAGE_TITLES[state.page] || "Overview";
  const topbarTitle = document.querySelector('[data-field="topbar-title"]');
  if (topbarTitle) topbarTitle.textContent = pageTitle;

  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  const addBtn = document.querySelector('[data-action="open-picker"]');
  if (editBtn) editBtn.classList.remove(HIDDEN_CLASS);
  if (addBtn) addBtn.classList.toggle(HIDDEN_CLASS, state.page !== PAGE_OVERVIEW || !editBtn?.classList.contains(ACTIVE_CLASS));

  let activeRangeBtn = null;
  document.querySelectorAll("[data-range]").forEach((btn) => {
    const isActive = btn.dataset.range === state.range;
    btn.classList.toggle(ACTIVE_CLASS, isActive);
    if (isActive) activeRangeBtn = btn;
  });

  const rangeThumb = document.querySelector(".dash-range__thumb");
  if (rangeThumb && activeRangeBtn) {
    rangeThumb.style.width = `${activeRangeBtn.offsetWidth}px`;
    rangeThumb.style.transform = `translateX(${activeRangeBtn.offsetLeft}px)`;
  }
}

function headerInit() {
  const navButtons = document.querySelectorAll(HEADER_NAV_BTN_SELECTOR);
  const refreshBtn = document.querySelector(HEADER_REFRESH_BTN_SELECTOR);
  const logoutBtn = document.querySelector(HEADER_LOGOUT_BTN_SELECTOR);

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const page = btn.dataset.page;
      if (!VALID_PAGES.has(page)) return;
      const nextUrl = `${ROUTE_DASHBOARD}/${page}`;
      window.history.replaceState(null, "", nextUrl);
      const scrollEl = document.querySelector('[data-section="scroll"]');
      if (scrollEl) scrollEl.scrollTop = 0;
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
    if (page === PAGE_USERS) await usersLoad();
    else if (page === PAGE_VAULTS) await vaultsLoad();
    else if (page === PAGE_TRAFFIC) await trafficLoad();
    else if (page === PAGE_SYSTEM) await systemLoad();
    else await overviewLoad();
  });

  logoutBtn?.addEventListener("click", async () => {
    await authActionLogout();
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false, page: PAGE_OVERVIEW });
  });

  const scrollEl = document.querySelector('[data-section="scroll"]');
  let wheelLock = false;
  scrollEl?.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) < 4) return;
      const hbar = e.target.closest(".dash-hbar");
      if (hbar && hbar.scrollHeight > hbar.clientHeight + 2) {
        const atTop = hbar.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = hbar.scrollTop + hbar.clientHeight >= hbar.scrollHeight - 2 && e.deltaY > 0;
        if (!atTop && !atBottom) return;
      }
      const firstRow = scrollEl.querySelector("section:not(.is-hidden) .dash-row");
      if (!firstRow) return;
      e.preventDefault();
      if (wheelLock) return;
      wheelLock = true;
      const gap = parseFloat(getComputedStyle(scrollEl).getPropertyValue("--row-gap")) || 18;
      const stride = firstRow.getBoundingClientRect().height + gap;
      const dir = e.deltaY > 0 ? 1 : -1;
      const currentIdx = Math.round(scrollEl.scrollTop / stride);
      const nextTop = Math.max(0, (currentIdx + dir) * stride);
      scrollEl.scrollTo({ top: nextTop, behavior: "smooth" });
      setTimeout(() => {
        wheelLock = false;
      }, 260);
    },
    { passive: false },
  );

  headerRender();
  appStateSubscribe(headerRender);
}

export { headerInit, headerRender };
