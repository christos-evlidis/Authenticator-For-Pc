import { DATA_KEY_FINAL } from "@/js/const/const.data.js";
import { cryptoActionDecrypt } from "@/js/services/crypto/action/decrypt.js";
import { cryptoActionEncrypt } from "@/js/services/crypto/action/encrypt.js";
import { cryptoTypeEncrypted } from "@/js/services/crypto/type/encrypted.js";
import { remoteActionBackup } from "@/js/services/remote/action/backup.js";
import { remoteActionRestore } from "@/js/services/remote/action/restore.js";
import { vaultOperationsApply } from "@/js/services/vault/action/operation.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";

let commitQueue = Promise.resolve();

async function decryptRemote(remote, authNumber) {
  if (remote.accounts == null) return [];
  if (typeof remote.accounts === "string" && cryptoTypeEncrypted(remote.accounts)) {
    const decrypted = cryptoActionDecrypt(remote.accounts, authNumber);
    if (decrypted == null) throw new Error("Unable to decrypt vault");
    return vaultRecordSanitizeList(decrypted);
  }
  return vaultRecordSanitizeList(remote.accounts);
}

/** Reapplies operations to the latest server revision until the CAS succeeds. */
async function commit(operations, authNumber) {
  const pending = Array.isArray(operations) ? operations : [operations];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const remote = await remoteActionRestore(authNumber);
    if (!remote) return null;
    const latest = await decryptRemote(remote, authNumber);
    const accounts = vaultRecordSanitizeList(vaultOperationsApply(latest, pending));
    const payload = cryptoActionEncrypt(accounts, authNumber);
    if (!payload) return null;
    const result = await remoteActionBackup(authNumber, payload, remote.revision);
    if (result?.conflict) continue;
    if (!result?.ok) return null;
    await chrome.storage.local.set({ [DATA_KEY_FINAL]: accounts });
    return accounts;
  }
  return null;
}

export function vaultActionCommit(operations, authNumber) {
  const result = commitQueue.then(() => commit(operations, authNumber)).catch(() => null);
  commitQueue = result.then(() => undefined, () => undefined);
  return result;
}
