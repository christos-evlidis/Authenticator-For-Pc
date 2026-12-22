import {
  DATA_HOTP_COUNTER_DEFAULT,
  DATA_OTP_ALGORITHM_DEFAULT,
  DATA_OTP_DIGITS,
  DATA_OTP_PERIOD,
  DATA_OTP_TYPE_HOTP,
  DATA_OTP_TYPE_TOTP,
} from "@/js/const/const.otp.js";

/** Assigns ID and defaults to build an account record. */
function vaultRecordBuildAccount({
  name,
  secret,
  email,
  algorithm,
  digits,
  period,
  type,
  counter,
}) {
  try {
    if (!secret) {
      return null;
    }
    const otpType = type ?? DATA_OTP_TYPE_TOTP;
    const account = {
      id: crypto.randomUUID(),
      name,
      secret,
      type: otpType,
      algorithm: algorithm ?? DATA_OTP_ALGORITHM_DEFAULT,
      digits: digits ?? DATA_OTP_DIGITS,
      email: email || "placeholder@example.com",
    };
    if (otpType === DATA_OTP_TYPE_HOTP) {
      account.counter = counter ?? DATA_HOTP_COUNTER_DEFAULT;
    } else {
      account.period = period ?? DATA_OTP_PERIOD;
    }
    return account;
  } catch {
    return null;
  }
}

/** Title-cases and sanitizes an issuer name string. */
function vaultRecordBuildIssuer(issuer) {
  try {
    const sanitized = vaultRecordSanitizeText(issuer);
    if (!sanitized) {
      return "";
    }
    return sanitized
      .split(/\s+/)
      .map((word) => {
        const chars = Array.from(word);
        if (!chars.length) {
          return "";
        }
        return (
          chars[0].toLocaleUpperCase() +
          chars.slice(1).join("").toLocaleLowerCase()
        );
      })
      .filter(Boolean)
      .join(" ");
  } catch {
    return "";
  }
}

/** Normalizes varied storage shapes into an account array. */
function vaultRecordSanitizeList(value) {
  try {
    if (value == null) {
      return [];
    }
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        return [];
      }
    }
    if (Array.isArray(value)) {
      return value;
    }
    if (typeof value === "object") {
      if (Array.isArray(value.accounts)) {
        return value.accounts;
      }
      if (Array.isArray(value.data)) {
        return value.data;
      }
      if (value.data != null && Array.isArray(value.data.accounts)) {
        return value.data.accounts;
      }
      if (value.id != null) {
        return [value];
      }
    }
    return [];
  } catch {
    return [];
  }
}

/** Derives display name and email from issuer and label. */
function vaultRecordSanitizeName(issuer, label) {
  try {
    const issuerText = vaultRecordBuildIssuer(issuer);
    const labelText = vaultRecordSanitizeText(label);
    const emailPattern = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    let name = issuerText;
    let email = "";
    if (labelText) {
      if (emailPattern.test(labelText)) {
        email = labelText;
        name = issuerText || labelText.split("@")[0];
      } else if (issuerText) {
        name = `${issuerText} (${labelText})`;
      } else {
        name = labelText;
      }
    }
    name = vaultRecordSanitizeText(name);
    return { name, email };
  } catch {
    return null;
  }
}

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

/** Trims control characters and limits record text to 64 characters. */
function vaultRecordSanitizeText(text) {
  try {
    const trimmed = String(text)
      .trim()
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
    return Array.from(trimmed).slice(0, 64).join("").trim();
  } catch {
    return "";
  }
}

export {
  vaultRecordBuildAccount,
  vaultRecordBuildIssuer,
  vaultRecordSanitizeList,
  vaultRecordSanitizeName,
  vaultRecordSanitizeSecret,
  vaultRecordSanitizeText,
};
