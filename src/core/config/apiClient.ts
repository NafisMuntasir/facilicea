/**
 * Pluggable transport configuration allowing Sprint 1 to run in Mock Adapter mode
 * and Sprint 2+ to flip VITE_DATA_MODE=rest against PostgreSQL / backend REST APIs.
 */

interface RuntimeConfig {
  readonly dataMode: "mock" | "rest";
  readonly apiBaseUrl: string;
}

export function getRuntimeConfig(): RuntimeConfig {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
  const mode = env.VITE_DATA_MODE === "rest" && env.VITE_API_BASE_URL ? "rest" : "mock";
  return {
    dataMode: mode,
    apiBaseUrl: (env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "")
  };
}

async function parseJsonSafe(resp: Response): Promise<unknown> {
  const contentType = resp.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return null;
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

export async function postJson<TResponse>(
  path: string,
  payload: unknown,
  timeoutMs = 8000
): Promise<TResponse> {
  const { apiBaseUrl } = getRuntimeConfig();
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(`${apiBaseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      credentials: "include",
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const body = await parseJsonSafe(resp);
    if (!resp.ok) {
      const msg =
        body && typeof body === "object" && "message" in body && typeof body.message === "string"
          ? body.message
          : `Request failed (HTTP ${resp.status}).`;
      throw new Error(msg);
    }
    return body as TResponse;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function postAuthResult<TResult extends { ok: boolean; message: string }>(
  path: string,
  payload: unknown,
  timeoutMs = 8000
): Promise<TResult> {
  const { apiBaseUrl } = getRuntimeConfig();
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(`${apiBaseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      credentials: "include",
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const body = await parseJsonSafe(resp);
    if (
      body &&
      typeof body === "object" &&
      "ok" in body &&
      typeof body.ok === "boolean" &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body as TResult;
    }
    if (!resp.ok) {
      throw new Error(`Service unavailable (HTTP ${resp.status}). Please retry or alert reception.`);
    }
    throw new Error("Invalid server response format.");
  } finally {
    globalThis.clearTimeout(timer);
  }
}
