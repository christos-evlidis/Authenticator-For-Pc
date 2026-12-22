import { MESSAGES, UNSUPPORTED_PAGE_ERROR } from "@/js/const/const.scan.js";
import {
  scanHandleAbort,
  scanHandleCapture,
  scanHandleSelection,
  scanHandleStart,
} from "@/js/services/scan/handle.js";
import { scanStoragePendingClear, scanStoragePendingGet } from "@/js/services/scan/storage.js";
import { shellWindowOpen } from "@/js/services/shell/window.js";

/** Registers service-worker listeners for scan messages. */
function scanWorkerInit() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const { action } = message;
    if (action === MESSAGES.CANCELLED_EVENT) {
      void scanHandleAbort({
        removeTabOverlay: true,
        tabId: sender?.tab?.id,
      }).then(() => {
        if (message.reopenPopup) {
          void shellWindowOpen();
        }
      });
      return false;
    }
    const asyncAction = {
      [MESSAGES.START]: () => scanHandleStart(),
      [MESSAGES.CAPTURE_TAB]: () => scanHandleCapture(sender?.tab),
      [MESSAGES.SCAN_QR_CODE]: () => scanHandleSelection(message),
      [MESSAGES.GET_PENDING]: () => scanStoragePendingGet(),
      [MESSAGES.CLEAR_PENDING]: async () => {
        await scanStoragePendingClear();
        return { success: true };
      },
      [MESSAGES.CANCEL]: () =>
        scanHandleAbort({ removeTabOverlay: true, tabId: sender?.tab?.id }),
    };
    const run = asyncAction[action];
    if (!run) {
      return false;
    }
    run()
      .then((result) => {
        if (action === MESSAGES.GET_PENDING) {
          sendResponse(result ?? null);
          return;
        }
        sendResponse(
          result ?? { success: false, error: UNSUPPORTED_PAGE_ERROR },
        );
      })
      .catch((error) => {
        console.warn("[scan-worker] message handler failed", error);
        sendResponse({ success: false, error: UNSUPPORTED_PAGE_ERROR });
      });
    return true;
  });
}

scanWorkerInit();
