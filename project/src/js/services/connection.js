export const CONNECTION_UNAVAILABLE_EVENT = "authenticator-connection-unavailable";
let unavailable = false;
let retryAfterMs = 0;
let preferNetworkMessage = false;

export function connectionIsUnavailable() {
  return unavailable;
}

export function connectionRecovered(clearMessage = true) {
  unavailable = false;
  retryAfterMs = 0;
  if (clearMessage) {
    preferNetworkMessage = false;
  }
}

export function connectionPrefersNetworkMessage() {
  return preferNetworkMessage;
}

export function connectionReportNetworkIssue() {
  unavailable = true;
  preferNetworkMessage = true;
  window.dispatchEvent(new Event(CONNECTION_UNAVAILABLE_EVENT));
}

const MAX_RETRY_DELAY_MS = 60_000;

export function connectionRetryDelay() {
  return Math.min(Math.max(5000, retryAfterMs), MAX_RETRY_DELAY_MS);
}

function connectionFailed(response) {
  unavailable = true;
  const retryAfter = response?.headers.get("Retry-After");
  const delay = retryAfter
    ? (/^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now()))
    : 0;
  retryAfterMs = Number.isFinite(delay) ? Math.min(Math.max(0, delay), MAX_RETRY_DELAY_MS) : 0;
  window.dispatchEvent(new Event(CONNECTION_UNAVAILABLE_EVENT));
}

/** Bound API requests so an unavailable server cannot leave the UI waiting forever. */
export async function connectionFetch(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    if (!navigator.onLine) {
      throw new Error("Browser is offline");
    }
    const response = await fetch(url, { ...options, signal: controller.signal });
    let body = null;
    try {
      body = await response.clone().json();
    } catch {
      body = null;
    }
    if (response.status >= 500 || response.status === 429 || typeof body?.ok !== "boolean") {
      connectionFailed(response);
      throw new Error("API unavailable");
    }
    return response;
  } catch (error) {
    if (!unavailable) {
      connectionFailed();
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
