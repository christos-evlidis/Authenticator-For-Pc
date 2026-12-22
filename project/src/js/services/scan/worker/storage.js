import { PENDING_KEY } from "../../../const/const.scan.js";
import { shellWindowOpen } from "../../shell/window.js";

/** Reads the pending QR scan payload from session storage. */
async function workerStoragePendingGet() {
  try {
    const stored = await chrome.storage.session.get([PENDING_KEY]);

    return stored[PENDING_KEY];
  } catch (error) {
    console.warn("[scan-storage] workerStoragePendingGet failed", error);
    throw error;
  }
}

/** Writes the pending QR scan payload to session storage. */
async function workerStoragePendingSet(payload) {
  try {
    await chrome.storage.session.set({ [PENDING_KEY]: payload });
  } catch (error) {
    console.warn("[scan-storage] workerStoragePendingSet failed", error);
    throw error;
  }
}

/** Removes the pending QR scan entry from session storage. */
async function workerStoragePendingClear() {
  try {
    await chrome.storage.session.remove([PENDING_KEY]);
  } catch (error) {
    console.warn("[scan-storage] workerStoragePendingClear failed", error);
    throw error;
  }
}

/** Stores a successful scan URI and opens the extension popup. */
async function workerStorageStoreSuccess(uri) {
  try {
    await workerStoragePendingSet({
      status: "ready",
      uri,
    });
    await shellWindowOpen();
  } catch (error) {
    console.warn("[scan-storage] workerStorageStoreSuccess failed", error);
    throw error;
  }
}

/** Stores a scan failure message and opens the extension popup. */
async function workerStorageStoreFailure(message) {
  try {
    await workerStoragePendingSet({
      status: "error",
      message,
    });
    await shellWindowOpen();
  } catch (error) {
    console.warn("[scan-storage] workerStorageStoreFailure failed", error);
    throw error;
  }
}

export {
  workerStoragePendingClear,
  workerStoragePendingGet,
  workerStoragePendingSet,
  workerStorageStoreFailure,
  workerStorageStoreSuccess,
};
