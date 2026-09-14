import { describe, expect, it, vi } from "vitest";
import { OperationTracker } from "../operation-tracker.js";

describe("Office operation tracking", () => {
  it("tracks concurrent operations independently and releases completed entries", () => {
    const onChange = vi.fn();
    const tracker = new OperationTracker(onChange);
    tracker.start("a", "Read table", "table");
    tracker.start("b", "Read slide", "slide");
    tracker.end("a", true);
    expect(tracker.isLoading("a")).toBe(false);
    expect(tracker.isLoading()).toBe(true);
    tracker.end("b", false, "Document closed");
    expect(tracker.isLoading()).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        operationId: "b",
        success: false,
        error: "Document closed",
      }),
    );
  });

  it("bounds progress and prevents callers from mutating internal state", () => {
    const tracker = new OperationTracker(() => {});
    tracker.start("a", "Read table", "table");
    tracker.update("a", 150);
    expect(tracker.get("a")?.progress).toBe(100);
    const snapshot = tracker.get("a")!;
    snapshot.progress = -1;
    expect(tracker.get("a")?.progress).toBe(100);
    tracker.update("missing", 50);
    expect(tracker.get("missing")).toBeNull();
  });
});
