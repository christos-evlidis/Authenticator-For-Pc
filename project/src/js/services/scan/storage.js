import { PENDING_KEY } from "@/js/const/const.scan.js";
import { shellWindowOpen } from "@/js/services/shell/window.js";

/** Reads the pending QR scan payload from session storage. */
async function scanStoragePendingGet() {
  try {
    const stored = await chrome.storage.session.get([PENDING_KEY]);

    return stored[PENDING_KEY];
  } catch (error) {
    console.warn("[scan-storage] scanStoragePendingGet failed", error);
    throw error;
  }
}

/** Writes the pending QR scan payload to session storage. */
async function scanStoragePendingSet(payload) {
  try {
    await chrome.storage.session.set({ [PENDING_KEY]: payload });
  } catch (error) {
    console.warn("[scan-storage] scanStoragePendingSet failed", error);
    throw error;
  }
}

/** Removes the pending QR scan entry from session storage. */
async function scanStoragePendingClear() {
  try {
    await chrome.storage.session.remove([PENDING_KEY]);
  } catch (error) {
    console.warn("[scan-storage] scanStoragePendingClear failed", error);
    throw error;
  }
}

/** Stores a successful scan URI and opens the extension popup. */
async function scanStorageStoreSuccess(uri) {
  try {
    await scanStoragePendingSet({
      status: "ready",
      uri,
    });
    await shellWindowOpen();
  } catch (error) {
    console.warn("[scan-storage] scanStorageStoreSuccess failed", error);
    throw error;
  }
}

/** Stores a scan failure message and opens the extension popup. */
async function scanStorageStoreFailure(message) {
  try {
    await scanStoragePendingSet({
      status: "error",
      message,
    });
    await shellWindowOpen();
  } catch (error) {
    console.warn("[scan-storage] scanStorageStoreFailure failed", error);
    throw error;
  }
}

export {
  scanStoragePendingClear,
  scanStoragePendingGet,
  scanStoragePendingSet,
  scanStorageStoreFailure,
  scanStorageStoreSuccess,
};
