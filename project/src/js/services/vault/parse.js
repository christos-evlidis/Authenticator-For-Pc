import { DATA_OTP_TYPE_HOTP, DATA_OTP_TYPE_TOTP } from "@/js/const/const.otp.js";
import { cryptoActionDecrypt, cryptoActionEncrypted } from "@/js/services/crypto/action.js";
import {
  vaultRecordBuildIssuer,
  vaultRecordSanitizeList,
  vaultRecordSanitizeName,
  vaultRecordSanitizeSecret,
} from "@/js/services/vault/record.js";

/** Parses manual form fields into normalized account inputs. */
function vaultParseManual({ name, secret, email, type }) {
  try {
    const sanitizedName = vaultRecordBuildIssuer(name);
    const sanitizedSecret = vaultRecordSanitizeSecret(secret);
    if (!sanitizedName || !sanitizedSecret) {
      return null;
    }
    return {
      name: sanitizedName,
      secret: sanitizedSecret,
      email: String(email ?? "").trim(),
      type: type === DATA_OTP_TYPE_HOTP ? DATA_OTP_TYPE_HOTP : DATA_OTP_TYPE_TOTP,
    };
  } catch {
    return null;
  }
}

/** Parses an otpauth URI into normalized account inputs. */
function vaultParseQr(uri) {
  try {
    let raw = String(uri ?? "").trim();
    if (!raw) {
      return null;
    }
    const lowerRaw = raw.toLowerCase();
    if (lowerRaw.startsWith("apple-otpauth://")) {
      raw = `otpauth://${raw.slice("apple-otpauth://".length)}`;
    } else if (!lowerRaw.startsWith("otpauth://")) {
      return null;
    }
    const url = new URL(raw);
    if (url.protocol.toLowerCase() !== "otpauth:") {
      return null;
    }
    const type = url.hostname.toLowerCase();
    if (type !== DATA_OTP_TYPE_TOTP && type !== DATA_OTP_TYPE_HOTP) {
      return null;
    }
    const secret = vaultRecordSanitizeSecret(url.searchParams.get("secret"));
    if (!secret) {
      return null;
    }
    const digitsParam = url.searchParams.get("digits");
    const digits = digitsParam ? Number.parseInt(digitsParam, 10) : undefined;
    const algorithm = url.searchParams.get("algorithm") || undefined;
    const pathLabel = decodeURIComponent(url.pathname.replace(/^\//, ""));
    const colonIndex = pathLabel.indexOf(":");
    const pathIssuer =
      colonIndex !== -1 ? pathLabel.slice(0, colonIndex).trim() : "";
    const label =
      colonIndex !== -1 ? pathLabel.slice(colonIndex + 1).trim() : pathLabel;
    const issuerParam = url.searchParams.get("issuer");
    const issuer = issuerParam ? issuerParam.trim() : pathIssuer;
    const { name, email } = vaultRecordSanitizeName(issuer, label);
    const parsed = { name, secret, email, type, algorithm, digits };
    if (type === DATA_OTP_TYPE_HOTP) {
      const counterParam = url.searchParams.get("counter");
      parsed.counter = counterParam ? Number.parseInt(counterParam, 10) : undefined;
    } else {
      const periodParam = url.searchParams.get("period");
      parsed.period = periodParam ? Number.parseInt(periodParam, 10) : undefined;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Decrypts and normalizes a remote vault restore payload into an account list. */
async function vaultParseRemote(remote, authNumber) {
  if (remote.accounts == null) {
    return [];
  }
  if (typeof remote.accounts === "string" && cryptoActionEncrypted(remote.accounts)) {
    const decrypted = await cryptoActionDecrypt(remote.accounts, authNumber);
    if (decrypted == null) {
      return null;
    }
    return vaultRecordSanitizeList(decrypted);
  }
  return vaultRecordSanitizeList(remote.accounts);
}

export { vaultParseManual, vaultParseQr, vaultParseRemote };
