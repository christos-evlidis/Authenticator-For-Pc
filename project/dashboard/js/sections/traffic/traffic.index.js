import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_TRAFFIC, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, TRAFFIC_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { statsApiTraffic } from "../../services/stats/api.js";
import { trafficAnimationFadeIn } from "./traffic.animation.js";

let trafficReqId = 0;

async function trafficLoad() {
  const reqId = ++trafficReqId;
  const { range } = appStateGet();

  const totalEl = document.querySelector('[data-field="traffic-total"]');
  const requestsEl = document.querySelector('[data-chart="traffic-requests"]');
  const actionsEl = document.querySelector('[data-chart="traffic-actions"]');
  if (totalEl) totalEl.textContent = "";
  requestsEl?.replaceChildren();
  actionsEl?.replaceChildren();

  const [data] = await Promise.all([
    statsApiTraffic(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== trafficReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  if (totalEl) totalEl.textContent = data.requests.total.toLocaleString();

  const actionTotals = data.labels.map((_, i) =>
    data.actions.series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0),
  );
  const padLeft = chartAxisComputeLeftPad([
    Math.max(...data.requests.values, 0),
    Math.max(...actionTotals, 0),
  ]);

  chartLineRender(requestsEl, {
    labels: data.labels,
    values: data.requests.values,
    label: "API Requests",
    color: "#4f8ff7",
    legendContainer: document.querySelector('[data-legend="traffic-requests"]'),
    padLeft,
  });

  chartBarRender(actionsEl, {
    labels: data.labels,
    series: data.actions.series,
    legendContainer: document.querySelector('[data-legend="traffic-actions"]'),
    padLeft,
  });
}

function trafficRender(state = appStateGet()) {
  const root = document.querySelector(TRAFFIC_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_TRAFFIC) {
    void trafficAnimationFadeIn();
    void trafficLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function trafficInit() {
  trafficRender();
  appStateSubscribe(trafficRender);
}

export { trafficInit, trafficLoad, trafficRender };
