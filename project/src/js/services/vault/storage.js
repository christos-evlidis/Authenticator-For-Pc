import { AUTH_NUMBER_KEY } from "@/js/const/const.auth.js";
import { DATA_KEY_FINAL, DATA_KEY_PENDING, DATA_KEY_PENDING_OPERATIONS } from "@/js/const/const.data.js";
import { cryptoActionDecrypt, cryptoActionEncrypted } from "@/js/services/crypto/action.js";
import { vaultRecordSanitizeList, vaultRecordSanitizeSecret } from "@/js/services/vault/record.js";

/** Reads ready accounts from local storage, migrating legacy v1.0.2 storage if present. */
async function vaultStorageReadyGet() {
  try {
    const stored = await chrome.storage.local.get([
      DATA_KEY_FINAL,
      "accounts",
      "encrypted",
      AUTH_NUMBER_KEY,
    ]);
    if (stored[DATA_KEY_FINAL] !== undefined) {
      return stored[DATA_KEY_FINAL];
    }
    if (stored.accounts !== undefined) {
      let source = stored.accounts;
      if (typeof source === "string" && (stored.encrypted === true || cryptoActionEncrypted(source))) {
        const authNumber = stored[AUTH_NUMBER_KEY];
        if (!authNumber) {
          return null;
        }
        source = await cryptoActionDecrypt(source, authNumber);
      } else if (typeof source === "string") {
        source = JSON.parse(source);
      }
      const validShape = Array.isArray(source) || (source && typeof source === "object" && (
        Array.isArray(source.accounts) || Array.isArray(source.data) ||
        Array.isArray(source.data?.accounts) || source.id != null
      ));
      if (!validShape) {
        return null;
      }
      const migrated = vaultRecordSanitizeList(source);
      if (migrated.some((account) => !account || typeof account !== "object" ||
        Array.isArray(account) || !vaultRecordSanitizeSecret(account.secret))) {
        return null;
      }
      await chrome.storage.local.set({
        [DATA_KEY_FINAL]: migrated,
        ...(migrated.length ? { [DATA_KEY_PENDING]: migrated } : {}),
      });
      await chrome.storage.local.remove(["accounts", "encrypted"]);
      return migrated;
    }
    return undefined;
  } catch {
    return null;
  }
}

/** Persists ready accounts to local storage. */
async function vaultStorageReadySet(accounts) {
  try {
    await chrome.storage.local.set({ [DATA_KEY_FINAL]: accounts });
    return true;
  } catch {
    return null;
  }
}

/** Reads legacy pending accounts from local storage. */
async function vaultStoragePendingGet() {
  try {
    const stored = await chrome.storage.local.get([DATA_KEY_PENDING]);
    return stored[DATA_KEY_PENDING];
  } catch {
    return null;
  }
}

/** Removes legacy pending accounts from local storage. */
async function vaultStoragePendingClear() {
  try {
    await chrome.storage.local.remove([DATA_KEY_PENDING]);
  } catch {
    return null;
  }
}

async function vaultStorageOperationsGet() {
  const stored = await chrome.storage.local.get([DATA_KEY_PENDING_OPERATIONS]);
  return Array.isArray(stored[DATA_KEY_PENDING_OPERATIONS]) ? stored[DATA_KEY_PENDING_OPERATIONS] : [];
}

async function vaultStorageOperationsAppend(operation) {
  const operations = await vaultStorageOperationsGet();
  await chrome.storage.local.set({ [DATA_KEY_PENDING_OPERATIONS]: [...operations, operation] });
}

async function vaultStorageOperationsRemove(operationIds) {
  const ids = new Set(operationIds);
  const operations = await vaultStorageOperationsGet();
  const remaining = operations.filter((operation) => !ids.has(operation.id));
  if (remaining.length) await chrome.storage.local.set({ [DATA_KEY_PENDING_OPERATIONS]: remaining });
  else await chrome.storage.local.remove([DATA_KEY_PENDING_OPERATIONS]);
}

export {
  vaultStorageOperationsAppend,
  vaultStorageOperationsGet,
  vaultStorageOperationsRemove,
  vaultStoragePendingClear,
  vaultStoragePendingGet,
  vaultStorageReadyGet,
  vaultStorageReadySet,
};
