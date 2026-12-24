import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_VAULTS, ROUTE_LOGIN } from "../../const/const.api.js";
import { ACTIVE_CLASS, HIDDEN_CLASS, VAULTS_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { chartPieRender } from "../../services/chart/pie.js";
import { layoutGridCreate } from "../../services/layout/grid.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { vaultsAnimationFadeIn } from "./vaults.animation.js";

const VAULTS_WIDGETS = [
  { id: "vaults-encryption", title: "Vault Updated By Encryption", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "vaults-size-dist", title: "Vault Size Distribution", allowedSpans: [1], defaultSpan: 1, hasLegend: true },
  { id: "vaults-avg-size", title: "Average Vault Size Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "vaults-actions", title: "Vault Actions Over Time", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
];

let vaultsReqId = 0;
let currentPadLeft = 28;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

const grid = layoutGridCreate({
  storageKey: "dash_layout_vaults_v1",
  rootSelector: VAULTS_ROOT_SELECTOR,
  widgets: VAULTS_WIDGETS,
  renderWidget(id, chartEl, legendEl, data) {
    if (!chartEl || !data) return;
    switch (id) {
      case "vaults-encryption":
        chartBarRender(chartEl, { labels: data.labels, series: data.vaults.series, legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "vaults-size-dist":
        chartPieRender(chartEl, { items: data.vault_size_dist || [], legendContainer: legendEl, centerLabel: "Vaults" });
        break;
      case "vaults-avg-size":
        chartLineRender(chartEl, { labels: data.labels, values: data.avg_vault_size?.values || [], label: "Avg KB", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "vaults-actions":
        chartBarRender(chartEl, { labels: data.labels, series: data.vault_actions?.series || [], legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      default:
        break;
    }
  },
});

async function vaultsLoad() {
  const reqId = ++vaultsReqId;
  const { range } = appStateGet();

  grid.buildDom();

  const [data] = await Promise.all([
    statsApiOverview(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== vaultsReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  currentPadLeft = chartAxisComputeLeftPad([
    seriesMax(data.labels, data.vaults.series),
    Math.max(...(data.avg_vault_size?.values || []), 0),
    seriesMax(data.labels, data.vault_actions?.series),
  ]);

  grid.renderAll(data);
}

function vaultsRender(state = appStateGet()) {
  const root = document.querySelector(VAULTS_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_VAULTS) {
    if (root.classList.contains(HIDDEN_CLASS)) {
      void vaultsAnimationFadeIn();
    }
    void vaultsLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function vaultsInit() {
  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  editBtn?.addEventListener("click", () => {
    grid.setEditing(editBtn.classList.contains(ACTIVE_CLASS));
  });

  vaultsRender();
  appStateSubscribe(vaultsRender);
}

export { vaultsInit, vaultsLoad, vaultsRender };
