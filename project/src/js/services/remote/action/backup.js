import { connectionFetch } from "@/js/services/connection.js";
import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";
import { cryptoDeriveAuthToken } from "@/js/services/crypto/util/derive.js";

/** Sends encrypted vault payload to the remote backup API. */
async function remoteActionBackup(authNumber, encryptedAccounts, expectedRevision) {
  try {
    const authToken = await cryptoDeriveAuthToken(authNumber);
    const response = await connectionFetch(`${AUTH_API_BASE_URL}/vault`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        ...(Number.isInteger(expectedRevision) ? { "If-Match": String(expectedRevision) } : {}),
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

export { remoteActionBackup };
