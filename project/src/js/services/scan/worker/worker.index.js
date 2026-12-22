import { MESSAGES, UNSUPPORTED_PAGE_ERROR } from "../../../const/const.scan.js";
import { shellWindowOpen } from "../../shell/window.js";
import {
  workerHandleAbort,
  workerHandleCapture,
  workerHandleSelection,
  workerHandleStart,
} from "./handle.js";
import { workerStoragePendingClear, workerStoragePendingGet } from "./storage.js";

/** Registers service-worker listeners for scan messages. */
function workerScriptInit() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const { action } = message;
    if (action === MESSAGES.CANCELLED_EVENT) {
      void workerHandleAbort({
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
      [MESSAGES.START]: () => workerHandleStart(),
      [MESSAGES.CAPTURE_TAB]: () => workerHandleCapture(sender?.tab),
      [MESSAGES.SCAN_QR_CODE]: () => workerHandleSelection(message),
      [MESSAGES.GET_PENDING]: () => workerStoragePendingGet(),
      [MESSAGES.CLEAR_PENDING]: async () => {
        await workerStoragePendingClear();
        return { success: true };
      },
      [MESSAGES.CANCEL]: () =>
        workerHandleAbort({ removeTabOverlay: true, tabId: sender?.tab?.id }),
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

workerScriptInit();
