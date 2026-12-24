import {
  PAGE_OVERVIEW,
  PAGE_SYSTEM,
  PAGE_TRAFFIC,
  PAGE_USERS,
  PAGE_VAULTS,
  ROUTE_DASHBOARD,
  ROUTE_LOGIN,
} from "../const/const.api.js";
import { sectionsInit } from "../sections/sections.index.js";
import { authActionCheck } from "../services/auth/action.js";
import { themeActionInit } from "../services/theme/action.js";
import { appStateSet } from "./app.state.js";

function resolvePage(path) {
  if (path.startsWith(`${ROUTE_DASHBOARD}/${PAGE_USERS}`)) return PAGE_USERS;
  if (path.startsWith(`${ROUTE_DASHBOARD}/${PAGE_VAULTS}`)) return PAGE_VAULTS;
  if (path.startsWith(`${ROUTE_DASHBOARD}/${PAGE_TRAFFIC}`)) return PAGE_TRAFFIC;
  if (path.startsWith(`${ROUTE_DASHBOARD}/${PAGE_SYSTEM}`)) return PAGE_SYSTEM;
  return PAGE_OVERVIEW;
}

async function appInit() {
  themeActionInit();

  const authenticated = await authActionCheck();
  const path = window.location.pathname;
  const page = resolvePage(path);

  if (authenticated && (path === ROUTE_LOGIN || path === ROUTE_DASHBOARD || path === `${ROUTE_DASHBOARD}/`)) {
    window.history.replaceState(null, "", `${ROUTE_DASHBOARD}/${PAGE_OVERVIEW}`);
  } else if (!authenticated && path !== ROUTE_LOGIN) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
  }

  appStateSet({ authenticated, page });
  sectionsInit();

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.body.classList.remove("is-initial-load");
    });
  });
}

void appInit();
