import { accountApiVerify } from "@/js/services/account/api/verify.js";
import { accountSanitizeNumber } from "@/js/services/account/sanitize/number.js";
import { accountStorageSet } from "@/js/services/account/storage/set.js";
import { vaultActionPurge } from "@/js/services/vault/action/purge.js";

/** Verifies the account number, purges leftover local vault data, and persists it. */
async function accountActionSignIn(input) {
  try {
    const authKey = accountSanitizeNumber(input);
    const verifyResult = await accountApiVerify(authKey);

    if (verifyResult === true) {
      await vaultActionPurge();
      return await accountStorageSet(authKey) === true;
    }

    return false;
  } catch {
    return false;
  }
}

export { accountActionSignIn };
