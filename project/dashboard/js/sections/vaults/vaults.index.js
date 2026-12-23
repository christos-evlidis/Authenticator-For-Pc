import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_VAULTS, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, VAULTS_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { chartPieRender } from "../../services/chart/pie.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { vaultsAnimationFadeIn } from "./vaults.animation.js";

let vaultsReqId = 0;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

async function vaultsLoad() {
  const reqId = ++vaultsReqId;
  const { range } = appStateGet();

  const keys = ["vaults-encryption", "vaults-size-dist", "vaults-avg-size", "vaults-actions"];
  const els = {};
  keys.forEach((k) => {
    const el = document.querySelector(`[data-chart="${k}"]`);
    el?.replaceChildren();
    els[k] = el;
  });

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

  const padLeft = chartAxisComputeLeftPad([
    seriesMax(data.labels, data.vaults.series),
    Math.max(...(data.avg_vault_size?.values || []), 0),
    seriesMax(data.labels, data.vault_actions?.series),
  ]);

  chartBarRender(els["vaults-encryption"], {
    labels: data.labels,
    series: data.vaults.series,
    legendContainer: document.querySelector('[data-legend="vaults-encryption"]'),
    padLeft,
  });

  chartPieRender(els["vaults-size-dist"], {
    items: data.vault_size_dist || [],
    legendContainer: document.querySelector('[data-legend="vaults-size-dist"]'),
    centerLabel: "Vaults",
  });

  chartLineRender(els["vaults-avg-size"], {
    labels: data.labels,
    values: data.avg_vault_size?.values || [],
    label: "Avg KB",
    color: "#a8c7fa",
    legendContainer: document.querySelector('[data-legend="vaults-avg-size"]'),
    padLeft,
  });

  chartBarRender(els["vaults-actions"], {
    labels: data.labels,
    series: data.vault_actions?.series || [],
    legendContainer: document.querySelector('[data-legend="vaults-actions"]'),
    padLeft,
  });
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
  vaultsRender();
  appStateSubscribe(vaultsRender);
}

export { vaultsInit, vaultsLoad, vaultsRender };
