import CryptoJS from "crypto-js";
import { base64ToBytes, cryptoDeriveVaultKey } from "@/js/services/crypto/util/derive.js";

const TEXT_DECODER = new TextDecoder();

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
      const key = await cryptoDeriveVaultKey(authNumber, salt, ["decrypt"]);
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

export { cryptoActionDecrypt };
