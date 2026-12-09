const TEXT_ENCODER = new TextEncoder();
const AUTH_TOKEN_SALT = TEXT_ENCODER.encode("pc-authenticator:auth-token:v1");
const AUTH_TOKEN_ITERATIONS = 100_000;
const VAULT_KEY_ITERATIONS = 600_000;

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Generates a cryptographically random numeric account number without modulo bias. */
function cryptoGenerateAccountNumber(length = 24) {
  const digits = [];
  const buf = new Uint8Array(32);
  while (digits.length < length) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && digits.length < length; i += 1) {
      if (buf[i] < 250) {
        digits.push(String(buf[i] % 10));
      }
    }
  }
  return digits.join("");
}

/** Derives a domain-separated 64-char hex authentication token (never used for encryption). */
async function cryptoDeriveAuthToken(accountNumber) {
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
  return bytesToHex(new Uint8Array(bits));
}

/** Derives a domain-separated AES-256-GCM key for vault encryption/decryption. */
async function cryptoDeriveVaultKey(accountNumber, saltBytes, usages) {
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

export {
  base64ToBytes,
  bytesToBase64,
  cryptoDeriveAuthToken,
  cryptoDeriveVaultKey,
  cryptoGenerateAccountNumber,
};
