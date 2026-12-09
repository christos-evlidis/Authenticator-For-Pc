import { vaultActionJournalMutate } from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate } from "@/js/services/vault/action/operation.js";

export async function vaultActionAddCommit(account, authNumber) {
  const result = await vaultActionJournalMutate(
    vaultOperationCreate("add", account.id, account),
    authNumber,
  );
  return result.committed ? account : null;
}
