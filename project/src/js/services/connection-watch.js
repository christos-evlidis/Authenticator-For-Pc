import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";
import { ERROR_OVERLAY_OFFLINE_MESSAGE, ERROR_OVERLAY_SERVER_MESSAGE } from "@/js/const/const.overlays.js";
import { accountApiVerify } from "@/js/services/account/api/verify.js";
import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { CONNECTION_UNAVAILABLE_EVENT, connectionFetch, connectionIsUnavailable, connectionPrefersNetworkMessage, connectionRecovered, connectionRetryDelay } from "@/js/services/connection.js";
import { errorOverlayHide, errorOverlayShow } from "@/js/sections/overlays/overlays.index.js";

/** The existing auth endpoint also probes availability before a user signs in. */
export async function connectionProbe() {
  try {
    const response = await connectionFetch(`${AUTH_API_BASE_URL}/auth/sessions`);
    const body = await response.json();
    return (response.status === 401 || response.status === 400) && body?.error?.code === "AUTH_KEY_REQUIRED";
  } catch {
    return false;
  }
}

/** Retry only while blocked, with one request at a time and no background polling. */
export function connectionWatch(onRecover) {
  let timer = null;
  let checking = false;
  let blocked = false;

  const schedule = () => {
    if (!checking && timer == null) {
      timer = setTimeout(retry, connectionRetryDelay());
    }
  };
  const unavailable = () => {
    blocked = true;
    errorOverlayShow(navigator.onLine && !connectionPrefersNetworkMessage() ? ERROR_OVERLAY_SERVER_MESSAGE : ERROR_OVERLAY_OFFLINE_MESSAGE, { blocking: true });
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
      const verified = authKey ? await accountApiVerify(authKey) : (await connectionProbe() ? true : null);
      if (verified !== null) {
        connectionRecovered(false);
        await onRecover(verified, authKey);
        if (!connectionIsUnavailable()) {
          connectionRecovered();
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
