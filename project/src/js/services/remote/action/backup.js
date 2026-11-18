import { connectionFetch } from "@/js/services/connection.js";
import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";

/** Sends encrypted vault payload to the remote backup API. */
async function remoteActionBackup(authNumber, encryptedAccounts) {
  try {
    const response = await connectionFetch(`${AUTH_API_BASE_URL}/vault`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authNumber}`,
      },
      body: JSON.stringify({ payload: encryptedAccounts }),
    });

    const data = await response.json();
    if (!response.ok || data?.ok !== true) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

export { remoteActionBackup };
