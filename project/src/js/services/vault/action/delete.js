import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { connectionReportNetworkIssue } from "@/js/services/connection.js";
import { vaultActionJournalMutate } from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate } from "@/js/services/vault/action/operation.js";

/** Commit deletion only after server acknowledgement; never queue a failed deletion. */
async function vaultActionDelete(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) {
    return null;
  }
  const result = await vaultActionJournalMutate(
    vaultOperationCreate("delete", accountId),
    authNumber,
  );
  const remaining = result.committed ? result.accounts : null;
  if (remaining == null && result.reason === "network") {
    connectionReportNetworkIssue();
  }
  return remaining;
}

export { vaultActionDelete };
