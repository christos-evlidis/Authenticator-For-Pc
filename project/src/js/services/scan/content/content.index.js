import { MESSAGES } from "../../../const/const.scan.js";
import { contentOverlayRemove, contentOverlayStart } from "./overlay.js";

let isInitialized = false;

/** Registers content-script listeners for scan overlay messages. */
function contentScriptInit() {
  if (isInitialized) {
    return;
  }
  isInitialized = true;
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === MESSAGES.PING) {
      sendResponse({ loaded: true });
      return false;
    }

    if (message.action === MESSAGES.CANCEL_OVERLAY) {
      contentOverlayRemove();
      sendResponse({ success: true });
      return false;
    }

    if (message.action === MESSAGES.START_OVERLAY) {
      contentOverlayStart();
      sendResponse({ success: true });
      return false;
    }

    return false;
  });
}

contentScriptInit();

export { contentScriptInit };
