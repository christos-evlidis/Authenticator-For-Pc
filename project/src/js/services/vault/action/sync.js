import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { cryptoActionDecrypt } from "@/js/services/crypto/action/decrypt.js";
import { cryptoTypeEncrypted } from "@/js/services/crypto/type/encrypted.js";
import { remoteActionRestore } from "@/js/services/remote/action/restore.js";
import {
  vaultActionJournalFlushUnsafe,
  vaultActionJournalSerialize,
} from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate } from "@/js/services/vault/action/operation.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageOperationsAppend } from "@/js/services/vault/storage/operations.js";
import { vaultStoragePendingClear, vaultStoragePendingGet } from "@/js/services/vault/storage/pending.js";
import { vaultStorageReadyGet, vaultStorageReadySet } from "@/js/services/vault/storage/ready.js";

async function decodeRemote(remote, authNumber) {
  if (remote.accounts == null) return [];
  if (typeof remote.accounts === "string" && cryptoTypeEncrypted(remote.accounts)) {
    const decrypted = await cryptoActionDecrypt(remote.accounts, authNumber);
    if (decrypted == null) return null;
    return vaultRecordSanitizeList(decrypted);
  }
  return vaultRecordSanitizeList(remote.accounts);
}

/** Syncs from the authoritative server and replays only explicit pending operations. */
function vaultActionSync() {
  return vaultActionJournalSerialize(async () => {
    try {
      const authNumber = await accountStorageGet();
      if (!authNumber) return [];
      const readyValue = await vaultStorageReadyGet();
      if (readyValue === null) return null;
      const ready = vaultRecordSanitizeList(readyValue);

      // Convert one-time v1.0.2 migration records into idempotent operations.
      const legacyPending = vaultRecordSanitizeList(await vaultStoragePendingGet());
      if (legacyPending.length) {
        for (const account of legacyPending) {
          await vaultStorageOperationsAppend(vaultOperationCreate("upsert", account.id, account));
        }
        await vaultStoragePendingClear();
      }

      const flushed = await vaultActionJournalFlushUnsafe(authNumber);
      if (!flushed.empty) return flushed.accounts;

      const remote = await remoteActionRestore(authNumber);
      if (!remote) return ready;
      const restored = await decodeRemote(remote, authNumber);
      if (restored == null) return null;
      if ((await accountStorageGet()) !== authNumber) return [];
      await vaultStorageReadySet(restored);
      return restored;
    } catch {
      return null;
    }
  });
}

export { vaultActionSync };
