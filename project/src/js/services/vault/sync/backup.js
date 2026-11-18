import { remoteActionBackup } from "@/js/services/remote/action/backup.js";
import { cryptoActionEncrypt } from "@/js/services/crypto/action/encrypt.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";
import { vaultStorageMergedGet } from "@/js/services/vault/storage/merged.js";
import { vaultStorageReadySet } from "@/js/services/vault/storage/ready.js";

/** Encrypts merged accounts and uploads them to remote backup. */
async function vaultStorageSyncBackup(authNumber) {
  try {
    const merged = vaultRecordSanitizeList(await vaultStorageMergedGet());
    await vaultStorageReadySet(merged);
    const encryptedPayload = cryptoActionEncrypt(merged, authNumber);
    const response = await remoteActionBackup(authNumber, encryptedPayload);
    return response != null;
  } catch {
    return null;
  }
}

export { vaultStorageSyncBackup };
