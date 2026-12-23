import { API_BASE_URL } from "../../const/const.api.js";

/** Checks whether the current browser session is authenticated. */
async function authActionCheck() {
  try {
    const response = await fetch(`${API_BASE_URL}/session`, { credentials: "same-origin" });
    const data = await response.json();
    return Boolean(response.ok && data?.ok && data?.data?.authenticated);
  } catch {
    return false;
  }
}

/** Authenticates with the admin email and password and sets the session cookie. */
async function authActionLogin(email, password) {
  try {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.ok === true) {
      return { ok: true };
    }
    return { ok: false, message: data?.error?.message || "Invalid email or password." };
  } catch {
    return { ok: false, message: "Could not reach server." };
  }
}

/** Logs out and clears the session cookie. */
async function authActionLogout() {
  try {
    await fetch(`${API_BASE_URL}/logout`, {
      method: "POST",
      credentials: "same-origin",
    });
    return true;
  } catch {
    return false;
  }
}

export { authActionCheck, authActionLogin, authActionLogout };
