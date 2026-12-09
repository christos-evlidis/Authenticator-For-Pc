import { connectionFetch } from "@/js/services/connection.js";
import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";
import { cryptoDeriveAuthToken } from "@/js/services/crypto/util/derive.js";

/** Fetches vault backup from the remote restore API. */
async function remoteActionRestore(authNumber) {
  try {
    const authToken = await cryptoDeriveAuthToken(authNumber);
    const response = await connectionFetch(`${AUTH_API_BASE_URL}/vault`, {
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

export { remoteActionRestore };
