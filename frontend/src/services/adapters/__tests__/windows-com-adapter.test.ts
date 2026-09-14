import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WindowsCOMAdapter } from "../windows-com-adapter.js";

vi.mock("../../../components/ui/Toast.js", () => ({ showToast: vi.fn() }));
vi.mock("../../presentation-context.js", () => ({
  getPresentationContext: () => ({ setPresentationContext: vi.fn() }),
}));

const request = vi.fn();
let adapter: WindowsCOMAdapter;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("chrome", {
    webview: {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      postMessage: vi.fn(),
    },
  });
  adapter = new WindowsCOMAdapter({ request });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Windows PowerPoint adapter", () => {
  it("detects an available host and initializes its presentation context", async () => {
    request.mockResolvedValue({ success: true, name: "Fixture deck" });
    expect(adapter.isAvailable()).toBe(true);
    expect(await adapter.initialize()).toBe(true);
    expect(request).toHaveBeenCalledWith("GET_PRESENTATION_INFO", {});
  });

  it("returns a failed connection result when the bridge rejects", async () => {
    request.mockRejectedValue(new Error("Host disconnected"));
    expect(await adapter.testConnection()).toMatchObject({
      success: false,
      error: "Host disconnected",
    });
    expect(await adapter.initialize()).toBe(false);
  });

  it("inserts text with an explicit formatting policy", async () => {
    request.mockResolvedValue({
      success: true,
      message: "Inserted",
      formattingApplied: true,
    });
    expect(await adapter.insertText("Revenue grew", true)).toMatchObject({
      success: true,
      formattingApplied: true,
      platform: "windows-com",
    });
    expect(request).toHaveBeenCalledWith(
      "INSERT_AT_SELECTION",
      expect.objectContaining({
        content: "Revenue grew",
        contentType: "text",
        preserveFormatting: true,
      }),
    );
  });

  it("addresses a text edit by both shape and slide", async () => {
    request.mockResolvedValue({ success: true });
    expect(
      (await adapter.updateTextShape(12, "New quarter", true, "replace", 45, 3))
        .success,
    ).toBe(true);
    expect(request).toHaveBeenCalledWith(
      "UPDATE_TEXT_SHAPE",
      expect.objectContaining({
        targetShapeId: 12,
        slideId: 45,
        slideIndex: 3,
        textContent: "New quarter",
      }),
    );
  });

  it("returns operation failure when insertion fails", async () => {
    request.mockRejectedValue(new Error("Read-only document"));
    expect(await adapter.insertText("Text")).toMatchObject({
      success: false,
      error: "Read-only document",
    });
  });

  it("returns slide text and preserves the host-provided shape metadata", async () => {
    request.mockResolvedValue([{ shapeId: 1, text: "Quarterly results" }]);
    expect(await adapter.getSlideText()).toMatchObject({
      source: "windows-com",
      hasText: true,
      shapes: [{ shapeId: 1, text: "Quarterly results" }],
    });
  });

  it("returns null when the host supplies no slide text", async () => {
    request.mockResolvedValue(null);
    expect(await adapter.getSlideText()).toBeNull();
  });

  it("normalizes selected shapes into a consistent selection envelope", async () => {
    request.mockResolvedValue({
      slideMetadata: { slideId: 45, slideIndex: 3, title: "Results" },
      shapes: [{ shapeId: 12, shapeType: "text", content: "Revenue" }],
    });
    expect(await adapter.getSelectedContent()).toMatchObject({
      type: "SELECTED_CONTENT",
      data: {
        slideMetadata: { slideId: 45 },
        shapes: [{ shapeId: 12, shapeType: "text", content: "Revenue" }],
      },
    });
  });

  it("reports an unavailable selection as a failure envelope", async () => {
    request.mockRejectedValue(new Error("No selection"));
    expect(await adapter.getSelectedContent()).toEqual({
      type: "SELECTED_CONTENT",
      data: { success: false, message: "No selection" },
    });
  });

  it("updates chart data through its public adapter contract", async () => {
    request.mockResolvedValue({ success: true, message: "Chart updated" });
    const data = {
      shapeId: 12,
      worksheetData: [
        ["Category", "Value"],
        ["Q1", "100"],
      ],
      series: [],
    };
    expect((await adapter.updateChart(data)).success).toBe(true);
    expect(request).toHaveBeenCalledWith("INSERT_CHART_DATA", data);
  });
});
