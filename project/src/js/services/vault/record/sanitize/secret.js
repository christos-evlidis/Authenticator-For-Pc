/** Normalizes and validates a Base32 secret string for OTP use. */
function vaultRecordSanitizeSecret(raw) {
  try {
    if (raw == null) {
      return null;
    }
    const sanitized = String(raw)
      .trim()
      .replace(/\s+/g, "")
      .replace(/=+$/, "")
      .toUpperCase();
    if (!sanitized || !/^[A-Z2-7]+$/.test(sanitized)) {
      return null;
    }
    return sanitized;
  } catch {
    return null;
  }
}

export { vaultRecordSanitizeSecret };
