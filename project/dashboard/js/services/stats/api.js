import { API_BASE_URL } from "../../const/const.api.js";

/** Fetches overview chart statistics for the given date range. */
async function statsApiOverview(range = "30d") {
  try {
    const response = await fetch(`${API_BASE_URL}/overview?range=${encodeURIComponent(range)}`, {
      credentials: "same-origin",
    });
    if (response.status === 401) {
      return { unauthorized: true };
    }
    const data = await response.json();
    if (!response.ok || data?.ok !== true) {
      return null;
    }
    return data.data;
  } catch {
    return null;
  }
}

/** Fetches traffic chart statistics for the given date range. */
async function statsApiTraffic(range = "30d") {
  try {
    const response = await fetch(`${API_BASE_URL}/traffic?range=${encodeURIComponent(range)}`, {
      credentials: "same-origin",
    });
    if (response.status === 401) {
      return { unauthorized: true };
    }
    const data = await response.json();
    if (!response.ok || data?.ok !== true) {
      return null;
    }
    return data.data;
  } catch {
    return null;
  }
}

export { statsApiOverview, statsApiTraffic };
