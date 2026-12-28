/**
 * Runs `work` with a signal that is aborted after `ms`, or as soon as `outer` is: a connection
 * that stalls neither answers nor fails, so without a deadline a request waits for ever. `work`
 * gives the signal to its fetches, which then fail as they would with no network. (A controller
 * of its own rather than AbortSignal.any, which older browsers lack.)
 */
export async function withDeadline<T>(
  ms: number,
  outer: AbortSignal | undefined,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const stop = new AbortController();
  const abort = () => stop.abort();
  const timer = setTimeout(abort, ms);
  outer?.addEventListener("abort", abort, { once: true });
  if (outer?.aborted === true) abort();
  try {
    return await work(stop.signal);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", abort);
  }
}
