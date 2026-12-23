import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";
import { connectionActionFetch } from "@/js/services/connection/action.js";
import { cryptoDeriveToken } from "@/js/services/crypto/derive.js";

/** Sends encrypted vault payload to the remote backup API. */
async function remoteActionBackup(authNumber, encryptedAccounts, expectedRevision, action = null) {
  try {
    const authToken = await cryptoDeriveToken(authNumber);
    const response = await connectionActionFetch(`${AUTH_API_BASE_URL}/vault`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        ...(Number.isInteger(expectedRevision) ? { "If-Match": String(expectedRevision) } : {}),
        ...(action ? { "X-Vault-Action": action } : {}),
      },
      body: JSON.stringify({ payload: encryptedAccounts }),
    });

    const data = await response.json();
    if (response.status === 409 && data?.error?.code === "VAULT_CONFLICT") {
      return { conflict: true };
    }
    if (!response.ok || data?.ok !== true) {
      return null;
    }

    return { ok: true, revision: data?.data?.revision };
  } catch {
    return null;
  }
}

/** Fetches vault backup from the remote restore API. */
async function remoteActionRestore(authNumber) {
  try {
    const authToken = await cryptoDeriveToken(authNumber);
    const response = await connectionActionFetch(`${AUTH_API_BASE_URL}/vault`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });

    const data = await response.json();
    if (!response.ok || data?.ok !== true) {
      return null;
    }

    const payload = data?.data?.payload;
    const revision = Number.isInteger(data?.data?.revision) ? data.data.revision : 0;
    if (payload == null) {
      return { accounts: null, revision };
    }

    return { accounts: payload, revision };
  } catch {
    return null;
  }
}

export { remoteActionBackup, remoteActionRestore };
