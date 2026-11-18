import { DATA_KEY_FINAL, DATA_KEY_PENDING, DATA_MERGED, DATA_RESTORED } from "@/js/const/const.data.js";
import { cryptoActionDecrypt } from "@/js/services/crypto/action/decrypt.js";
import { cryptoActionEncrypt } from "@/js/services/crypto/action/encrypt.js";
import { cryptoTypeEncrypted } from "@/js/services/crypto/type/encrypted.js";
import { remoteActionBackup } from "@/js/services/remote/action/backup.js";
import { remoteActionRestore } from "@/js/services/remote/action/restore.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";

let addQueue = Promise.resolve();

/** Build the candidate vault in memory; failed requests never change local storage. */
async function commit(change, authNumber) {
  const remote = await remoteActionRestore(authNumber);
  if (!remote) {
    return null;
  }
  const stored = await chrome.storage.local.get([DATA_KEY_FINAL, DATA_KEY_PENDING, "accounts"]);
  const read = (value) => {
    if (typeof value === "string" && cryptoTypeEncrypted(value)) {
      const decrypted = cryptoActionDecrypt(value, authNumber);
      if (decrypted == null) {
        throw new Error("Unable to decrypt vault");
      }
      return vaultRecordSanitizeList(decrypted);
    }
    return vaultRecordSanitizeList(value);
  };
  const merged = new Map();
  for (const list of [read(remote.accounts), read(stored[DATA_KEY_FINAL] ?? stored.accounts), read(stored[DATA_KEY_PENDING])]) {
    for (const entry of list) {
      merged.set(String(entry.id), entry);
    }
  }
  const accounts = change([...merged.values()]);
  const payload = cryptoActionEncrypt(accounts, authNumber);
  if (!payload || !await remoteActionBackup(authNumber, payload)) {
    return null;
  }
  await chrome.storage.local.set({ [DATA_KEY_FINAL]: accounts });
  await chrome.storage.local.remove([DATA_KEY_PENDING, DATA_MERGED, DATA_RESTORED]);
  return accounts;
}

export function vaultActionCommit(change, authNumber) {
  const result = addQueue.then(() => commit(change, authNumber)).catch(() => null);
  addQueue = result;
  return result;
}
