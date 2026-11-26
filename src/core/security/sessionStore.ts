/**
 * Ephemeral sessionStorage wrapper with inactivity auto-lock for shared clinic terminals.
 * Uses a lightweight FNV-1a envelope check against accidental corruption; production auth relies
 * on server-issued HttpOnly session cookies. Never persists secrets to localStorage.
 */

interface StoredEnvelope<T> {
  readonly payload: T;
  readonly expiresAtMs: number;
  readonly checksum: string;
}

export const PATIENT_SESSION_SCOPE = "patient_tokens_v2";
const SESSION_KEY_PREFIX = "facilicea_sess_";
const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const SLIDING_REFRESH_THROTTLE_MS = 30 * 1000;

function computeSimpleTag(serialized: string): string {
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function saveEphemeralSession<T>(scope: string, payload: T, ttlMs = DEFAULT_IDLE_TIMEOUT_MS): void {
  const expiresAtMs = Date.now() + ttlMs;
  const serialized = JSON.stringify({ payload, expiresAtMs });
  const envelope: StoredEnvelope<T> = {
    payload,
    expiresAtMs,
    checksum: computeSimpleTag(serialized)
  };
  try {
    sessionStorage.setItem(SESSION_KEY_PREFIX + scope, JSON.stringify(envelope));
  } catch {
    // Graceful skip if storage is disabled
  }
}

export function loadEphemeralSession<T>(scope: string): T | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY_PREFIX + scope);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as StoredEnvelope<T>;
    if (!envelope || typeof envelope.expiresAtMs !== "number" || Date.now() > envelope.expiresAtMs) {
      clearEphemeralSession(scope);
      return null;
    }
    const expectedTag = computeSimpleTag(
      JSON.stringify({ payload: envelope.payload, expiresAtMs: envelope.expiresAtMs })
    );
    if (envelope.checksum !== expectedTag) {
      clearEphemeralSession(scope);
      return null;
    }
    return envelope.payload;
  } catch {
    clearEphemeralSession(scope);
    return null;
  }
}

export function refreshEphemeralSession(scope: string, ttlMs = DEFAULT_IDLE_TIMEOUT_MS): void {
  const existing = loadEphemeralSession<unknown>(scope);
  if (existing !== null) {
    saveEphemeralSession(scope, existing, ttlMs);
  }
}

export function clearEphemeralSession(scope: string): void {
  try {
    sessionStorage.removeItem(SESSION_KEY_PREFIX + scope);
  } catch {
    // No-op
  }
}

/** Attach user-activity listeners to reset both in-memory timer and sessionStorage sliding TTL */
export function startIdleMonitor(
  scope: string,
  onTimeout: () => void,
  idleMs = DEFAULT_IDLE_TIMEOUT_MS
): () => void {
  let timerId = window.setTimeout(onTimeout, idleMs);
  let lastRefreshedAt = Date.now();

  const reset = (): void => {
    window.clearTimeout(timerId);
    timerId = window.setTimeout(onTimeout, idleMs);
    const now = Date.now();
    if (now - lastRefreshedAt >= SLIDING_REFRESH_THROTTLE_MS) {
      lastRefreshedAt = now;
      refreshEphemeralSession(scope, idleMs);
    }
  };

  const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "scroll", "touchstart"];
  for (const evt of events) {
    window.addEventListener(evt, reset, { passive: true });
  }

  return () => {
    window.clearTimeout(timerId);
    for (const evt of events) {
      window.removeEventListener(evt, reset);
    }
  };
}
