/** Decode bounded SSE frames independently of network chunk boundaries. */
export async function* readServerEvents(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<unknown> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const cancel = () => {
    void reader.cancel(signal?.reason).catch(() => undefined);
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      if (signal?.aborted)
        throw signal.reason ?? new DOMException("Cancelled", "AbortError");
      const { done, value } = await reader.read();
      if (signal?.aborted)
        throw signal.reason ?? new DOMException("Cancelled", "AbortError");
      buffer += decoder.decode(value, { stream: !done });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index);
        if (frame.length > 2_000_000)
          throw new Error("Progress event exceeds size limit");
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n");
        if (data) yield JSON.parse(data) as unknown;
      }
      if (buffer.length > 2_000_000)
        throw new Error("Progress event exceeds size limit");
      if (done) {
        if (buffer.trim()) throw new Error("Incomplete progress event");
        return;
      }
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
