import { UNSUPPORTED_PAGE_ERROR } from "@/js/const/const.scan.js";

/** Sends a scan action message to the content script in a tab. */
async function scanMessageContent(tabId, action) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { action });

    return { ok: true, response };
  } catch (error) {
    console.warn("[scan-message] scanMessageContent failed", error);

    const message =
      error instanceof Error ? error.message : String(error ?? "");

    return {
      ok: false,
      error,
      receivingEndMissing: message.includes("Receiving end does not exist"),
    };
  }
}

/** Sends a scan payload to the extension service worker. */
function scanMessageWorker(payload, { orError = true } = {}) {
  return new Promise((resolve) => {
    if (!chrome?.runtime?.sendMessage) {
      resolve(
        orError
          ? { success: false, error: UNSUPPORTED_PAGE_ERROR }
          : undefined,
      );
      return;
    }

    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        resolve(
          orError
            ? { success: false, error: UNSUPPORTED_PAGE_ERROR }
            : undefined,
        );
        return;
      }

      resolve(response);
    });
  });
}

export { scanMessageContent, scanMessageWorker };
