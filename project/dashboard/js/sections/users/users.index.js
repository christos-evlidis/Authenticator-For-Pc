import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_USERS, ROUTE_LOGIN } from "../../const/const.api.js";
import { ACTIVE_CLASS, HIDDEN_CLASS, USERS_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartHbarRender } from "../../services/chart/hbar.js";
import { chartLineRender } from "../../services/chart/line.js";
import { layoutGridCreate } from "../../services/layout/grid.js";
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

const USERS_WIDGETS = [
  { id: "users-total", title: "Total Users", allowedSpans: [2, 3], defaultSpan: 3, metricField: "users-total", hasLegend: true },
  { id: "users-active", title: "Active Users Over Time", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "users-country", title: "Users By Country / Region", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "users-new", title: "New Users Per Day", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "users-language", title: "Users By Language", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "users-os", title: "Users By OS", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "users-browser", title: "Users By Browser", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "users-ext-version", title: "Users By Extension Version", allowedSpans: [1, 2], defaultSpan: 1 },
];

let usersReqId = 0;
let currentPadLeft = 28;

const grid = layoutGridCreate({
  storageKey: "dash_layout_users_v1",
  rootSelector: USERS_ROOT_SELECTOR,
  widgets: USERS_WIDGETS,
  renderWidget(id, chartEl, legendEl, data) {
    if (!chartEl || !data) return;
    switch (id) {
      case "users-total":
        chartLineRender(chartEl, { labels: data.labels, values: data.sessions.values, label: "Users", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "users-active":
        chartLineRender(chartEl, { labels: data.labels, values: data.active.values, label: "Active Users", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "users-new":
        chartLineRender(chartEl, { labels: data.labels, values: data.new_users?.values || [], label: "New Users", color: "#4f8ff7", legendContainer: legendEl, padLeft: currentPadLeft });
        break;
      case "users-country":
        chartHbarRender(chartEl, { items: data.by_country || [], color: "#4f8ff7" });
        break;
      case "users-language":
        chartHbarRender(chartEl, { items: (data.by_language || []).map((it) => ({ ...it, label: formatLanguageLabel(it.label) })), color: "#4f8ff7" });
        break;
      case "users-os":
        chartHbarRender(chartEl, { items: data.by_os || [], color: "#4f8ff7" });
        break;
      case "users-browser":
        chartHbarRender(chartEl, { items: data.by_browser || [], color: "#4f8ff7" });
        break;
      case "users-ext-version":
        chartHbarRender(chartEl, { items: data.by_ext_version || [], color: "#4f8ff7" });
        break;
      default:
        break;
    }
  },
});

async function usersLoad() {
  const reqId = ++usersReqId;
  const { range } = appStateGet();

  grid.buildDom();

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

  const totalEl = document.querySelector('[data-field="users-total"]');
  if (totalEl) totalEl.textContent = data.sessions.total.toLocaleString();

  currentPadLeft = chartAxisComputeLeftPad([
    Math.max(...data.sessions.values, 0),
    Math.max(...data.active.values, 0),
    Math.max(...(data.new_users?.values || []), 0),
  ]);

  grid.renderAll(data);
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
  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  editBtn?.addEventListener("click", () => {
    grid.setEditing(editBtn.classList.contains(ACTIVE_CLASS));
  });

  usersRender();
  appStateSubscribe(usersRender);
}

export { usersInit, usersLoad, usersRender };
