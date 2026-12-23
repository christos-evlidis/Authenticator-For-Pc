import { PAGE_OVERVIEW } from "../const/const.api.js";

const state = {
  authenticated: false,
  page: PAGE_OVERVIEW,
  range: "30d",
};

const listeners = new Set();

function appStateGet() {
  return { ...state };
}

function appStateSet(patch) {
  let changed = false;
  if (typeof patch.authenticated === "boolean" && state.authenticated !== patch.authenticated) {
    state.authenticated = patch.authenticated;
    changed = true;
  }
  if (typeof patch.page === "string" && state.page !== patch.page) {
    state.page = patch.page;
    changed = true;
  }
  if (typeof patch.range === "string" && state.range !== patch.range) {
    state.range = patch.range;
    changed = true;
  }
  if (changed) {
    const snapshot = appStateGet();
    listeners.forEach((listener) => listener(snapshot));
  }
}

function appStateSubscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export { appStateGet, appStateSet, appStateSubscribe };
