const EXTENSION_PAGE_PATH = "html/index.html";
const EXTENSION_WINDOW_WIDTH = 350;
const EXTENSION_WINDOW_HEIGHT = 600;

export async function shellWindowOpen() {
  try {
    if (typeof chrome.action.openPopup === "function") {
      try {
        await chrome.action.openPopup();
        return null;
      } catch (error) {
        console.warn("[shell-window] chrome.action.openPopup failed", error);
      }
    }

    const pageUrl = chrome.runtime.getURL(EXTENSION_PAGE_PATH);
    const windows = await chrome.windows.getAll({
      populate: true,
      windowTypes: ["popup", "normal"],
    });
    const existing = windows.find((win) => win.tabs?.some((tab) => tab.url === pageUrl)) ?? null;

    if (existing?.id != null) {
      await chrome.windows.update(existing.id, { focused: true });
      return existing;
    }

    return await chrome.windows.create({
      url: pageUrl,
      type: "popup",
      width: EXTENSION_WINDOW_WIDTH,
      height: EXTENSION_WINDOW_HEIGHT,
      focused: true,
    });
  } catch (error) {
    console.warn("[shell-window] shellWindowOpen failed", error);
    throw error;
  }
}
