import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { vaultActionJournalMutate } from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate } from "@/js/services/vault/action/operation.js";

async function applyOrQueue(operation, authNumber) {
  const result = await vaultActionJournalMutate(operation, authNumber, { retryable: true });
  return result.accounts;
}

/** Applies field edits; failed edits remain replayable operations, never stale snapshots. */
async function vaultActionUpdate(accountId, patch) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  return applyOrQueue(vaultOperationCreate("update", accountId, patch), authNumber);
}

/** Advances HOTP semantically so concurrent clicks cannot overwrite each other. */
async function vaultActionIncrement(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) return null;
  return applyOrQueue(vaultOperationCreate("increment", accountId, 1), authNumber);
}

export { vaultActionIncrement, vaultActionUpdate };
