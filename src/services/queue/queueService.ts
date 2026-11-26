/**
 * Frontend Queue API client for Sprint 2 — Patient Token History & Staff Queue Board.
 * Talks to the Node.js REST server at VITE_API_BASE_URL.
 */

import type { QueueEntry } from "../../core/contracts/sprint1.ts";

function getApiBase(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
  return (env.VITE_API_BASE_URL ?? "http://127.0.0.1:3100").replace(/\/+$/, "");
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; data?: T; message: string }> {
  const base = getApiBase();
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 10_000);

  try {
    const resp = await fetch(`${base}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(options.headers ?? {})
      }
    });

    const body = await resp.json().catch(() => null) as Record<string, unknown> | null;
    if (!resp.ok) {
      return {
        ok: false,
        message: (body?.message as string) ?? `Request failed (HTTP ${resp.status}).`
      };
    }
    return {
      ok: true,
      data: body?.data as T,
      message: (body?.message as string) ?? "OK"
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error."
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/*  Patient API calls                                                  */
/* ------------------------------------------------------------------ */

export async function fetchPatientTokens(memberId: string): Promise<{ ok: boolean; data?: QueueEntry[]; message: string }> {
  return apiFetch<QueueEntry[]>("/api/v1/queue/patient", {
    method: "GET",
    headers: { "X-Patient-Member-Id": memberId }
  });
}

export async function cancelPatientToken(memberId: string, queueId: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch("/api/v1/queue/" + encodeURIComponent(queueId), {
    method: "DELETE",
    headers: { "X-Patient-Member-Id": memberId }
  });
}

/* ------------------------------------------------------------------ */
/*  Staff API calls                                                    */
/* ------------------------------------------------------------------ */

export async function fetchQueueBoard(staffId: string): Promise<{ ok: boolean; data?: QueueEntry[]; message: string }> {
  return apiFetch<QueueEntry[]>("/api/v1/queue/board", {
    method: "GET",
    headers: { "X-Staff-Id": staffId }
  });
}

export async function fetchDoctorHistory(staffId: string): Promise<{ ok: boolean; data?: QueueEntry[]; message: string }> {
  return apiFetch<QueueEntry[]>("/api/v1/queue/doctor/history", {
    method: "GET",
    headers: { "X-Staff-Id": staffId }
  });
}

export async function acceptQueueToken(staffId: string, queueId: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch("/api/v1/queue/" + encodeURIComponent(queueId) + "/accept", {
    method: "POST",
    headers: { "X-Staff-Id": staffId }
  });
}

export async function rejectQueueToken(staffId: string, queueId: string): Promise<{ ok: boolean; message: string; data?: { queueStatus: string } }> {
  return apiFetch("/api/v1/queue/" + encodeURIComponent(queueId) + "/reject", {
    method: "POST",
    headers: { "X-Staff-Id": staffId }
  });
}

export async function completeQueueToken(staffId: string, queueId: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch("/api/v1/queue/" + encodeURIComponent(queueId) + "/complete", {
    method: "POST",
    headers: { "X-Staff-Id": staffId }
  });
}

/* ------------------------------------------------------------------ */
/*  Check-in submission (called from intake adapter in REST mode)      */
/* ------------------------------------------------------------------ */

export async function submitCheckInToServer(payload: {
  memberId: string;
  memberName: string;
  category: string;
  channel: string;
  chiefComplaint: string;
  urgencyLevel: string;
  verificationProof: string;
  tokenNumber: string;
}): Promise<{
  ok: boolean;
  message: string;
  data?: { queueId: string; tokenNumber?: string; issuedAt?: string; alreadyActiveDuplicate?: boolean };
}> {
  return apiFetch("/api/v1/queue/checkin", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
