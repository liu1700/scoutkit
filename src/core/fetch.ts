import { sleep } from "./sleep";

// Transient statuses worth a retry. 429/5xx are the usual flaky-API suspects.
const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export interface ResilientFetchOptions {
  method?: string;
  redirect?: RequestRedirect;
  headers?: Record<string, string>;
  body?: string;
  /** Caller's abort signal, combined with the per-attempt timeout. */
  signal?: AbortSignal | null;
  /** Per-attempt timeout. Default 60s. */
  timeoutMs?: number;
  /** Retries on transient HTTP errors / network failures. Default 2. */
  retries?: number;
}

/**
 * `fetch` with a per-attempt timeout and bounded retry on transient errors.
 *
 * Used by every scoutkit client so flaky upstream APIs (twitterapi.io, Serper,
 * Exa, Apify, …) don't surface intermittent 502s/timeouts to the agent. The
 * caller's signal is combined with an `AbortSignal.timeout` so a hung request
 * is aborted but a user-initiated cancel is never retried.
 */
export async function resilientFetch(
  url: string,
  options?: ResilientFetchOptions,
): Promise<Response> {
  const {
    method,
    headers,
    body,
    signal,
    timeoutMs = 60_000,
    retries = 2,
  } = options ?? {};

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const signals: AbortSignal[] = [AbortSignal.timeout(timeoutMs)];
    if (signal) signals.push(signal);
    const combined = AbortSignal.any(signals);

    try {
      const response = await fetch(url, { method, headers, body, signal: combined, redirect: options?.redirect });

      if (TRANSIENT_STATUS.has(response.status) && attempt < retries) {
        await sleep(backoffMs(attempt, response), signal);
        continue;
      }
      return response;
    } catch (err) {
      // Never retry a caller-initiated cancellation.
      if (signal?.aborted) throw err;
      lastErr = err;
      if (attempt < retries) {
        await sleep(backoffMs(attempt), signal);
        continue;
      }
      throw err;
    }
  }

  throw lastErr ?? new Error("resilientFetch: exhausted retries");
}

/** Exponential backoff (2s, 4s, …), honouring `Retry-After` when present. */
function backoffMs(attempt: number, response?: Response): number {
  if (response) {
    const retryAfter = Number(response.headers.get("retry-after"));
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
      return Math.min(30_000, retryAfter * 1000);
    }
  }
  return Math.min(30_000, 2 ** attempt * 2000);
}
