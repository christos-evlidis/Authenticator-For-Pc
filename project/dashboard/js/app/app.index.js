import { PAGE_OVERVIEW, PAGE_TRAFFIC, ROUTE_DASHBOARD, ROUTE_LOGIN } from "../const/const.api.js";
import { sectionsInit } from "../sections/sections.index.js";
import { authActionCheck } from "../services/auth/action.js";
import { themeActionInit } from "../services/theme/action.js";
import { appStateSet } from "./app.state.js";

async function appInit() {
  themeActionInit();

  const authenticated = await authActionCheck();
  const path = window.location.pathname;
  const page = path.startsWith(`${ROUTE_DASHBOARD}/${PAGE_TRAFFIC}`) ? PAGE_TRAFFIC : PAGE_OVERVIEW;

  if (authenticated && path === ROUTE_LOGIN) {
    window.history.replaceState(null, "", ROUTE_DASHBOARD);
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
