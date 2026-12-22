import { AUTH_API_BASE_URL, AUTH_NUMBER_LENGTH } from "@/js/const/const.auth.js";
import { connectionActionFetch } from "@/js/services/connection/action.js";
import { cryptoDeriveToken } from "@/js/services/crypto/derive.js";

/** Registers a new session via the auth API using a client-derived auth token. */
async function accountApiCreate(authToken) {
  try {
    const response = await connectionActionFetch(`${AUTH_API_BASE_URL}/auth/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auth_token: authToken }),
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

/**
 * Verifies an auth key with the auth API.
 * Returns true when valid, false when invalid, and null on network or server errors.
 */
async function accountApiVerify(authNumber) {
  if (
    !authNumber ||
    typeof authNumber !== "string" ||
    authNumber.length !== AUTH_NUMBER_LENGTH ||
    !/^\d+$/.test(authNumber)
  ) {
    return false;
  }

  try {
    const authToken = await cryptoDeriveToken(authNumber);
    const response = await connectionActionFetch(`${AUTH_API_BASE_URL}/auth/sessions`, {
      method: "GET",
      headers: { Authorization: `Bearer ${authToken}` },
    });

    let data;
    try {
      data = await response.json();
    } catch {
      return null;
    }

    if (response.ok && data?.ok === true && data?.data?.valid === true) {
      return true;
    }

    if (response.status === 401) {
      // Seamless one-time upgrade for legacy sessions whose DB hash is sha256(raw_24_digit_key).
      try {
        const upgradeRes = await connectionActionFetch(`${AUTH_API_BASE_URL}/auth/sessions/upgrade`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authNumber}`,
          },
          body: JSON.stringify({ auth_token: authToken }),
        });
        const upgradeData = await upgradeRes.json().catch(() => null);
        if (upgradeRes.ok && upgradeData?.ok === true && upgradeData?.data?.upgraded === true) {
          return true;
        }
        if (upgradeRes.status === 429 || upgradeRes.status >= 500) {
          return null;
        }
      } catch {
        return null;
      }
      return false;
    }

    if (response.status === 400) {
      const errorCode = data?.error?.code;
      if (errorCode === "AUTH_KEY_INVALID" || errorCode === "AUTH_KEY_REQUIRED") {
        return false;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export { accountApiCreate, accountApiVerify };
