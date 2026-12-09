import { connectionFetch } from "@/js/services/connection.js";
import { AUTH_API_BASE_URL } from "@/js/const/const.auth.js";

/** Registers a new session via the auth API using a client-derived auth token. */
async function accountApiCreate(authToken) {
  try {
    const response = await connectionFetch(`${AUTH_API_BASE_URL}/auth/sessions`, {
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

export { accountApiCreate };
