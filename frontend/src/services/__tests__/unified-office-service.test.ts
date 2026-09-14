import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformAdapter } from "../adapters/platform-adapter.js";
import { EventManager } from "../event-manager.js";
import { UnifiedOfficeService } from "../unified-office-service.js";

vi.mock("../../components/ui/Toast.js", () => ({ showToast: vi.fn() }));

function adapter(platformType: PlatformAdapter["platformType"] = "browser") {
  return {
    platformType,
    isAvailable: vi.fn(() => true),
    initialize: vi.fn(async () => true),
    getTableContext: vi.fn(async () => null),
    getSlideText: vi.fn(async () => null),
    insertTable: vi.fn(async () => ({ success: true, message: "Inserted" })),
    updateTable: vi.fn(async () => ({ success: true, message: "Updated" })),
    insertText: vi.fn(async () => ({ success: true, message: "Inserted" })),
    updateTextShape: vi.fn(async () => ({ success: true, message: "Updated" })),
    getSelectedContent: vi.fn(async () => ({
      type: "SELECTED_CONTENT" as const,
      data: { success: false as const, message: "No selection" },
    })),
    getPresentationInfo: vi.fn(async () => ({ name: "Fixture" })),
    hasFormattingSupport: vi.fn(() => platformType === "windows-com"),
    captureFormattingContext: vi.fn(async () => null),
    generateConversationTitle: vi.fn(async () => "Fixture deck"),
    testConnection: vi.fn(async () => ({ success: true })),
    cleanup: vi.fn(),
  } satisfies PlatformAdapter;
}

beforeEach(() => {
  EventManager.getInstance().removeAllEventListeners();
});

describe("Office service", () => {
  it("selects the first available adapter that initializes successfully", async () => {
    const unavailable = adapter("windows-com");
    unavailable.isAvailable.mockReturnValue(false);
    const failing = adapter("office-js");
    failing.initialize.mockRejectedValue(new Error("Unavailable"));
    const fallback = adapter();
    const service = new UnifiedOfficeService([unavailable, failing, fallback]);
    expect(await service.initialize()).toBe(true);
    expect(unavailable.initialize).not.toHaveBeenCalled();
    expect(service.getPlatform()).toBe("browser");
    expect(service.isAvailable()).toBe(true);
  });

  it("shares initialization across concurrent callers", async () => {
    const host = adapter("windows-com");
    const service = new UnifiedOfficeService([host]);
    const first = service.initialize();
    expect(service.initialize()).toBe(first);
    await first;
    expect(host.initialize).toHaveBeenCalledOnce();
  });

  it("reports failure when no host initializes", async () => {
    const host = adapter();
    host.initialize.mockResolvedValue(false);
    const service = new UnifiedOfficeService([host]);
    expect(await service.initialize()).toBe(false);
    expect(service.isAvailable()).toBe(false);
  });

  it("requires initialization before document operations", async () => {
    const service = new UnifiedOfficeService([]);
    await expect(service.getTableContext()).rejects.toThrow("not initialized");
    await expect(service.insertText("Hello")).rejects.toThrow(
      "not initialized",
    );
    expect((await service.testConnection()).success).toBe(false);
  });

  it("delegates to the selected host and preserves slide addressing", async () => {
    const host = adapter("windows-com");
    const service = new UnifiedOfficeService([host]);
    await service.initialize();
    await service.insertTable([["Revenue", "100"]], true, 12, 20, 3);
    expect(host.insertTable).toHaveBeenCalledWith(
      [["Revenue", "100"]],
      true,
      12,
      20,
      3,
    );
    await service.updateTextShape(12, "Updated", true, "replace", 20, 3);
    expect(host.updateTextShape).toHaveBeenCalledWith(
      12,
      "Updated",
      true,
      "replace",
      20,
      3,
    );
  });

  it("rejects empty and oversized inputs before calling the host", async () => {
    const host = adapter();
    const service = new UnifiedOfficeService([host]);
    await service.initialize();
    await expect(service.insertTable([])).rejects.toThrow("Invalid table");
    await expect(service.insertTable([Array(1001).fill("x")])).rejects.toThrow(
      "maximum size",
    );
    await expect(service.insertText("")).rejects.toThrow("Invalid text");
    await expect(service.updateTextShape(-1, "text")).rejects.toThrow(
      "Invalid shape",
    );
    expect(host.insertTable).not.toHaveBeenCalled();
  });

  it("propagates document failures instead of reporting success", async () => {
    const host = adapter();
    host.getTableContext.mockRejectedValue(new Error("Document closed"));
    const service = new UnifiedOfficeService([host]);
    await service.initialize();
    await expect(service.getTableContext()).rejects.toThrow("Document closed");
  });

  it("exposes only capabilities supported by the selected platform", async () => {
    const service = new UnifiedOfficeService([adapter("windows-com")]);
    await service.initialize();
    expect(service.getCapabilities()).toMatchObject({
      comAddIn: true,
      officeJs: false,
      hasFormattingSupport: true,
    });
    expect(service.hasFormattingSupport()).toBe(true);
  });

  it("rejects chart updates on hosts without chart support", async () => {
    const service = new UnifiedOfficeService([adapter()]);
    await service.initialize();
    await expect(service.updateChart({})).rejects.toThrow("Windows PowerPoint");
  });

  it("subscribes and unsubscribes without accessing adapter internals", () => {
    const service = new UnifiedOfficeService([]);
    const callback = vi.fn();
    service.addEventListener("selection", callback);
    EventManager.getInstance().emit("selection", { shapeId: 1 });
    service.removeEventListener("selection", callback);
    EventManager.getInstance().emit("selection", { shapeId: 2 });
    expect(callback).toHaveBeenCalledOnce();
  });

  it("releases the adapter and permits reinitialization after cleanup", async () => {
    const host = adapter();
    const service = new UnifiedOfficeService([host]);
    await service.initialize();
    service.cleanup();
    expect(host.cleanup).toHaveBeenCalledOnce();
    expect(service.isAvailable()).toBe(false);
    await service.initialize();
    expect(host.initialize).toHaveBeenCalledTimes(2);
  });
});
