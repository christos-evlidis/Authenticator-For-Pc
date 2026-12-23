import { accountStorageGet } from "@/js/services/account/storage.js";
import { cryptoActionEncrypt } from "@/js/services/crypto/action.js";
import { remoteActionBackup, remoteActionRestore } from "@/js/services/remote/action.js";
import { vaultOperationReduce } from "@/js/services/vault/operation.js";
import { vaultParseRemote } from "@/js/services/vault/parse.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record.js";
import {
  vaultStorageOperationsAppend,
  vaultStorageOperationsGet,
  vaultStorageOperationsRemove,
  vaultStorageReadyGet,
  vaultStorageReadySet,
} from "@/js/services/vault/storage.js";

let journalQueue = Promise.resolve();
let commitQueue = Promise.resolve();

async function optimisticAccounts(operations) {
  const ready = vaultRecordSanitizeList(await vaultStorageReadyGet());
  return vaultOperationReduce(ready, operations);
}

/** Serializes an async action on the vault journal queue. */
function vaultJournalSerialize(action) {
  const result = journalQueue.then(action, action);
  journalQueue = result.then(() => undefined, () => undefined);
  return result;
}

/** Serializes commits and reapplies operations to the latest server revision until CAS succeeds. */
function vaultJournalCommit(operations, authNumber) {
  const result = commitQueue
    .then(async () => {
      const pending = Array.isArray(operations) ? operations : [operations];
      for (let attempt = 0; attempt < 5; attempt += 1) {
        if ((await accountStorageGet()) !== authNumber) {
          return { ok: false, reason: "signed_out" };
        }
        const remote = await remoteActionRestore(authNumber);
        if (!remote) return { ok: false, reason: "network" };
        const latest = await vaultParseRemote(remote, authNumber);
        if (latest == null) return { ok: false, reason: "decrypt" };
        const accounts = vaultRecordSanitizeList(vaultOperationReduce(latest, pending));
        const payload = await cryptoActionEncrypt(accounts, authNumber);
        if (!payload) return { ok: false, reason: "encrypt" };
        const types = [...new Set(pending.map((op) => op?.type).filter(Boolean))];
        const action = types.length === 1 ? types[0] : (types.length > 1 ? "batch" : "update");
        const backup = await remoteActionBackup(authNumber, payload, remote.revision, action);
        if (backup?.conflict) continue;
        if (!backup?.ok) return { ok: false, reason: "network" };
        if ((await accountStorageGet()) !== authNumber) {
          return { ok: false, reason: "signed_out" };
        }
        await vaultStorageReadySet(accounts);
        return { ok: true, accounts };
      }
      return { ok: false, reason: "conflict" };
    })
    .catch(() => ({ ok: false, reason: "unknown" }));
  commitQueue = result.then(() => undefined, () => undefined);
  return result;
}

/** Flushes durable operations (must be called inside vaultJournalSerialize). */
async function vaultJournalFlush(authNumber) {
  const durable = await vaultStorageOperationsGet();
  if (!durable.length) return { accounts: null, committed: true, empty: true, reason: null };
  const commitResult = await vaultJournalCommit(durable, authNumber);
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
    accounts: vaultOperationReduce(commitResult.accounts, remaining),
    committed: true,
    empty: false,
    reason: null,
  };
}

/** Commits one mutation after every older durable operation. */
function vaultJournalMutate(operationOrFactory, authNumber, { retryable = false } = {}) {
  return vaultJournalSerialize(async () => {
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
    const commitResult = await vaultJournalCommit(batch, authNumber);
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
      accounts: vaultOperationReduce(commitResult.accounts, remaining),
      committed: true,
      reason: null,
    };
  });
}

export {
  vaultJournalCommit,
  vaultJournalFlush,
  vaultJournalMutate,
  vaultJournalSerialize,
};
