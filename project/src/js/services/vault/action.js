import { DATA_KEY_FINAL, DATA_KEY_LEGACY, DATA_KEY_PENDING, DATA_KEY_PENDING_OPERATIONS } from "@/js/const/const.data.js";
import { accountStorageGet } from "@/js/services/account/storage.js";
import { connectionStateReport } from "@/js/services/connection/state.js";
import { cryptoActionEncrypt } from "@/js/services/crypto/action.js";
import { remoteActionBackup, remoteActionRestore } from "@/js/services/remote/action.js";
import { vaultJournalFlush, vaultJournalMutate, vaultJournalSerialize } from "@/js/services/vault/journal.js";
import { vaultOperationCreate, vaultOperationReduce } from "@/js/services/vault/operation.js";
import { vaultParseManual, vaultParseQr, vaultParseRemote } from "@/js/services/vault/parse.js";
import { vaultRecordBuildAccount, vaultRecordSanitizeList } from "@/js/services/vault/record.js";
import {
  vaultStorageOperationsAppend,
  vaultStoragePendingClear,
  vaultStoragePendingGet,
  vaultStorageReadyGet,
  vaultStorageReadySet,
} from "@/js/services/vault/storage.js";

async function addCommit(account, authNumber) {
  const existing = vaultRecordSanitizeList(await vaultStorageReadyGet());
  const normalizedSecret = String(account?.secret ?? "").trim().toUpperCase();
  if (
    normalizedSecret &&
    existing.some((entry) => String(entry?.secret ?? "").trim().toUpperCase() === normalizedSecret)
  ) {
    return { duplicate: true };
  }
  const result = await vaultJournalMutate(
    vaultOperationCreate("add", account.id, account),
    authNumber,
  );
  return result.committed ? account : null;
}

/** Adds a manual account only after the server accepts the updated vault. */
async function vaultActionAddManual(formData) {
  try {
    const authNumber = await accountStorageGet();
    if (!authNumber) {
      return null;
    }
    const parsed = vaultParseManual(formData);
    const account = parsed && vaultRecordBuildAccount(parsed);
    return account ? await addCommit(account, authNumber) : null;
  } catch {
    return null;
  }
}

/** Adds a QR account only after the server accepts the updated vault. */
async function vaultActionAddQr(otpauthUri) {
  try {
    const authNumber = await accountStorageGet();
    if (!authNumber) {
      return null;
    }
    const parsed = vaultParseQr(otpauthUri);
    const account = parsed && vaultRecordBuildAccount(parsed);
    return account ? await addCommit(account, authNumber) : null;
  } catch {
    return null;
  }
}

/** Applies field edits; failed edits remain replayable operations, never stale snapshots. */
async function vaultActionUpdate(accountId, patch) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  const result = await vaultJournalMutate(
    vaultOperationCreate("update", accountId, patch),
    authNumber,
    { retryable: true },
  );
  return result.accounts;
}

/** Advances HOTP idempotently inside the serialized journal queue so rapid clicks never drop. */
async function vaultActionIncrement(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  const result = await vaultJournalMutate(
    (ready, durable) => {
      const effective = vaultOperationReduce(ready, durable);
      const target = effective.find((account) => String(account.id) === String(accountId));
      const currentCounter = Math.max(0, Number(target?.counter) || 0);
      return vaultOperationCreate("increment", accountId, { minCounter: currentCounter + 1 });
    },
    authNumber,
    { retryable: true },
  );
  return result.accounts;
}

/** Commit deletion only after server acknowledgement; never queue a failed deletion. */
async function vaultActionDelete(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) {
    return null;
  }
  const result = await vaultJournalMutate(
    vaultOperationCreate("delete", accountId),
    authNumber,
  );
  const remaining = result.committed ? result.accounts : null;
  if (remaining == null && result.reason === "network") {
    connectionStateReport();
  }
  return remaining;
}

/** Clears all account storage keys including legacy entries on the serialized journal queue. */
function vaultActionPurge() {
  return vaultJournalSerialize(async () => {
    try {
      await chrome.storage.local.remove([
        DATA_KEY_FINAL,
        DATA_KEY_PENDING,
        DATA_KEY_PENDING_OPERATIONS,
        "dataMerged",
        "dataRestored",
        ...DATA_KEY_LEGACY,
      ]);
      return true;
    } catch {
      return null;
    }
  });
}

/** Syncs from the authoritative server and replays only explicit pending operations. */
function vaultActionSync() {
  return vaultJournalSerialize(async () => {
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

      const flushed = await vaultJournalFlush(authNumber);
      if (!flushed.empty) return flushed.accounts;

      const remote = await remoteActionRestore(authNumber);
      if (!remote) return ready;
      const restored = await vaultParseRemote(remote, authNumber);
      if (restored == null) return null;
      if ((await accountStorageGet()) !== authNumber) return [];
      await vaultStorageReadySet(restored);

      // Silently upgrade legacy non-v2 vaults on open so users migrate automatically.
      if (typeof remote.accounts === "string" && !remote.accounts.startsWith("v2:")) {
        const upgraded = await cryptoActionEncrypt(restored, authNumber);
        if (upgraded && (await accountStorageGet()) === authNumber) {
          await remoteActionBackup(authNumber, upgraded, remote.revision, "migrate");
        }
      }

      return restored;
    } catch {
      return null;
    }
  });
}

export {
  vaultActionAddManual,
  vaultActionAddQr,
  vaultActionDelete,
  vaultActionIncrement,
  vaultActionPurge,
  vaultActionSync,
  vaultActionUpdate,
};
