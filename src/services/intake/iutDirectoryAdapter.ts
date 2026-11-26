import { getRuntimeConfig, postAuthResult } from "../../core/config/apiClient.ts";
import type {
  CheckInSubmission,
  CheckInTicket,
  IntakeChannel,
  VerifiedEntranceRecord
} from "../../core/contracts/sprint1.ts";
import { parseHardwareCardScan, sanitizeFreeText, sha256Hex } from "../../core/security/sanitize.ts";
import { submitCheckInToServer } from "../queue/queueService.ts";

const ACTIVE_CHECKIN_COOLDOWN_MS = 10 * 60 * 1000;
const PROOF_TTL_MS = 5 * 60 * 1000;

const recentTickets = new Map<string, { ticket: CheckInTicket; expiresAt: number }>();
const pendingProofs = new Map<string, { memberId: string; channel: IntakeChannel; expiresAt: number }>();

let routineSequence = 104;
let emergencySequence = 0;

export async function mintSingleUseVerificationProof(
  memberId: string,
  channel: IntakeChannel
): Promise<string> {
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const proof = await sha256Hex(`${memberId.trim().toUpperCase()}:${channel}:${nonce}`);
  pendingProofs.set(proof, {
    memberId: memberId.trim().toUpperCase(),
    channel,
    expiresAt: Date.now() + PROOF_TTL_MS
  });
  return proof;
}

export function clearEntranceCooldownForTests(): void {
  recentTickets.clear();
  pendingProofs.clear();
  routineSequence = 104;
  emergencySequence = 0;
}

export class IutIntakeAdapter {
  async lookupByCardToken(
    rawScan: string,
    channel: "QR_SCAN" | "NFC_TAP" | "USB_SCANNER_WEDGE"
  ): Promise<{
    readonly ok: boolean;
    readonly record?: VerifiedEntranceRecord;
    readonly errorCode?: "INVALID_FORMAT" | "NOT_FOUND" | "INACTIVE_CARD";
    readonly message: string;
  }> {
    const parsed = parseHardwareCardScan(rawScan);
    if (!parsed.valid || !parsed.normalizedMemberId || !parsed.normalizedToken) {
      return {
        ok: false,
        errorCode: "INVALID_FORMAT",
        message: parsed.reason ?? "Invalid IUT ID card scan."
      };
    }

    if (
      (channel === "QR_SCAN" && parsed.tokenChannel !== "QR") ||
      (channel === "NFC_TAP" && parsed.tokenChannel !== "NFC")
    ) {
      return {
        ok: false,
        errorCode: "INVALID_FORMAT",
        message:
          channel === "QR_SCAN"
            ? "NFC token scanned on Camera QR. Switch to NFC Tap or USB Scanner."
            : "QR token detected on NFC reader. Switch to Camera QR or USB Scanner."
      };
    }

    const cfg = getRuntimeConfig();
    if (cfg.dataMode === "rest") {
      return postAuthResult("/api/v1/intake/card-lookup", {
        cardToken: parsed.normalizedToken,
        channel
      });
    }
    if (import.meta.env.VITE_DATA_MODE === "rest") {
      throw new Error("VITE_API_BASE_URL is required when VITE_DATA_MODE=rest.");
    }

    const { SYNTHETIC_ADMISSION_BASELINES, SYNTHETIC_FACULTY_DIRECTORY, SYNTHETIC_STUDENT_DIRECTORY } =
      await import("./mockRecords.ts");

    const normalizedId = parsed.normalizedMemberId;
    const directory =
      SYNTHETIC_STUDENT_DIRECTORY.find((s) => s.memberId.toUpperCase() === normalizedId) ??
      SYNTHETIC_FACULTY_DIRECTORY.find((f) => f.memberId.toUpperCase() === normalizedId);

    if (!directory || directory.issuedCardToken.toUpperCase() !== parsed.normalizedToken) {
      return {
        ok: false,
        errorCode: "NOT_FOUND",
        message: "Scanned ID card signature could not be verified. Use Forgot ID with your IUT email."
      };
    }

    if (directory.cardStatus !== "ACTIVE") {
      return {
        ok: false,
        errorCode: "INACTIVE_CARD",
        message: `Card status is ${directory.cardStatus}. Please report to the IUT Reception desk.`
      };
    }

    const baseline = SYNTHETIC_ADMISSION_BASELINES.find((m) => m.memberId.toUpperCase() === normalizedId);
    if (!baseline) {
      return {
        ok: false,
        errorCode: "NOT_FOUND",
        message: "Admission medical baseline missing; contact reception staff."
      };
    }

    const verificationProof = await mintSingleUseVerificationProof(directory.memberId, channel);

    return {
      ok: true,
      record: {
        directory,
        medicalBaseline: baseline,
        retrievedVia: channel,
        retrievedAtIso: new Date().toISOString(),
        verificationProof
      },
      message: "University identity and admission medical baseline retrieved."
    };
  }

  async submitCheckIn(payload: CheckInSubmission): Promise<CheckInTicket> {
    const cfg = getRuntimeConfig();
    const cleanComplaint = sanitizeFreeText(payload.chiefComplaint, 180) || "General medical consultation";
    const normalizedMemberId = payload.memberId.trim().toUpperCase();

    if (cfg.dataMode !== "rest") {
      // Consume single-use proof strictly bound to memberId and verification channel
      const storedProof = pendingProofs.get(payload.verificationProof);
      if (
        !storedProof ||
        storedProof.expiresAt < Date.now() ||
        storedProof.memberId !== normalizedMemberId ||
        storedProof.channel !== payload.channel
      ) {
        throw new Error(
          "Unverified or expired check-in authorization. Scan your ID card or verify via Forgot ID first."
        );
      }
      pendingProofs.delete(payload.verificationProof);
    }

    const existing = recentTickets.get(normalizedMemberId);
    if (existing && existing.expiresAt > Date.now()) {
      return {
        ...existing.ticket,
        alreadyActiveDuplicate: true,
        message: "Already checked in within the last 10 minutes. Returning existing active queue token."
      };
    }

    if (import.meta.env.VITE_DATA_MODE === "rest" && cfg.dataMode !== "rest") {
      throw new Error("VITE_API_BASE_URL is required when VITE_DATA_MODE=rest.");
    }

    const { SYNTHETIC_FACULTY_DIRECTORY, SYNTHETIC_STUDENT_DIRECTORY } = await import("./mockRecords.ts");
    const directory =
      SYNTHETIC_STUDENT_DIRECTORY.find((s) => s.memberId.toUpperCase() === normalizedMemberId) ??
      SYNTHETIC_FACULTY_DIRECTORY.find((f) => f.memberId.toUpperCase() === normalizedMemberId);

    let tokenNumber: string;
    if (payload.urgencyLevel === "PRIORITY_URGENT") {
      emergencySequence += 1;
      tokenNumber = `EMG-${String(emergencySequence).padStart(2, "0")}`;
    } else {
      routineSequence += 1;
      const prefix = payload.category === "FACULTY" ? "FAC" : "STU";
      tokenNumber = `${prefix}-${routineSequence}`;
    }

    const memberName = directory?.fullName ?? normalizedMemberId;

    // Persist check-in to the queue REST server (PostgreSQL)
    const serverRes = await submitCheckInToServer({
      memberId: normalizedMemberId,
      memberName,
      category: payload.category,
      channel: payload.channel,
      chiefComplaint: cleanComplaint,
      urgencyLevel: payload.urgencyLevel,
      verificationProof: payload.verificationProof,
      tokenNumber
    });

    if (!serverRes.ok && cfg.dataMode === "rest") {
      throw new Error(serverRes.message || "Unable to persist check-in token to server.");
    }

    const persistedData = serverRes.ok ? serverRes.data : undefined;
    const isServerDuplicate = Boolean(persistedData?.alreadyActiveDuplicate);
    const finalTokenNumber = persistedData?.tokenNumber ?? tokenNumber;

    const ticket: CheckInTicket = {
      ticketId: persistedData?.queueId ?? `TKT-${Date.now().toString(36).toUpperCase()}`,
      ...(persistedData?.queueId ? { queueId: persistedData.queueId } : {}),
      tokenNumber: finalTokenNumber,
      memberId: normalizedMemberId,
      memberName,
      category: payload.category,
      urgencyLevel: payload.urgencyLevel,
      issuedAtIso: persistedData?.issuedAt ?? new Date().toISOString(),
      alreadyActiveDuplicate: isServerDuplicate,
      message: isServerDuplicate
        ? "Already checked in within the last 10 minutes. Returning existing active queue token."
        : payload.urgencyLevel === "PRIORITY_URGENT"
          ? `Emergency priority token ${finalTokenNumber} issued. Nurse station alerted.`
          : "Entrance registration complete. Proceed to waiting lounge."
    };

    recentTickets.set(normalizedMemberId, {
      ticket,
      expiresAt: Date.now() + ACTIVE_CHECKIN_COOLDOWN_MS
    });

    return ticket;
  }
}
