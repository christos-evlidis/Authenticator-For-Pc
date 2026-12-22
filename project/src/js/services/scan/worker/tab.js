import { CONTENT_INDEX_PATH } from "../../../const/const.scan.js";

/** Resolves the best scannable tab for QR scanning. */
async function workerTabResolve() {
  try {
    let detectedUrl = "(no tab found)";

    const isScannableUrl = async (url) => {
      if (!url) return false;
      const lower = url.toLowerCase();

      if (
        lower.startsWith("chrome://") ||
        lower.startsWith("chrome-extension://") ||
        lower.startsWith("edge://") ||
        lower.startsWith("about:") ||
        lower.startsWith("devtools://") ||
        lower.startsWith("https://chrome.google.com/webstore") ||
        lower.startsWith("https://chromewebstore.google.com")
      ) {
        return false;
      }

      if (lower.startsWith("file://")) {
        return await new Promise((resolve) => {
          if (!chrome.extension?.isAllowedFileSchemeAccess) {
            resolve(false);
            return;
          }
          chrome.extension.isAllowedFileSchemeAccess(resolve);
        });
      }

      return lower.startsWith("http://") || lower.startsWith("https://");
    };

    const accept = async (candidate, source) => {
      if (!candidate || candidate.id == null || candidate.id < 0) {
        return undefined;
      }

      let tab = candidate;
      if (!tab.url) {
        try {
          const fresh = await chrome.tabs.get(tab.id);
          if (fresh) tab = fresh;
        } catch {
          // ignore error if tab disappeared
        }
      }

      const url = tab?.url || tab?.pendingUrl || "";
      if (url) {
        detectedUrl = url;
      }

      console.debug("[scan-tab] candidate evaluation", {
        source,
        id: tab?.id,
        url,
        active: tab?.active,
        windowId: tab?.windowId,
      });

      if (url) {
        return (await isScannableUrl(url)) ? tab : undefined;
      }

      return tab;
    };

    try {
      const normalWindows = await chrome.windows.getAll({
        windowTypes: ["normal"],
        populate: true,
      });

      const sortedWindows = [...normalWindows].sort((a, b) => {
        if (a.focused) return -1;
        if (b.focused) return 1;
        return (b.id || 0) - (a.id || 0);
      });

      for (const win of sortedWindows) {
        const activeTab = win.tabs?.find((t) => t.active);
        const tab = await accept(activeTab, "normalWindowActive");
        if (tab) {
          return {
            tab,
            detectedUrl: tab.url || tab.pendingUrl || detectedUrl || "",
          };
        }
      }
    } catch (error) {
      console.warn("[scan-tab] workerTabResolve normalWindows query failed", error);
    }

    try {
      const [lastFocusedTab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      const tab = await accept(lastFocusedTab, "lastFocusedWindow");
      if (tab) {
        return { tab, detectedUrl: tab.url || tab.pendingUrl || detectedUrl || "" };
      }
    } catch (error) {
      console.warn("[scan-tab] workerTabResolve lastFocusedTab query failed", error);
    }

    try {
      const activeTabs = await chrome.tabs.query({ active: true });
      for (const candidate of activeTabs) {
        const tab = await accept(candidate, "activeTabsAnyWindow");
        if (tab) {
          return { tab, detectedUrl: tab.url || tab.pendingUrl || detectedUrl || "" };
        }
      }
    } catch (error) {
      console.warn("[scan-tab] workerTabResolve activeTabs query failed", error);
    }

    console.warn("[scan-tab] no scannable tab; last detected URL:", detectedUrl);
    const display = detectedUrl?.trim() || "(unknown)";

    return {
      error: `QR scanning cannot run on this page: ${display}. Open a normal website tab and try again.`,
      detectedUrl,
    };
  } catch (error) {
    console.warn("[scan-tab] workerTabResolve failed", error);
    throw error;
  }
}

/** Injects the scan content script into a tab if not already loaded. */
async function workerTabInject(tabId) {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: async (contentIndexPath) => {
        if (window.pcAuthQrScanLoaded) {
          return true;
        }

        const { contentScriptInit } = await import(
          chrome.runtime.getURL(contentIndexPath)
        );

        contentScriptInit();
        window.pcAuthQrScanLoaded = true;

        return true;
      },
      args: [CONTENT_INDEX_PATH],
    });

    if (result?.result === true) {
      return { ok: true };
    }

    return {
      ok: false,
      error: new Error("Content script did not initialize"),
    };
  } catch (error) {
    console.warn("[scan-tab] workerTabInject failed", error);
    return { ok: false, error };
  }
}

/** Captures the visible tab in a window as a PNG data URL. */
function workerTabCapture(windowId) {
  return new Promise((resolve) => {
    chrome.tabs.captureVisibleTab(windowId ?? null, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        console.warn(
          "[scan-tab] workerTabCapture failed",
          chrome.runtime.lastError,
        );
        resolve(undefined);
        return;
      }

      resolve(dataUrl);
    });
  });
}

export { workerTabCapture, workerTabInject, workerTabResolve };
