import { describe, expect, it } from "vitest";
import { readServerEvents } from "./sse.js";

function stream(chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks)
        controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
}
async function collect(chunks: string[]) {
  const events = [];
  for await (const event of readServerEvents(stream(chunks)))
    events.push(event);
  return events;
}

describe("SSE decoding", () => {
  it("handles split frames, CRLF, comments, and multiline data", async () => {
    expect(
      await collect([
        ': heartbeat\r\n\r\ndata: {"stage":\r',
        '\ndata: "starting"}\r\n\r',
        '\ndata:{"stage":"complete"}\n\n',
      ]),
    ).toEqual([{ stage: "starting" }, { stage: "complete" }]);
  });
  it("rejects malformed JSON and incomplete final events", async () => {
    await expect(collect(["data: {oops}\n\n"])).rejects.toThrow();
    await expect(collect(['data: {"stage":"complete"}'])).rejects.toThrow(
      "Incomplete",
    );
  });
  it("limits unterminated events", async () => {
    await expect(collect(["data: " + "x".repeat(2_000_001)])).rejects.toThrow(
      "size limit",
    );
  });
  it("cancels a stalled reader when the caller aborts", async () => {
    const controller = new AbortController();
    const iterator = readServerEvents(new ReadableStream(), controller.signal);
    const pending = iterator.next();
    controller.abort(new Error("User cancelled"));
    await expect(pending).rejects.toThrow("User cancelled");
  });
  it("closes the source when the consumer stops after a terminal event", async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('data: {"stage":"complete"}\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const _event of readServerEvents(source)) break;
    expect(cancelled).toBe(true);
  });
});
