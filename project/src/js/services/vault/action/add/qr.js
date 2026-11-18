import { accountStorageGet } from "@/js/services/account/storage/get.js";
import { vaultParseQr } from "@/js/services/vault/parse/qr.js";
import { vaultRecordBuildAccount } from "@/js/services/vault/record/build/account.js";
import { vaultActionAddCommit } from "@/js/services/vault/action/add/commit.js";

/** Adds an account only after the server accepts the updated vault. */
async function vaultActionAddQr(otpauthUri) {
  try {
    const authNumber = await accountStorageGet();
    if (!authNumber) {
      return null;
    }
    const parsed = vaultParseQr(otpauthUri);
    const account = parsed && vaultRecordBuildAccount(parsed);
    return account ? await vaultActionAddCommit(account, authNumber) : null;
  } catch {
    return null;
  }
}

export { vaultActionAddQr };
