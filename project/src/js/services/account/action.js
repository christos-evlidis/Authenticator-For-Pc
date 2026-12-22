import { accountApiCreate, accountApiVerify } from "@/js/services/account/api.js";
import { accountNumberGenerate, accountNumberSanitize } from "@/js/services/account/number.js";
import { accountStorageClear, accountStorageSet } from "@/js/services/account/storage.js";
import { cryptoDeriveToken } from "@/js/services/crypto/derive.js";
import { vaultActionPurge } from "@/js/services/vault/action.js";

/** Verifies the account number, purges leftover local vault data, and persists it. */
async function accountActionSignIn(input) {
  try {
    const authKey = accountNumberSanitize(input);
    const verifyResult = await accountApiVerify(authKey);

    if (verifyResult === true) {
      await vaultActionPurge();
      return (await accountStorageSet(authKey)) === true;
    }

    return false;
  } catch {
    return false;
  }
}

/** Clears stored auth and vault data when sign-out succeeds. */
async function accountActionSignOut() {
  try {
    const authCleared = await accountStorageClear();
    const vaultCleared = await vaultActionPurge();
    return authCleared === true && vaultCleared === true;
  } catch {
    return false;
  }
}

/** Generates a local account number, registers its derived auth token, and persists it. */
async function accountActionSignUp() {
  try {
    const authKey = accountNumberGenerate();
    const authToken = await cryptoDeriveToken(authKey);
    const result = await accountApiCreate(authToken);
    if (result?.ok === true) {
      await vaultActionPurge();
      const persisted = (await accountStorageSet(authKey)) === true;
      return { ok: persisted, persisted, authKey };
    }
    return { ok: false, persisted: false, authKey: null };
  } catch {
    return { ok: false, persisted: false, authKey: null };
  }
}

export { accountActionSignIn, accountActionSignOut, accountActionSignUp };
