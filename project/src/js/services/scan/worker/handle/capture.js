import { workerTabCapture } from "../tab/capture.js";
import { workerTabResolve } from "../tab/resolve.js";

import { START_FAILED_ERROR } from "../../../../const/const.scan.js";

/** Captures a screenshot of the sender tab (or resolved scan target tab). */
async function workerHandleCapture(senderTab = null) {
  try {
    let tab = senderTab;
    let error = null;
    if (!tab || tab.windowId == null) {
      ({ tab, error } = await workerTabResolve());
    }

    if (!tab) {
      return { success: false, error };
    }

    const imageData = await workerTabCapture(tab.windowId);

    if (!imageData) {
      return { success: false, error: START_FAILED_ERROR };
    }

    return { success: true, imageData };
  } catch (error) {
    console.warn("[scan-handle] workerHandleCapture failed", error);

    const message =
      error instanceof Error ? error.message : String(error ?? "");
    const detail = message
      ? `${START_FAILED_ERROR} (${message})`
      : START_FAILED_ERROR;

    return { success: false, error: detail };
  }
}

export { workerHandleCapture };
