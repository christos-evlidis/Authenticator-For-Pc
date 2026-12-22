import { AUTH_NUMBER_LENGTH } from "@/js/const/const.auth.js";

/** Generates a cryptographically random numeric account number without modulo bias. */
function accountNumberGenerate(length = AUTH_NUMBER_LENGTH) {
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

/** Strips non-digits and truncates to the auth number length. */
function accountNumberSanitize(value) {
  try {
    return String(value ?? "")
      .replace(/\D/g, "")
      .slice(0, AUTH_NUMBER_LENGTH);
  } catch {
    return "";
  }
}

export { accountNumberGenerate, accountNumberSanitize };
