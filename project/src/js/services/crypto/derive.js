const TEXT_ENCODER = new TextEncoder();
const AUTH_TOKEN_SALT = TEXT_ENCODER.encode("pc-authenticator:auth-token:v1");
const AUTH_TOKEN_ITERATIONS = 100_000;
const VAULT_KEY_ITERATIONS = 600_000;

/** Derives a domain-separated 64-char hex authentication token (never used for encryption). */
async function cryptoDeriveToken(accountNumber) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(`pc-authenticator:auth-token:v1:${accountNumber}`),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: AUTH_TOKEN_SALT,
      iterations: AUTH_TOKEN_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Derives a domain-separated AES-256-GCM key for vault encryption/decryption. */
async function cryptoDeriveKey(accountNumber, saltBytes, usages) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(`pc-authenticator:vault-key:v1:${accountNumber}`),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: VAULT_KEY_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

export { cryptoDeriveKey, cryptoDeriveToken };
