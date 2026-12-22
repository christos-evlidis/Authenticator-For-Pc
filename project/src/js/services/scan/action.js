import { MESSAGES } from "@/js/const/const.scan.js";
import { scanMessageWorker } from "@/js/services/scan/message.js";

/** Starts a QR scan on the active tab via the service worker. */
async function scanActionStart() {
  try {
    return await scanMessageWorker({ action: MESSAGES.START });
  } catch (error) {
    console.warn("[scan] scanActionStart failed", error);
    throw error;
  }
}

/** Cancels an in-progress scan and clears pending state. */
async function scanActionCancel() {
  try {
    return await scanMessageWorker({ action: MESSAGES.CANCEL });
  } catch (error) {
    console.warn("[scan] scanActionCancel failed", error);
    throw error;
  }
}

/** Reads the pending QR scan result from session storage. */
async function scanActionPendingGet() {
  try {
    return await scanMessageWorker(
      { action: MESSAGES.GET_PENDING },
      { orError: false },
    );
  } catch (error) {
    console.warn("[scan] scanActionPendingGet failed", error);
    throw error;
  }
}

/** Clears the pending QR scan session entry. */
async function scanActionPendingClear() {
  try {
    return await scanMessageWorker({ action: MESSAGES.CLEAR_PENDING });
  } catch (error) {
    console.warn("[scan] scanActionPendingClear failed", error);
    throw error;
  }
}

export { scanActionCancel, scanActionPendingClear, scanActionPendingGet, scanActionStart };
