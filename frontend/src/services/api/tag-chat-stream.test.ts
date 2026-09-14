import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiCore } from "./core.js";
import { TagChatApi } from "./tag-chat.js";

function response(events: unknown[]) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const event of events) {
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`),
          );
        }
        controller.close();
      },
    }),
  );
}
const request = { user_text: "Update revenue", tags: [], linked_files: [] };
afterEach(() => vi.restoreAllMocks());

describe("tag chat streaming contract", () => {
  it("returns only a valid job-level result", async () => {
    const result = { updated_tags: [], text_refinements: [] };
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([
        { stage: "operation_complete" },
        { stage: "complete", result },
      ]),
    );
    const progress = vi.fn();
    await expect(
      TagChatApi.fetchTagChatWithProgress(request, progress),
    ).resolves.toEqual(result);
    expect(progress).toHaveBeenCalledTimes(2);
  });
  it.each([
    [{ stage: "complete", result: {} }],
    [{ stage: "starting" }],
    [{ stage: "error", error: "No supported evidence" }],
    [{ unexpected: true }],
  ])("rejects malformed, failed, or incomplete streams", async (event) => {
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([event]),
    );
    await expect(
      TagChatApi.fetchTagChatWithProgress(request, () => {}),
    ).rejects.toThrow();
  });
  it("does not swallow consumer errors as JSON parsing failures", async () => {
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([{ stage: "starting" }]),
    );
    await expect(
      TagChatApi.fetchTagChatWithProgress(request, () => {
        throw new Error("Consumer failed");
      }),
    ).rejects.toThrow("Consumer failed");
  });
});
