import { getRuntimeConfig, postAuthResult, postJson } from "../../core/config/apiClient.ts";
import type { AuthResult, StaffProfileSession } from "../../core/contracts/sprint1.ts";
import { checkRateLimit, recordAuthFailure, resetRateLimit } from "../../core/security/rateLimiter.ts";
import { sanitizeFreeText, sha256Hex } from "../../core/security/sanitize.ts";
import {
  clearEphemeralSession,
  loadEphemeralSession,
  saveEphemeralSession
} from "../../core/security/sessionStore.ts";

export const STAFF_SESSION_SCOPE = "staff_workspace_v2";
const STAFF_RL_SCOPE = "staff_auth_v2";

/**
 * Staff Authentication Service.
 * Credentials alone resolve the employee's clinic role with zero role dropdown selector.
 */
export class FaciliceaStaffAuthService {
  async authenticateByCredentials(
    rawIdentifier: string,
    password: string,
    honeypot = ""
  ): Promise<AuthResult<StaffProfileSession>> {
    if (honeypot.trim().length > 0) {
      return {
        ok: false,
        errorCode: "BOT_TRAP",
        message: "Invalid staff credentials or suspended account."
      };
    }

    const limit = checkRateLimit(STAFF_RL_SCOPE);
    if (limit.blocked) {
      return {
        ok: false,
        errorCode: "RATE_LIMITED",
        retryAfterSeconds: limit.retryAfterSeconds,
        message: `Authentication locked for ${limit.retryAfterSeconds}s after repeated failed attempts.`
      };
    }

    const identifier = sanitizeFreeText(rawIdentifier, 120).toLowerCase();
    if (!identifier || password.length < 6 || password.length > 128) {
      return {
        ok: false,
        errorCode: "VALIDATION_ERROR",
        message: "Enter your clinic email or Staff ID and password."
      };
    }

    const cfg = getRuntimeConfig();
    if (cfg.dataMode === "rest") {
      const resp = await postAuthResult<AuthResult<StaffProfileSession>>("/api/v1/staff/login", {
        identifier,
        password
      });
      if (resp.ok && resp.data) {
        resetRateLimit(STAFF_RL_SCOPE);
        saveEphemeralSession(STAFF_SESSION_SCOPE, resp.data);
        return resp;
      }
      const fail = recordAuthFailure(STAFF_RL_SCOPE);
      return fail.locked
        ? {
            ok: false,
            errorCode: "RATE_LIMITED",
            retryAfterSeconds: fail.retryAfterSeconds,
            message: `Too many failed attempts. Wait ${fail.retryAfterSeconds}s.`
          }
        : resp;
    }
    if (import.meta.env.VITE_DATA_MODE === "rest") {
      throw new Error("VITE_API_BASE_URL is required when VITE_DATA_MODE=rest.");
    }

    const { MOCK_STAFF_PASSPHRASE, SYNTHETIC_STAFF_ACCOUNTS } = await import("./mockStaffDirectory.ts");

    const record = SYNTHETIC_STAFF_ACCOUNTS.find(
      (acct) =>
        acct.email.toLowerCase() === identifier || acct.staffId.toLowerCase() === identifier
    );

    if (!record || record.status !== "ACTIVE") {
      const fail = recordAuthFailure(STAFF_RL_SCOPE);
      return {
        ok: false,
        errorCode: fail.locked ? "RATE_LIMITED" : "INVALID_CREDENTIALS",
        ...(fail.locked ? { retryAfterSeconds: fail.retryAfterSeconds } : {}),
        message: fail.locked
          ? `Too many failed attempts. Wait ${fail.retryAfterSeconds}s.`
          : "Invalid staff credentials or account suspended."
      };
    }

    const expectedDigest = await sha256Hex(`${record.salt}:${MOCK_STAFF_PASSPHRASE}`);
    const providedDigest = await sha256Hex(`${record.salt}:${password}`);

    if (providedDigest !== expectedDigest) {
      const fail = recordAuthFailure(STAFF_RL_SCOPE);
      return {
        ok: false,
        errorCode: fail.locked ? "RATE_LIMITED" : "INVALID_CREDENTIALS",
        ...(fail.locked ? { retryAfterSeconds: fail.retryAfterSeconds } : {}),
        message: fail.locked
          ? `Too many failed attempts. Wait ${fail.retryAfterSeconds}s.`
          : "Invalid staff credentials or account suspended."
      };
    }

    resetRateLimit(STAFF_RL_SCOPE);

    const session: StaffProfileSession = {
      staffId: record.staffId,
      email: record.email,
      fullName: record.fullName,
      detectedRole: record.role,
      department: record.department,
      assignedStation: record.assignedStation,
      shiftWindow: record.shiftWindow,
      permittedModules: record.permittedModules,
      restrictedModules: record.restrictedModules,
      authenticatedAtIso: new Date().toISOString()
    };

    saveEphemeralSession(STAFF_SESSION_SCOPE, session);

    return {
      ok: true,
      data: session,
      message: `Authenticated as ${record.role}.`
    };
  }

  getActiveSession(): StaffProfileSession | null {
    return loadEphemeralSession<StaffProfileSession>(STAFF_SESSION_SCOPE);
  }

  async signOut(): Promise<void> {
    const cfg = getRuntimeConfig();
    try {
      if (cfg.dataMode === "rest") {
        await postJson<void>("/api/v1/staff/logout", {});
      }
    } catch {
      // Clear local session regardless of transient logout network failure
    } finally {
      clearEphemeralSession(STAFF_SESSION_SCOPE);
    }
  }
}
