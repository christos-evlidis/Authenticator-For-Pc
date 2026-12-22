import {
  DATA_HOTP_COUNTER_DEFAULT,
  DATA_OTP_ALGORITHM_DEFAULT,
  DATA_OTP_DIGITS,
  DATA_OTP_PERIOD,
  DATA_OTP_TYPE_HOTP,
  DATA_OTP_TYPE_TOTP,
} from "@/js/const/const.otp.js";

/** Returns whether the account uses HOTP. */
function otpUtilHotp(account) {
  try {
    return account.type === DATA_OTP_TYPE_HOTP;
  } catch {
    return false;
  }
}

/** Returns the HOTP counter or TOTP time step for code generation. */
function otpUtilCounter(options) {
  try {
    if (options.type === DATA_OTP_TYPE_HOTP) {
      return options.counter;
    }
    const period = options.period;
    if (!period || period < 1) {
      return Math.floor(Date.now() / 1000 / DATA_OTP_PERIOD);
    }
    const epochSec = Math.floor(Date.now() / 1000);
    return Math.floor(epochSec / period);
  } catch {
    return 0;
  }
}

/** Builds OTP generation options from an account record with defaults. */
function otpUtilOptions(account) {
  try {
    const type = account.type ?? DATA_OTP_TYPE_TOTP;
    const options = {
      type,
      algorithm: account.algorithm ?? DATA_OTP_ALGORITHM_DEFAULT,
      digits: account.digits ?? DATA_OTP_DIGITS,
    };
    if (type === DATA_OTP_TYPE_HOTP) {
      options.counter = account.counter ?? DATA_HOTP_COUNTER_DEFAULT;
    } else {
      options.period = account.period ?? DATA_OTP_PERIOD;
    }
    return options;
  } catch {
    return null;
  }
}

export { otpUtilCounter, otpUtilHotp, otpUtilOptions };
