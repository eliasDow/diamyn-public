import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiCore } from "./core.js";
import { streamProposal } from "./tag-chat.js";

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
const request = {
  presentation_id: "deck",
  source_mode: "search" as const,
  user_text: "Update revenue",
  tags: [],
  linked_files: [],
};
afterEach(() => vi.restoreAllMocks());

describe("tag chat streaming contract", () => {
  it("posts the workspace and linked sources together as JSON", async () => {
    const send = vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([
        {
          stage: "complete",
          result: { updated_tags: [], text_refinements: [] },
        },
      ]),
    );
    const data = {
      ...request,
      linked_files: [{ id: "file", name: "q1.csv", gcsUrl: "/ref/file" }],
    };
    await streamProposal(data, () => {});
    const [url, options] = send.mock.calls[0];
    expect(url).toMatch(/\/tag-chat\/stream$/);
    expect(options?.method).toBe("POST");
    expect(options?.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(options?.body))).toEqual(data);
  });
  it("cancels a stalled reader when the proposal times out", async () => {
    const cancel = vi.fn();
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      new Response(new ReadableStream({ cancel })),
    );
    await expect(
      streamProposal(request, () => {}, { timeoutMs: 10 }),
    ).rejects.toThrow("Proposal timed out");
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("returns only a valid job-level result", async () => {
    const result = { updated_tags: [], text_refinements: [] };
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([
        { stage: "operation_complete" },
        { stage: "complete", result },
      ]),
    );
    const progress = vi.fn();
    await expect(streamProposal(request, progress)).resolves.toEqual(result);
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
    await expect(streamProposal(request, () => {})).rejects.toThrow();
  });
  it("does not swallow consumer errors as JSON parsing failures", async () => {
    vi.spyOn(ApiCore, "authenticatedFetch").mockResolvedValue(
      response([{ stage: "starting" }]),
    );
    await expect(
      streamProposal(request, () => {
        throw new Error("Consumer failed");
      }),
    ).rejects.toThrow("Consumer failed");
  });
});
