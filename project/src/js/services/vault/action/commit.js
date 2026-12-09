import { DATA_KEY_FINAL } from "@/js/const/const.data.js";
import { accountStorageGet } from "@/js/services/account/storage/get.js";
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
    const decrypted = await cryptoActionDecrypt(remote.accounts, authNumber);
    if (decrypted == null) return null;
    return vaultRecordSanitizeList(decrypted);
  }
  return vaultRecordSanitizeList(remote.accounts);
}

/** Reapplies operations to the latest server revision until the CAS succeeds. */
async function commit(operations, authNumber) {
  const pending = Array.isArray(operations) ? operations : [operations];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if ((await accountStorageGet()) !== authNumber) {
      return { ok: false, reason: "signed_out" };
    }
    const remote = await remoteActionRestore(authNumber);
    if (!remote) return { ok: false, reason: "network" };
    const latest = await decryptRemote(remote, authNumber);
    if (latest == null) return { ok: false, reason: "decrypt" };
    const accounts = vaultRecordSanitizeList(vaultOperationsApply(latest, pending));
    const payload = await cryptoActionEncrypt(accounts, authNumber);
    if (!payload) return { ok: false, reason: "encrypt" };
    const result = await remoteActionBackup(authNumber, payload, remote.revision);
    if (result?.conflict) continue;
    if (!result?.ok) return { ok: false, reason: "network" };
    if ((await accountStorageGet()) !== authNumber) {
      return { ok: false, reason: "signed_out" };
    }
    await chrome.storage.local.set({ [DATA_KEY_FINAL]: accounts });
    return { ok: true, accounts };
  }
  return { ok: false, reason: "conflict" };
}

export function vaultActionCommit(operations, authNumber) {
  const result = commitQueue
    .then(() => commit(operations, authNumber))
    .catch(() => ({ ok: false, reason: "unknown" }));
  commitQueue = result.then(() => undefined, () => undefined);
  return result;
}
