/**
 * Runtime-agnostic sleep (Node, Bun, Deno, edge). Replaces `Bun.sleep`.
 *
 * Rejects with an `Aborted` error if the optional signal fires, so callers can
 * cancel an in-flight backoff without waiting it out.
 */
export function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new Error("Aborted"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
