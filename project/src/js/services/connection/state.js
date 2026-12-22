import {
  CONNECTION_MAX_RETRY_DELAY_MS,
  CONNECTION_MIN_RETRY_DELAY_MS,
  CONNECTION_UNAVAILABLE_EVENT,
} from "@/js/const/const.connection.js";

let unavailable = false;
let retryAfterMs = 0;
let preferNetworkMessage = false;

export function connectionStateUnavailable() {
  return unavailable;
}

export function connectionStateRecovered(clearMessage = true) {
  unavailable = false;
  retryAfterMs = 0;
  if (clearMessage) {
    preferNetworkMessage = false;
  }
}

export function connectionStatePrefer() {
  return preferNetworkMessage;
}

export function connectionStateDelay() {
  return Math.min(Math.max(CONNECTION_MIN_RETRY_DELAY_MS, retryAfterMs), CONNECTION_MAX_RETRY_DELAY_MS);
}

export function connectionStateFail(response) {
  unavailable = true;
  const retryAfter = response?.headers.get("Retry-After");
  const delay = retryAfter
    ? (/^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now()))
    : 0;
  retryAfterMs = Number.isFinite(delay) ? Math.min(Math.max(0, delay), CONNECTION_MAX_RETRY_DELAY_MS) : 0;
  window.dispatchEvent(new Event(CONNECTION_UNAVAILABLE_EVENT));
}

export function connectionStateReport() {
  unavailable = true;
  preferNetworkMessage = true;
  window.dispatchEvent(new Event(CONNECTION_UNAVAILABLE_EVENT));
}
