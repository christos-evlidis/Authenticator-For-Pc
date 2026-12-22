import { AUTH_NUMBER_KEY } from "@/js/const/const.auth.js";

/** Reads the stored auth number from local storage. */
async function accountStorageGet() {
  try {
    const stored = await chrome.storage.local.get([AUTH_NUMBER_KEY]);
    return stored[AUTH_NUMBER_KEY] ?? null;
  } catch {
    return null;
  }
}

/** Persists the auth number to local storage. */
async function accountStorageSet(authNumber) {
  try {
    await chrome.storage.local.set({
      [AUTH_NUMBER_KEY]: authNumber,
    });
    return true;
  } catch {
    return null;
  }
}

/** Removes the stored auth number from local storage. */
async function accountStorageClear() {
  try {
    await chrome.storage.local.remove([AUTH_NUMBER_KEY]);
    return true;
  } catch {
    return null;
  }
}

export { accountStorageClear, accountStorageGet, accountStorageSet };
