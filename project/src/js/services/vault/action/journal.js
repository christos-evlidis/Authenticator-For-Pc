import { vaultActionCommit } from "@/js/services/vault/action/commit.js";
import { vaultOperationsApply } from "@/js/services/vault/action/operation.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageOperationsAppend, vaultStorageOperationsGet, vaultStorageOperationsRemove } from "@/js/services/vault/storage/operations.js";
import { vaultStorageReadyGet } from "@/js/services/vault/storage/ready.js";

let journalQueue = Promise.resolve();

function serialized(action) {
  const result = journalQueue.then(action, action);
  journalQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function optimisticAccounts(operations) {
  const ready = vaultRecordSanitizeList(await vaultStorageReadyGet());
  return vaultOperationsApply(ready, operations);
}

/** Commits one mutation after every older durable operation. */
function vaultActionJournalMutate(operation, authNumber, { retryable = false } = {}) {
  return serialized(async () => {
    if (retryable) await vaultStorageOperationsAppend(operation);
    const durable = await vaultStorageOperationsGet();
    const batch = retryable ? durable : [...durable, operation];
    const saved = await vaultActionCommit(batch, authNumber);
    if (!saved) {
      return {
        accounts: retryable ? await optimisticAccounts(durable) : null,
        committed: false,
      };
    }
    if (durable.length) {
      await vaultStorageOperationsRemove(durable.map((entry) => entry.id));
    }
    const remaining = await vaultStorageOperationsGet();
    return { accounts: vaultOperationsApply(saved, remaining), committed: true };
  });
}

/** Flushes the current durable journal through the same mutation queue. */
function vaultActionJournalFlush(authNumber) {
  return serialized(async () => {
    const durable = await vaultStorageOperationsGet();
    if (!durable.length) return { accounts: null, committed: true, empty: true };
    const saved = await vaultActionCommit(durable, authNumber);
    if (!saved) {
      return { accounts: await optimisticAccounts(durable), committed: false, empty: false };
    }
    await vaultStorageOperationsRemove(durable.map((entry) => entry.id));
    const remaining = await vaultStorageOperationsGet();
    return {
      accounts: vaultOperationsApply(saved, remaining),
      committed: true,
      empty: false,
    };
  });
}

export { vaultActionJournalFlush, vaultActionJournalMutate };
