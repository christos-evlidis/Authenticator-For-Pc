import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";
import {
  CONNECTION_FETCH_TIMEOUT_MS,
  CONNECTION_UNAVAILABLE_EVENT,
} from "@/js/const/const.connection.js";
import { ERROR_OVERLAY_OFFLINE_MESSAGE, ERROR_OVERLAY_SERVER_MESSAGE } from "@/js/const/const.overlays.js";
import { errorOverlayHide, errorOverlayShow } from "@/js/sections/overlays/overlays.index.js";
import { accountApiVerify } from "@/js/services/account/api.js";
import { accountStorageGet } from "@/js/services/account/storage.js";
import {
  connectionStateDelay,
  connectionStateFail,
  connectionStatePrefer,
  connectionStateRecovered,
  connectionStateUnavailable,
} from "@/js/services/connection/state.js";

/** Bound API requests so an unavailable server cannot leave the UI waiting forever. */
export async function connectionActionFetch(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONNECTION_FETCH_TIMEOUT_MS);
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
      connectionStateFail(response);
      throw new Error("API unavailable");
    }
    return response;
  } catch (error) {
    if (!connectionStateUnavailable()) {
      connectionStateFail();
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/** Probes API availability before a user signs in. */
export async function connectionActionProbe() {
  try {
    const response = await connectionActionFetch(`${AUTH_API_BASE_URL}/auth/sessions`);
    const body = await response.json();
    return (response.status === 401 || response.status === 400) && body?.error?.code === "AUTH_KEY_REQUIRED";
  } catch {
    return false;
  }
}

/** Retry only while blocked, with one request at a time and no background polling. */
export function connectionActionWatch(onRecover) {
  let timer = null;
  let checking = false;
  let blocked = false;

  const schedule = () => {
    if (!checking && timer == null) {
      timer = setTimeout(retry, connectionStateDelay());
    }
  };
  const unavailable = () => {
    blocked = true;
    errorOverlayShow(
      navigator.onLine && !connectionStatePrefer() ? ERROR_OVERLAY_SERVER_MESSAGE : ERROR_OVERLAY_OFFLINE_MESSAGE,
      { blocking: true },
    );
    schedule();
  };
  async function retry() {
    if (checking) {
      return;
    }
    clearTimeout(timer);
    timer = null;
    checking = true;
    try {
      if (!navigator.onLine) {
        unavailable();
        return;
      }
      const authKey = await accountStorageGet();
      const verified = authKey ? await accountApiVerify(authKey) : (await connectionActionProbe() ? true : null);
      if (verified !== null) {
        connectionStateRecovered(false);
        await onRecover(verified, authKey);
        if (!connectionStateUnavailable()) {
          connectionStateRecovered();
          blocked = false;
          errorOverlayHide();
        }
      } else {
        unavailable();
      }
    } finally {
      checking = false;
      if (blocked) {
        schedule();
      }
    }
  }

  const onOnline = () => {
    if (blocked) void retry();
  };

  window.addEventListener(CONNECTION_UNAVAILABLE_EVENT, unavailable);
  window.addEventListener("offline", unavailable);
  window.addEventListener("online", onOnline);
  if (!navigator.onLine) {
    unavailable();
  }

  return function stop() {
    clearTimeout(timer);
    timer = null;
    blocked = false;
    window.removeEventListener(CONNECTION_UNAVAILABLE_EVENT, unavailable);
    window.removeEventListener("offline", unavailable);
    window.removeEventListener("online", onOnline);
  };
}
