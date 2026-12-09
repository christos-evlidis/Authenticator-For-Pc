import { AUTH_NUMBER_LENGTH } from "@/js/const/const.auth.js";
import { accountApiCreate } from "@/js/services/account/api/create.js";
import { accountStorageSet } from "@/js/services/account/storage/set.js";
import { cryptoDeriveAuthToken, cryptoGenerateAccountNumber } from "@/js/services/crypto/util/derive.js";
import { vaultActionPurge } from "@/js/services/vault/action/purge.js";

/** Generates a local account number, registers its derived auth token, and persists it. */
async function accountActionSignUp() {
  try {
    const authKey = cryptoGenerateAccountNumber(AUTH_NUMBER_LENGTH);
    const authToken = await cryptoDeriveAuthToken(authKey);
    const result = await accountApiCreate(authToken);
    if (result?.ok === true) {
      await vaultActionPurge();
      const persisted = await accountStorageSet(authKey) === true;
      return { ok: persisted, persisted, authKey };
    }
    return { ok: false, persisted: false, authKey: null };
  } catch {
    return { ok: false, persisted: false, authKey: null };
  }
}

export { accountActionSignUp };
