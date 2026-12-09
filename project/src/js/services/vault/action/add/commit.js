import { vaultActionJournalMutate } from "@/js/services/vault/action/journal.js";
import { vaultOperationCreate } from "@/js/services/vault/action/operation.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageReadyGet } from "@/js/services/vault/storage/ready.js";

export async function vaultActionAddCommit(account, authNumber) {
  const existing = vaultRecordSanitizeList(await vaultStorageReadyGet());
  const normalizedSecret = String(account?.secret ?? "").trim().toUpperCase();
  if (
    normalizedSecret &&
    existing.some((entry) => String(entry?.secret ?? "").trim().toUpperCase() === normalizedSecret)
  ) {
    return { duplicate: true };
  }
  const result = await vaultActionJournalMutate(
    vaultOperationCreate("add", account.id, account),
    authNumber,
  );
  return result.committed ? account : null;
}
