import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_TRAFFIC, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, TRAFFIC_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartCalendarRender } from "../../services/chart/calendar.js";
import { chartHoursRender } from "../../services/chart/hours.js";
import { chartLineRender } from "../../services/chart/line.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { trafficAnimationFadeIn } from "./traffic.animation.js";

let trafficReqId = 0;

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

async function trafficLoad() {
  const reqId = ++trafficReqId;
  const { range } = appStateGet();

  const totalEl = document.querySelector('[data-field="traffic-total"]');
  if (totalEl) totalEl.textContent = "";

  const keys = [
    "traffic-requests",
    "traffic-actions",
    "traffic-hours",
    "traffic-errors",
    "traffic-latency",
  ];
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
  if (reqId !== trafficReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  if (totalEl) totalEl.textContent = (data.api_requests?.total ?? 0).toLocaleString();

  const padLeft = chartAxisComputeLeftPad([
    seriesMax(data.labels, data.actions_breakdown?.series),
    seriesMax(data.labels, data.errors?.series),
    Math.max(...(data.latency?.values || []), 0),
  ]);

  chartCalendarRender(els["traffic-requests"], {
    days: data.api_requests?.calendar || [],
    legendContainer: document.querySelector('[data-legend="traffic-requests"]'),
  });

  chartBarRender(els["traffic-actions"], {
    labels: data.labels,
    series: data.actions_breakdown?.series || [],
    legendContainer: document.querySelector('[data-legend="traffic-actions"]'),
    padLeft,
  });

  chartHoursRender(els["traffic-hours"], {
    values: data.traffic_by_hour?.values || [],
  });

  chartBarRender(els["traffic-errors"], {
    labels: data.labels,
    series: data.errors?.series || [],
    legendContainer: document.querySelector('[data-legend="traffic-errors"]'),
    padLeft,
  });

  chartLineRender(els["traffic-latency"], {
    labels: data.labels,
    values: data.latency?.values || [],
    label: "Avg ms",
    color: "#f6c177",
    legendContainer: document.querySelector('[data-legend="traffic-latency"]'),
    padLeft,
  });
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
  trafficRender();
  appStateSubscribe(trafficRender);
}

export { trafficInit, trafficLoad, trafficRender };
