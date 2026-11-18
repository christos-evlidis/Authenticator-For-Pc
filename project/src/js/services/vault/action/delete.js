import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { connectionReportNetworkIssue } from "@/js/services/connection.js";
import { vaultActionCommit } from "@/js/services/vault/action/commit.js";

/** Commit deletion only after server acknowledgement; never queue a failed deletion. */
async function vaultActionDelete(accountId) {
  const authNumber = await accountStorageGet();
  if (!authNumber) {
    return null;
  }
  const remaining = await vaultActionCommit(
    (accounts) => accounts.filter((account) => String(account.id) !== String(accountId)),
    authNumber,
  );
  if (remaining == null) {
    connectionReportNetworkIssue();
  }
  return remaining;
}

export { vaultActionDelete };
