import { bytesToBase64, cryptoDeriveVaultKey } from "@/js/services/crypto/util/derive.js";

const TEXT_ENCODER = new TextEncoder();

/** Encrypts account data as JSON using AES-256-GCM with a PBKDF2-SHA256 derived key. */
async function cryptoActionEncrypt(accounts, authNumber) {
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await cryptoDeriveVaultKey(authNumber, salt, ["encrypt"]);
    const plaintext = TEXT_ENCODER.encode(JSON.stringify(accounts));
    const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    const envelope = JSON.stringify({
      s: bytesToBase64(salt),
      i: bytesToBase64(iv),
      c: bytesToBase64(new Uint8Array(cipherBuffer)),
    });
    return `v2:${btoa(envelope)}`;
  } catch {
    return null;
  }
}

export { cryptoActionEncrypt };
