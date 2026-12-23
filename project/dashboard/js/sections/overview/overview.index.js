import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_OVERVIEW, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, OVERVIEW_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { overviewAnimationFadeIn } from "./overview.animation.js";

let overviewReqId = 0;

async function overviewLoad() {
  const reqId = ++overviewReqId;
  const { range } = appStateGet();

  const sessionsTotalEl = document.querySelector('[data-field="sessions-total"]');
  const sessionsEl = document.querySelector('[data-chart="overview-sessions"]');
  const vaultsEl = document.querySelector('[data-chart="overview-vaults"]');
  const activeEl = document.querySelector('[data-chart="overview-active"]');
  if (sessionsTotalEl) sessionsTotalEl.textContent = "";
  sessionsEl?.replaceChildren();
  vaultsEl?.replaceChildren();
  activeEl?.replaceChildren();

  const [data] = await Promise.all([
    statsApiOverview(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== overviewReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  if (sessionsTotalEl) sessionsTotalEl.textContent = data.sessions.total.toLocaleString();

  const vaultTotals = data.labels.map((_, i) =>
    data.vaults.series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0),
  );
  const padLeft = chartAxisComputeLeftPad([
    Math.max(...data.sessions.values, 0),
    Math.max(...vaultTotals, 0),
    Math.max(...data.active.values, 0),
  ]);

  chartLineRender(sessionsEl, {
    labels: data.labels,
    values: data.sessions.values,
    label: "Users",
    color: "#4f8ff7",
    legendContainer: document.querySelector('[data-legend="overview-sessions"]'),
    padLeft,
  });

  chartBarRender(vaultsEl, {
    labels: data.labels,
    series: data.vaults.series,
    legendContainer: document.querySelector('[data-legend="overview-vaults"]'),
    padLeft,
  });

  chartLineRender(activeEl, {
    labels: data.labels,
    values: data.active.values,
    label: "Active Users",
    color: "#81c995",
    legendContainer: document.querySelector('[data-legend="overview-active"]'),
    padLeft,
  });
}

function overviewRender(state = appStateGet()) {
  const root = document.querySelector(OVERVIEW_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_OVERVIEW) {
    void overviewAnimationFadeIn();
    void overviewLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function overviewInit() {
  overviewRender();
  appStateSubscribe(overviewRender);
}

export { overviewInit, overviewLoad, overviewRender };
