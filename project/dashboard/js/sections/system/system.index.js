import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_SYSTEM, ROUTE_LOGIN } from "../../const/const.api.js";
import { ACTIVE_CLASS, HIDDEN_CLASS, SYSTEM_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { layoutGridCreate } from "../../services/layout/grid.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { systemAnimationFadeIn } from "./system.animation.js";

const SYSTEM_WIDGETS = [
  { id: "system-cpu", title: "CPU Usage Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "system-ram", title: "RAM Usage Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "system-disk-db", title: "Disk & Database Size Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "system-network", title: "Network Bandwidth Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
];

let systemReqId = 0;
let currentPadLeft = 28;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

const grid = layoutGridCreate({
  storageKey: "dash_layout_system_v1",
  rootSelector: SYSTEM_ROOT_SELECTOR,
  widgets: SYSTEM_WIDGETS,
  renderWidget(id, chartEl, legendEl, data) {
    if (!chartEl || !data) return;
    switch (id) {
      case "system-cpu":
        chartLineRender(chartEl, { labels: data.labels, values: data.cpu?.values || [], label: "CPU %", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "system-ram":
        chartLineRender(chartEl, { labels: data.labels, values: data.ram?.values || [], label: "RAM %", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "system-disk-db":
        chartBarRender(chartEl, { labels: data.labels, series: data.disk_db?.series || [], legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "system-network":
        chartBarRender(chartEl, { labels: data.labels, series: data.network?.series || [], legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      default:
        break;
    }
  },
});

async function systemLoad() {
  const reqId = ++systemReqId;
  const { range } = appStateGet();

  grid.buildDom();

  const [data] = await Promise.all([
    statsApiOverview(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== systemReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  currentPadLeft = chartAxisComputeLeftPad([
    Math.max(...(data.cpu?.values || []), 0),
    Math.max(...(data.ram?.values || []), 0),
    seriesMax(data.labels, data.disk_db?.series),
    seriesMax(data.labels, data.network?.series),
  ]);

  grid.renderAll(data);
}

function systemRender(state = appStateGet()) {
  const root = document.querySelector(SYSTEM_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_SYSTEM) {
    if (root.classList.contains(HIDDEN_CLASS)) {
      void systemAnimationFadeIn();
    }
    void systemLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function systemInit() {
  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  editBtn?.addEventListener("click", () => {
    grid.setEditing(editBtn.classList.contains(ACTIVE_CLASS));
  });

  systemRender();
  appStateSubscribe(systemRender);
}

export { systemInit, systemLoad, systemRender };
