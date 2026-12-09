import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { vaultActionJournalMutate } from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate, vaultOperationsApply } from "@/js/services/vault/action/operation.js";

async function applyOrQueue(operationOrFactory, authNumber) {
  const result = await vaultActionJournalMutate(operationOrFactory, authNumber, { retryable: true });
  return result.accounts;
}

/** Applies field edits; failed edits remain replayable operations, never stale snapshots. */
async function vaultActionUpdate(accountId, patch) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  return applyOrQueue(vaultOperationCreate("update", accountId, patch), authNumber);
}

/** Advances HOTP idempotently inside the serialized journal queue so rapid clicks never drop. */
async function vaultActionIncrement(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  return applyOrQueue((ready, durable) => {
    const effective = vaultOperationsApply(ready, durable);
    const target = effective.find((account) => String(account.id) === String(accountId));
    const currentCounter = Math.max(0, Number(target?.counter) || 0);
    return vaultOperationCreate("increment", accountId, { minCounter: currentCounter + 1 });
  }, authNumber);
}

export { vaultActionIncrement, vaultActionUpdate };
