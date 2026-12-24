import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_TRAFFIC, ROUTE_LOGIN } from "../../const/const.api.js";
import { ACTIVE_CLASS, HIDDEN_CLASS, TRAFFIC_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartCalendarRender } from "../../services/chart/calendar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { layoutGridCreate } from "../../services/layout/grid.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { trafficAnimationFadeIn } from "./traffic.animation.js";

const TRAFFIC_WIDGETS = [
  { id: "traffic-requests", title: "API Requests Over Time", allowedSpans: [3], defaultSpan: 3, metricField: "traffic-total", hasLegend: true },
  { id: "traffic-actions", title: "Actions Breakdown Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "traffic-errors", title: "Error Requests Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "traffic-latency", title: "API Response Time Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
];

let trafficReqId = 0;
let currentPadLeft = 28;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

const grid = layoutGridCreate({
  storageKey: "dash_layout_traffic_v1",
  rootSelector: TRAFFIC_ROOT_SELECTOR,
  widgets: TRAFFIC_WIDGETS,
  renderWidget(id, chartEl, legendEl, data) {
    if (!chartEl || !data) return;
    switch (id) {
      case "traffic-requests":
        chartCalendarRender(chartEl, { days: data.api_requests?.calendar || [], legendContainer: legendEl });
        break;
      case "traffic-actions":
        chartBarRender(chartEl, { labels: data.labels, series: data.actions_breakdown?.series || [], legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "traffic-errors":
        chartBarRender(chartEl, { labels: data.labels, series: data.errors?.series || [], legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "traffic-latency":
        chartLineRender(chartEl, { labels: data.labels, values: data.latency?.values || [], label: "Avg ms", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      default:
        break;
    }
  },
});

async function trafficLoad() {
  const reqId = ++trafficReqId;
  const { range } = appStateGet();

  grid.buildDom();

  const [data] = await Promise.all([
    statsApiOverview(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== trafficReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  const totalEl = document.querySelector('[data-field="traffic-total"]');
  if (totalEl) totalEl.textContent = (data.api_requests?.total ?? 0).toLocaleString();

  currentPadLeft = chartAxisComputeLeftPad([
    seriesMax(data.labels, data.actions_breakdown?.series),
    seriesMax(data.labels, data.errors?.series),
    Math.max(...(data.latency?.values || []), 0),
  ]);

  grid.renderAll(data);
}

function trafficRender(state = appStateGet()) {
  const root = document.querySelector(TRAFFIC_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_TRAFFIC) {
    if (root.classList.contains(HIDDEN_CLASS)) {
      void trafficAnimationFadeIn();
    }
    void trafficLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function trafficInit() {
  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  editBtn?.addEventListener("click", () => {
    grid.setEditing(editBtn.classList.contains(ACTIVE_CLASS));
  });

  trafficRender();
  appStateSubscribe(trafficRender);
}

export { trafficInit, trafficLoad, trafficRender };
