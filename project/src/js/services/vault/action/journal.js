import { vaultActionCommit } from "@/js/services/vault/action/commit.js";
import { vaultOperationsApply } from "@/js/services/vault/action/operation.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageOperationsAppend, vaultStorageOperationsGet, vaultStorageOperationsRemove } from "@/js/services/vault/storage/operations.js";
import { vaultStorageReadyGet } from "@/js/services/vault/storage/ready.js";

let journalQueue = Promise.resolve();

/** Serializes an async action on the vault journal queue. */
function vaultActionJournalSerialize(action) {
  const result = journalQueue.then(action, action);
  journalQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function optimisticAccounts(operations) {
  const ready = vaultRecordSanitizeList(await vaultStorageReadyGet());
  return vaultOperationsApply(ready, operations);
}

/** Internal flush implementation (must be called inside vaultActionJournalSerialize). */
async function vaultActionJournalFlushUnsafe(authNumber) {
  const durable = await vaultStorageOperationsGet();
  if (!durable.length) return { accounts: null, committed: true, empty: true, reason: null };
  const commitResult = await vaultActionCommit(durable, authNumber);
  if (!commitResult?.ok) {
    return {
      accounts: await optimisticAccounts(durable),
      committed: false,
      empty: false,
      reason: commitResult?.reason ?? "unknown",
    };
  }
  await vaultStorageOperationsRemove(durable.map((entry) => entry.id));
  const remaining = await vaultStorageOperationsGet();
  return {
    accounts: vaultOperationsApply(commitResult.accounts, remaining),
    committed: true,
    empty: false,
    reason: null,
  };
}

/** Commits one mutation after every older durable operation. */
function vaultActionJournalMutate(operationOrFactory, authNumber, { retryable = false } = {}) {
  return vaultActionJournalSerialize(async () => {
    const existingDurable = await vaultStorageOperationsGet();
    const operation =
      typeof operationOrFactory === "function"
        ? operationOrFactory(
            vaultRecordSanitizeList(await vaultStorageReadyGet()),
            existingDurable,
          )
        : operationOrFactory;
    if (retryable) await vaultStorageOperationsAppend(operation);
    const durable = retryable ? await vaultStorageOperationsGet() : existingDurable;
    const batch = retryable ? durable : [...durable, operation];
    const commitResult = await vaultActionCommit(batch, authNumber);
    if (!commitResult?.ok) {
      return {
        accounts: retryable ? await optimisticAccounts(durable) : null,
        committed: false,
        reason: commitResult?.reason ?? "unknown",
      };
    }
    if (durable.length) {
      await vaultStorageOperationsRemove(durable.map((entry) => entry.id));
    }
    const remaining = await vaultStorageOperationsGet();
    return {
      accounts: vaultOperationsApply(commitResult.accounts, remaining),
      committed: true,
      reason: null,
    };
  });
}

/** Flushes the current durable journal through the same mutation queue. */
function vaultActionJournalFlush(authNumber) {
  return vaultActionJournalSerialize(() => vaultActionJournalFlushUnsafe(authNumber));
}

export {
  vaultActionJournalFlush,
  vaultActionJournalFlushUnsafe,
  vaultActionJournalMutate,
  vaultActionJournalSerialize,
};
