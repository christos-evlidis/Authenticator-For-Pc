import { workerStoragePendingClear } from "../storage/pending/clear.js";
import { workerTabResolve } from "../tab/resolve.js";

import { MESSAGES } from "../../../../const/const.scan.js";
import { messageContent } from "../../message/message.index.js";

/** Aborts an in-progress scan and clears pending storage. */
async function workerHandleAbort(options = {}) {
  try {
    const { removeTabOverlay = false, broadcast = false, tabId = null } = options;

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
        await messageContent(targetTabId, MESSAGES.CANCEL_OVERLAY);
      }
    }

    await chrome.storage?.session?.remove?.("activeScanTabId").catch(() => {});
    await workerStoragePendingClear();

    if (broadcast) {
      chrome.runtime.sendMessage({ action: MESSAGES.CANCELLED_EVENT }).catch(() => {});
    }

    return { success: true };
  } catch (error) {
    console.warn("[scan-handle] workerHandleAbort failed", error);
    throw error;
  }
}

export { workerHandleAbort };
