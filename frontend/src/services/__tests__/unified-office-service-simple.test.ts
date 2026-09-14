// ABOUTME: Simplified unit tests for UnifiedOfficeService
// ABOUTME: Basic tests covering core functionality

import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnifiedOfficeService } from "../unified-office-service.js";

// Mock the dependencies
vi.mock("../adapters/windows-com-adapter.js");
vi.mock("../adapters/office-js-adapter.js");
vi.mock("../adapters/browser-adapter.js");
vi.mock("../event-manager.js");
vi.mock("../../components/ui/Toast.js", () => ({
  showToast: vi.fn(),
}));

describe("UnifiedOfficeService - Simplified Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset singletons
    (UnifiedOfficeService as any).instance = undefined;
    (UnifiedOfficeService as any)._globalInstance = undefined;
  });

  describe("Singleton Pattern", () => {
    it("should return the same instance on multiple calls", () => {
      const instance1 = UnifiedOfficeService.getInstance();
      const instance2 = UnifiedOfficeService.getInstance();

      expect(instance1).toBe(instance2);
    });
  });

  describe("Static Methods Without Initialization", () => {
    it("should return default capabilities when not initialized", () => {
      const capabilities = UnifiedOfficeService.getCapabilities();

      expect(capabilities).toEqual({
        hasOfficeIntegration: false,
        comAddIn: false,
        officeJs: false,
        hasFormattingSupport: false,
        hasTableSupport: false,
        hasSelectionSupport: false,
      });
    });

    it("should return false for isAvailable when not initialized", () => {
      expect(UnifiedOfficeService.isAvailable()).toBe(false);
    });

    it("should return browser platform when not initialized", () => {
      expect(UnifiedOfficeService.getPlatform()).toBe("browser");
    });

    it("should return browser badge when not initialized", () => {
      expect(UnifiedOfficeService.showCapabilityBadge()).toBe(
        "🌐 Browser (Limited Features)",
      );
    });

    it("should throw error for getTableContext when not initialized", async () => {
      await expect(UnifiedOfficeService.getTableContext()).rejects.toThrow(
        "Service not initialized",
      );
    });

    it("should throw error for getSlideText when not initialized", async () => {
      await expect(UnifiedOfficeService.getSlideText()).rejects.toThrow(
        "Service not initialized",
      );
    });
  });

  describe("Event Management", () => {
    it("should have event listener methods", () => {
      expect(typeof UnifiedOfficeService.addEventListener).toBe("function");
      expect(typeof UnifiedOfficeService.removeEventListener).toBe("function");
    });
  });

  describe("COM Testing", () => {
    it("should handle COM connection test when not using COM", async () => {
      const result = await UnifiedOfficeService.testCOMConnection();

      expect(result.success).toBe(false);
      expect(result.reason).toContain("not initialized");
    });
  });

  describe("Formatting Support", () => {
    it("should return false for formatting support when not initialized", () => {
      expect(UnifiedOfficeService.hasFormattingSupport()).toBe(false);
    });
  });
});
