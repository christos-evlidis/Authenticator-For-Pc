import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_SYSTEM, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, SYSTEM_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { systemAnimationFadeIn } from "./system.animation.js";

let systemReqId = 0;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

async function systemLoad() {
  const reqId = ++systemReqId;
  const { range } = appStateGet();

  const keys = ["system-cpu", "system-ram", "system-disk-db", "system-network"];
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
  if (reqId !== systemReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  const padLeft = chartAxisComputeLeftPad([
    Math.max(...(data.cpu?.values || []), 0),
    Math.max(...(data.ram?.values || []), 0),
    seriesMax(data.labels, data.disk_db?.series),
    seriesMax(data.labels, data.network?.series),
  ]);

  chartLineRender(els["system-cpu"], {
    labels: data.labels,
    values: data.cpu?.values || [],
    label: "CPU %",
    color: "#4f8ff7",
    legendContainer: document.querySelector('[data-legend="system-cpu"]'),
    padLeft,
  });

  chartLineRender(els["system-ram"], {
    labels: data.labels,
    values: data.ram?.values || [],
    label: "RAM %",
    color: "#c4a7e7",
    legendContainer: document.querySelector('[data-legend="system-ram"]'),
    padLeft,
  });

  chartBarRender(els["system-disk-db"], {
    labels: data.labels,
    series: data.disk_db?.series || [],
    legendContainer: document.querySelector('[data-legend="system-disk-db"]'),
    padLeft,
  });

  chartBarRender(els["system-network"], {
    labels: data.labels,
    series: data.network?.series || [],
    legendContainer: document.querySelector('[data-legend="system-network"]'),
    padLeft,
  });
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
  systemRender();
  appStateSubscribe(systemRender);
}

export { systemInit, systemLoad, systemRender };
