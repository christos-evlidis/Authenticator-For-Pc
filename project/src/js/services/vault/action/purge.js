import { DATA_KEY_FINAL, DATA_KEY_LEGACY, DATA_KEY_PENDING, DATA_KEY_PENDING_OPERATIONS } from "@/js/const/const.data.js";
import { vaultActionJournalSerialize } from "@/js/services/vault/action/journal.js";

/** Clears all account storage keys including legacy entries on the serialized journal queue. */
function vaultActionPurge() {
  return vaultActionJournalSerialize(async () => {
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

export { vaultActionPurge };
