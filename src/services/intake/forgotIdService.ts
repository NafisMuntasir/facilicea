import { getRuntimeConfig, postAuthResult } from "../../core/config/apiClient.ts";
import type { AuthResult, VerifiedEntranceRecord } from "../../core/contracts/sprint1.ts";
import { checkRateLimit, recordAuthFailure, resetRateLimit } from "../../core/security/rateLimiter.ts";
import { sha256Hex, validateIutEmail } from "../../core/security/sanitize.ts";
import { mintSingleUseVerificationProof } from "./iutDirectoryAdapter.ts";

/**
 * Isolated Forgot-ID verification for Students and Faculty using IUT Mail + Password.
 * Security boundary: completely oblivious to medical center Staff accounts; staff emails
 * receive the exact same constant generic error as wrong student passwords (anti-enumeration).
 */

const FORGOT_ID_RL_SCOPE = "forgot_id_portal";

export async function verifyForgotIdCredentials(
  rawEmail: string,
  password: string,
  honeypot = ""
): Promise<AuthResult<VerifiedEntranceRecord>> {
  if (honeypot.trim().length > 0) {
    return {
      ok: false,
      errorCode: "BOT_TRAP",
      message: "Invalid IUT mail credentials or inactive account."
    };
  }

  const limit = checkRateLimit(FORGOT_ID_RL_SCOPE);
  if (limit.blocked) {
    return {
      ok: false,
      errorCode: "RATE_LIMITED",
      retryAfterSeconds: limit.retryAfterSeconds,
      message: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s or ask the reception desk.`
    };
  }

  const emailCheck = validateIutEmail(rawEmail);
  const looksLikeInstitutionalDomain = /^[^@\s]+@(?:[a-z0-9-]+\.)*iut-dhaka\.edu$/i.test(rawEmail.trim());

  if (!looksLikeInstitutionalDomain) {
    return {
      ok: false,
      errorCode: "VALIDATION_ERROR",
      message: "Enter a valid @iut-dhaka.edu email and password."
    };
  }

  if (!emailCheck.valid || password.length < 6 || password.length > 128) {
    const fail = recordAuthFailure(FORGOT_ID_RL_SCOPE);
    return {
      ok: false,
      errorCode: fail.locked ? "RATE_LIMITED" : "INVALID_CREDENTIALS",
      ...(fail.locked ? { retryAfterSeconds: fail.retryAfterSeconds } : {}),
      message: fail.locked
        ? `Verification paused for ${fail.retryAfterSeconds}s due to repeated failures.`
        : "Invalid IUT mail credentials or card inactive."
    };
  }

  const cfg = getRuntimeConfig();
  if (cfg.dataMode === "rest") {
    const resp = await postAuthResult<AuthResult<VerifiedEntranceRecord>>(
      "/api/v1/intake/forgot-id-login",
      {
        email: emailCheck.normalized,
        password
      }
    );
    if (resp.ok && resp.data) {
      resetRateLimit(FORGOT_ID_RL_SCOPE);
      return resp;
    }
    const fail = recordAuthFailure(FORGOT_ID_RL_SCOPE);
    return fail.locked
      ? {
          ok: false,
          errorCode: "RATE_LIMITED",
          retryAfterSeconds: fail.retryAfterSeconds,
          message: `Verification paused for ${fail.retryAfterSeconds}s due to repeated failures.`
        }
      : resp;
  }
  if (import.meta.env.VITE_DATA_MODE === "rest") {
    throw new Error("VITE_API_BASE_URL is required when VITE_DATA_MODE=rest.");
  }

  const {
    MOCK_MEMBER_SECRET_SEED,
    SYNTHETIC_ADMISSION_BASELINES,
    SYNTHETIC_FACULTY_DIRECTORY,
    SYNTHETIC_STUDENT_DIRECTORY
  } = await import("./mockRecords.ts");

  const account =
    SYNTHETIC_STUDENT_DIRECTORY.find((s) => s.iutEmail.toLowerCase() === emailCheck.normalized) ??
    SYNTHETIC_FACULTY_DIRECTORY.find((f) => f.iutEmail.toLowerCase() === emailCheck.normalized);

  if (!account || account.cardStatus !== "ACTIVE") {
    const fail = recordAuthFailure(FORGOT_ID_RL_SCOPE);
    return {
      ok: false,
      errorCode: fail.locked ? "RATE_LIMITED" : "INVALID_CREDENTIALS",
      ...(fail.locked ? { retryAfterSeconds: fail.retryAfterSeconds } : {}),
      message: fail.locked
        ? `Verification paused for ${fail.retryAfterSeconds}s due to repeated failures.`
        : "Invalid IUT mail credentials or card inactive."
    };
  }

  const expectedDigest = await sha256Hex(`${account.salt}:${MOCK_MEMBER_SECRET_SEED}`);
  const providedDigest = await sha256Hex(`${account.salt}:${password}`);

  if (providedDigest !== expectedDigest) {
    const fail = recordAuthFailure(FORGOT_ID_RL_SCOPE);
    return {
      ok: false,
      errorCode: fail.locked ? "RATE_LIMITED" : "INVALID_CREDENTIALS",
      ...(fail.locked ? { retryAfterSeconds: fail.retryAfterSeconds } : {}),
      message: fail.locked
        ? `Verification paused for ${fail.retryAfterSeconds}s due to repeated failures.`
        : "Invalid IUT mail credentials or card inactive."
    };
  }

  const baseline = SYNTHETIC_ADMISSION_BASELINES.find(
    (m) => m.memberId.toUpperCase() === account.memberId.toUpperCase()
  );
  if (!baseline) {
    return {
      ok: false,
      errorCode: "INVALID_CREDENTIALS",
      message: "Medical baseline record unavailable; please check in manually with the reception nurse."
    };
  }

  resetRateLimit(FORGOT_ID_RL_SCOPE);
  const verificationProof = await mintSingleUseVerificationProof(
    account.memberId,
    "FORGOT_ID_IUT_MAIL"
  );
  return {
    ok: true,
    data: {
      directory: account,
      medicalBaseline: baseline,
      retrievedVia: "FORGOT_ID_IUT_MAIL",
      retrievedAtIso: new Date().toISOString(),
      verificationProof
    },
    message: "Identity verified via IUT Mail."
  };
}
