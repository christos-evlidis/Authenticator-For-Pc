import { MESSAGES, START_FAILED_ERROR } from "@/js/const/const.scan.js";
import { scanDecodeQr } from "@/js/services/scan/decode.js";
import { scanMessageContent } from "@/js/services/scan/message.js";
import {
  scanStoragePendingClear,
  scanStorageStoreFailure,
  scanStorageStoreSuccess,
} from "@/js/services/scan/storage.js";
import { scanTabCapture, scanTabInject, scanTabResolve } from "@/js/services/scan/tab.js";

function formatStartError(err) {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return message ? `${START_FAILED_ERROR} (${message})` : START_FAILED_ERROR;
}

/** Injects the content script and opens the scan overlay on the target tab. */
async function scanHandleStart() {
  try {
    const { tab, error } = await scanTabResolve();
    if (!tab) {
      return { success: false, error };
    }

    const injected = await scanTabInject(tab.id);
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
    console.warn("[scan-handle] scanHandleStart failed", error);
    throw error;
  }
}

/** Captures a screenshot of the sender tab (or resolved scan target tab). */
async function scanHandleCapture(senderTab = null) {
  try {
    let tab = senderTab;
    let error = null;
    if (!tab || tab.windowId == null) {
      ({ tab, error } = await scanTabResolve());
    }

    if (!tab) {
      return { success: false, error };
    }

    const imageData = await scanTabCapture(tab.windowId);

    if (!imageData) {
      return { success: false, error: START_FAILED_ERROR };
    }

    return { success: true, imageData };
  } catch (error) {
    console.warn("[scan-handle] scanHandleCapture failed", error);
    return { success: false, error: formatStartError(error) };
  }
}

/** Decodes a QR code from the selected image region and stores the result. */
async function scanHandleSelection(message) {
  try {
    if (message.error) {
      await scanStorageStoreFailure(message.error);
      return { success: true };
    }

    const result = scanDecodeQr(
      message.imageData,
      message.width,
      message.height,
    );

    if (result) {
      await scanStorageStoreSuccess(result.data);
    } else {
      await scanStorageStoreFailure("No QR code found in the selected area.");
    }

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] scanHandleSelection failed", error);
    throw error;
  }
}

/** Aborts an in-progress scan and clears pending storage. */
async function scanHandleAbort(options = {}) {
  try {
    const { removeTabOverlay = false, tabId = null } = options;

    if (removeTabOverlay) {
      let targetTabId = tabId;
      if (targetTabId == null) {
        const stored = await chrome.storage?.session?.get?.("activeScanTabId").catch(() => ({}));
        targetTabId = stored?.activeScanTabId ?? null;
      }
      if (targetTabId == null) {
        const { tab } = await scanTabResolve();
        targetTabId = tab?.id ?? null;
      }

      if (targetTabId != null) {
        await scanMessageContent(targetTabId, MESSAGES.CANCEL_OVERLAY);
      }
    }

    await chrome.storage?.session?.remove?.("activeScanTabId").catch(() => {});
    await scanStoragePendingClear();

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] scanHandleAbort failed", error);
    throw error;
  }
}

export {
  scanHandleAbort,
  scanHandleCapture,
  scanHandleSelection,
  scanHandleStart,
};
