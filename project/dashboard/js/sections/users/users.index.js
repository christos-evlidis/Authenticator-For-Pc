import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_USERS, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, USERS_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartHbarRender } from "../../services/chart/hbar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { usersAnimationFadeIn } from "./users.animation.js";

const langNames = new Intl.DisplayNames(["en"], { type: "language" });
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function formatLanguageLabel(tag) {
  if (!tag || tag === "Other" || tag === "Unknown") return tag;
  try {
    const parts = tag.replace("_", "-").split("-");
    const lang = langNames.of(parts[0]) || parts[0];
    if (parts.length > 1 && parts[1].length === 2) {
      const region = regionNames.of(parts[1].toUpperCase());
      if (region) return `${lang}, ${region}`;
    }
    return lang;
  } catch {
    return tag;
  }
}

let usersReqId = 0;

async function usersLoad() {
  const reqId = ++usersReqId;
  const { range } = appStateGet();

  const totalEl = document.querySelector('[data-field="users-total"]');
  if (totalEl) totalEl.textContent = "";

  const keys = [
    "users-total",
    "users-active",
    "users-new",
    "users-country",
    "users-language",
    "users-os",
    "users-browser",
    "users-ext-version",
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
  if (reqId !== usersReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  if (totalEl) totalEl.textContent = data.sessions.total.toLocaleString();

  const padLeft = chartAxisComputeLeftPad([
    Math.max(...data.sessions.values, 0),
    Math.max(...data.active.values, 0),
    Math.max(...(data.new_users?.values || []), 0),
  ]);

  chartLineRender(els["users-total"], {
    labels: data.labels,
    values: data.sessions.values,
    label: "Users",
    color: "#4f8ff7",
    legendContainer: document.querySelector('[data-legend="users-total"]'),
    padLeft,
  });

  chartLineRender(els["users-active"], {
    labels: data.labels,
    values: data.active.values,
    label: "Active Users",
    color: "#81c995",
    legendContainer: document.querySelector('[data-legend="users-active"]'),
    padLeft,
  });

  chartLineRender(els["users-new"], {
    labels: data.labels,
    values: data.new_users?.values || [],
    label: "New Users",
    color: "#4f8ff7",
    legendContainer: document.querySelector('[data-legend="users-new"]'),
    padLeft,
  });

  chartHbarRender(els["users-country"], { items: data.by_country || [], color: "#4f8ff7" });
  chartHbarRender(els["users-language"], {
    items: (data.by_language || []).map((it) => ({ ...it, label: formatLanguageLabel(it.label) })),
    color: "#81c995",
  });
  chartHbarRender(els["users-os"], { items: data.by_os || [], color: "#a8c7fa" });
  chartHbarRender(els["users-browser"], { items: data.by_browser || [], color: "#f6c177" });
  chartHbarRender(els["users-ext-version"], { items: data.by_ext_version || [], color: "#c4a7e7" });
}

function usersRender(state = appStateGet()) {
  const root = document.querySelector(USERS_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_USERS) {
    if (root.classList.contains(HIDDEN_CLASS)) {
      void usersAnimationFadeIn();
    }
    void usersLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function usersInit() {
  usersRender();
  appStateSubscribe(usersRender);
}

export { usersInit, usersLoad, usersRender };
