/** Returns whether data looks like v2 AES-GCM or legacy CryptoJS AES ciphertext. */
function cryptoTypeEncrypted(data) {
  try {
    return typeof data === "string" && (data.startsWith("v2:") || data.startsWith("U2FsdGVkX1"));
  } catch {
    return null;
  }
}

export { cryptoTypeEncrypted };
