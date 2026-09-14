/** Transport concerns shared by authenticated and public API requests. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message = `HTTP ${status}`,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export async function requireSuccess(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body: unknown = await response.json().catch(() => null);
  const message =
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string"
      ? body.error
      : undefined;
  throw new HttpError(response.status, message);
}

/** Respect caller cancellation and release listeners/timers on every exit path. */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeout: number,
): Promise<Response> {
  const controller = new AbortController();
  const cancel = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) cancel();
  else options.signal?.addEventListener("abort", cancel, { once: true });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (timedOut)
      throw new Error(`Request timed out after ${timeout / 1000} seconds`);
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", cancel);
  }
}

export async function retry<T>(
  operation: () => Promise<T>,
  maxRetries: number,
  delayMs: number,
): Promise<T> {
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || delayMs < 0) {
    throw new RangeError("Retry count and delay must be non-negative.");
  }
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const cancelled = error instanceof Error && error.name === "AbortError";
      const clientError =
        error instanceof HttpError && error.status >= 400 && error.status < 500;
      if (cancelled || clientError || attempt >= maxRetries) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, delayMs * 2 ** attempt),
      );
    }
  }
}
