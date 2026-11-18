import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { vaultStorageSyncBackup } from "@/js/services/vault/sync/backup.js";
import { vaultStorageSyncMerge } from "@/js/services/vault/sync/merge.js";
import { vaultStorageSyncRestore } from "@/js/services/vault/sync/restore.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageMergedClear, vaultStorageMergedSet } from "@/js/services/vault/storage/merged.js";
import { vaultStoragePendingClear, vaultStoragePendingGet } from "@/js/services/vault/storage/pending.js";
import { vaultStorageReadyGet, vaultStorageReadySet } from "@/js/services/vault/storage/ready.js";
import { vaultStorageRestoredClear } from "@/js/services/vault/storage/restored.js";
import { vaultStorageRestoredGet } from "@/js/services/vault/storage/restored.js";

/** Runs the full vault sync pipeline: restore, merge pending, write ready storage. */
async function vaultActionSync() {
  try {
    const authNumber = await accountStorageGet();
    if (!authNumber) {
      return [];
    }

    const ready = await vaultStorageReadyGet();
    if (ready === null) {
      // A failed legacy migration must not create an empty replacement vault.
      return null;
    }
    const result = await vaultStorageSyncRestore(authNumber);
    if (!result || result.accounts == null) {
      let existing = vaultRecordSanitizeList(await vaultStorageReadyGet());
      const pending = vaultRecordSanitizeList(await vaultStoragePendingGet());
      if (pending.length) {
        existing = (await vaultStorageSyncMerge()) ?? existing;
        await vaultStorageReadySet(existing);
      }
      if (existing.length) {
        await vaultStorageMergedSet(existing);
        const backedUp = await vaultStorageSyncBackup(authNumber);
        await vaultStorageRestoredClear();
        if (backedUp) {
          await vaultStoragePendingClear();
        }
        await vaultStorageMergedClear();
        return existing;
      }
      if (!result) {
        return existing;
      }
      await vaultStorageRestoredClear();
      await vaultStoragePendingClear();
      await vaultStorageMergedClear();
      await vaultStorageReadySet([]);
      return [];
    }

    await vaultStorageReadyGet();
    const pending = vaultRecordSanitizeList(await vaultStoragePendingGet());
    if (pending.length) {
      const merged = await vaultStorageSyncMerge();
      let backedUp = false;
      if (merged) {
        backedUp = Boolean(await vaultStorageSyncBackup(authNumber));
      }
      await vaultStorageRestoredClear();
      if (backedUp) {
        await vaultStoragePendingClear();
      }
      await vaultStorageMergedClear();
      return merged;
    }

    const restored = vaultRecordSanitizeList(await vaultStorageRestoredGet());
    await vaultStorageReadySet(restored);
    await vaultStorageRestoredClear();
    await vaultStoragePendingClear();
    await vaultStorageMergedClear();
    return restored;
  } catch {
    return null;
  }
}

export { vaultActionSync };
