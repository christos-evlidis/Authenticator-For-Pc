import { MESSAGES, START_FAILED_ERROR } from "../../../const/const.scan.js";
import { scanMessageContent } from "../message.js";
import { workerDecodeQr } from "./decode.js";
import {
  workerStoragePendingClear,
  workerStorageStoreFailure,
  workerStorageStoreSuccess,
} from "./storage.js";
import { workerTabCapture, workerTabInject, workerTabResolve } from "./tab.js";

function formatStartError(err) {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return message ? `${START_FAILED_ERROR} (${message})` : START_FAILED_ERROR;
}

/** Injects the content script and opens the scan overlay on the target tab. */
async function workerHandleStart() {
  try {
    const { tab, error } = await workerTabResolve();
    if (!tab) {
      return { success: false, error };
    }

    const injected = await workerTabInject(tab.id);
    if (!injected.ok) {
      return { success: false, error: formatStartError(injected.error) };
    }

    const messaged = await scanMessageContent(tab.id, MESSAGES.START_OVERLAY);
    if (!messaged.ok) {
      return { success: false, error: formatStartError(messaged.error) };
    }

    await chrome.storage?.session?.set?.({ activeScanTabId: tab.id }).catch(() => {});

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] workerHandleStart failed", error);
    throw error;
  }
}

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
    return { success: false, error: formatStartError(error) };
  }
}

/** Decodes a QR code from the selected image region and stores the result. */
async function workerHandleSelection(message) {
  try {
    if (message.error) {
      await workerStorageStoreFailure(message.error);
      return { success: true };
    }

    const result = workerDecodeQr(
      message.imageData,
      message.width,
      message.height,
    );

    if (result) {
      await workerStorageStoreSuccess(result.data);
    } else {
      await workerStorageStoreFailure("No QR code found in the selected area.");
    }

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] workerHandleSelection failed", error);
    throw error;
  }
}

/** Aborts an in-progress scan and clears pending storage. */
async function workerHandleAbort(options = {}) {
  try {
    const { removeTabOverlay = false, tabId = null } = options;

    if (removeTabOverlay) {
      let targetTabId = tabId;
      if (targetTabId == null) {
        const stored = await chrome.storage?.session?.get?.("activeScanTabId").catch(() => ({}));
        targetTabId = stored?.activeScanTabId ?? null;
      }
      if (targetTabId == null) {
        const { tab } = await workerTabResolve();
        targetTabId = tab?.id ?? null;
      }

      if (targetTabId != null) {
        await scanMessageContent(targetTabId, MESSAGES.CANCEL_OVERLAY);
      }
    }

    await chrome.storage?.session?.remove?.("activeScanTabId").catch(() => {});
    await workerStoragePendingClear();

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] workerHandleAbort failed", error);
    throw error;
  }
}

export {
  workerHandleAbort,
  workerHandleCapture,
  workerHandleSelection,
  workerHandleStart,
};
