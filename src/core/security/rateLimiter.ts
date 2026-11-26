/**
 * Progressive exponential rate-limiter protecting auth & lookup forms against brute force.
 * Persisted in ephemeral sessionStorage per isolated portal scope.
 */

interface RateState {
  failures: number;
  lockedUntilMs: number;
}

const STORAGE_PREFIX = "facilicea_rl_";
const MAX_FREE_ATTEMPTS = 3;
const BASE_LOCK_MS = 15_000;
const MAX_LOCK_MS = 300_000;

function readState(scope: string): RateState {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + scope);
    if (!raw) return { failures: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<RateState>;
    return {
      failures: typeof parsed.failures === "number" ? parsed.failures : 0,
      lockedUntilMs: typeof parsed.lockedUntilMs === "number" ? parsed.lockedUntilMs : 0
    };
  } catch {
    return { failures: 0, lockedUntilMs: 0 };
  }
}

function writeState(scope: string, state: RateState): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + scope, JSON.stringify(state));
  } catch {
    // Ignore storage quota blocks in strict privacy modes
  }
}

export function checkRateLimit(scope: string, nowMs = Date.now()): { blocked: boolean; retryAfterSeconds: number } {
  const state = readState(scope);
  if (state.lockedUntilMs > nowMs) {
    return {
      blocked: true,
      retryAfterSeconds: Math.ceil((state.lockedUntilMs - nowMs) / 1000)
    };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

export function recordAuthFailure(scope: string, nowMs = Date.now()): { locked: boolean; retryAfterSeconds: number } {
  const state = readState(scope);
  const nextFailures = state.failures + 1;
  if (nextFailures >= MAX_FREE_ATTEMPTS) {
    const exponent = nextFailures - MAX_FREE_ATTEMPTS;
    const penaltyMs = Math.min(MAX_LOCK_MS, BASE_LOCK_MS * Math.pow(2, exponent));
    writeState(scope, { failures: nextFailures, lockedUntilMs: nowMs + penaltyMs });
    return { locked: true, retryAfterSeconds: Math.ceil(penaltyMs / 1000) };
  }
  writeState(scope, { failures: nextFailures, lockedUntilMs: 0 });
  return { locked: false, retryAfterSeconds: 0 };
}

export function resetRateLimit(scope: string): void {
  try {
    sessionStorage.removeItem(STORAGE_PREFIX + scope);
  } catch {
    // No-op
  }
}
