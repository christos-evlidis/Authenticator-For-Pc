import { AUTH_NUMBER_KEY } from "@/js/const/const.auth.js";
import { DATA_KEY_FINAL, DATA_KEY_PENDING } from "@/js/const/const.data.js";
import { cryptoActionDecrypt } from "@/js/services/crypto/action/decrypt.js";
import { cryptoTypeEncrypted } from "@/js/services/crypto/type/encrypted.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultRecordSanitizeSecret } from "@/js/services/vault/record/sanitize/secret.js";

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
      if (typeof source === "string" && (stored.encrypted === true || cryptoTypeEncrypted(source))) {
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
        // Keep the original ciphertext and flags so migration can be retried safely.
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

/** Removes ready accounts from local storage. */
async function vaultStorageReadyClear() {
  try {
    await chrome.storage.local.remove([DATA_KEY_FINAL]);
  } catch {
    return null;
  }
}

export { vaultStorageReadyClear, vaultStorageReadyGet, vaultStorageReadySet };
