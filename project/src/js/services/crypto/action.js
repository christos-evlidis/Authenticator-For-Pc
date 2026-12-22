import CryptoJS from "crypto-js";
import { cryptoDeriveKey } from "@/js/services/crypto/derive.js";

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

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

/** Encrypts account data as JSON using AES-256-GCM with a PBKDF2-SHA256 derived key. */
async function cryptoActionEncrypt(accounts, authNumber) {
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await cryptoDeriveKey(authNumber, salt, ["encrypt"]);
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

/** Decrypts v2 AES-256-GCM (or legacy CryptoJS) encrypted account data. */
async function cryptoActionDecrypt(encryptedData, authNumber) {
  try {
    if (typeof encryptedData !== "string" || !encryptedData) {
      return null;
    }
    if (encryptedData.startsWith("v2:")) {
      const envelope = JSON.parse(atob(encryptedData.slice(3)));
      const salt = base64ToBytes(envelope.s);
      const iv = base64ToBytes(envelope.i);
      const ciphertext = base64ToBytes(envelope.c);
      const key = await cryptoDeriveKey(authNumber, salt, ["decrypt"]);
      const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
      const accountsJson = TEXT_DECODER.decode(plainBuffer);
      return accountsJson ? JSON.parse(accountsJson) : null;
    }
    // Legacy CryptoJS fallback for migrating existing vaults
    const decrypted = CryptoJS.AES.decrypt(encryptedData, authNumber);
    const accountsJson = decrypted.toString(CryptoJS.enc.Utf8);
    if (!accountsJson) {
      return null;
    }
    return JSON.parse(accountsJson);
  } catch {
    return null;
  }
}

/** Returns whether data looks like v2 AES-GCM or legacy CryptoJS AES ciphertext. */
function cryptoActionEncrypted(data) {
  try {
    return typeof data === "string" && (data.startsWith("v2:") || data.startsWith("U2FsdGVkX1"));
  } catch {
    return null;
  }
}

export { cryptoActionDecrypt, cryptoActionEncrypt, cryptoActionEncrypted };
