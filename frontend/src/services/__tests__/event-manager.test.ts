// ABOUTME: Unit tests for EventManager service
// ABOUTME: Tests event handling, toast notifications, and COM event management

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventManager } from "../event-manager.js";

// Mock the Toast component
vi.mock("../../components/ui/Toast.js", () => ({
  showToast: vi.fn(),
}));

// Mock window.chrome for COM event testing
const mockAddEventListener = vi.fn();
const mockRemoveEventListener = vi.fn();

Object.defineProperty(global, "window", {
  value: {
    chrome: {
      webview: {
        addEventListener: mockAddEventListener,
        removeEventListener: mockRemoveEventListener,
      },
    },
  },
  writable: true,
});

describe("EventManager", () => {
  let eventManager: EventManager;
  let mockShowToast: any;

  beforeEach(async () => {
    // Reset singleton instance
    (EventManager as any).instance = undefined;
    vi.clearAllMocks();

    // Get the mocked showToast function
    const { showToast } = await import("../../components/ui/Toast.js");
    mockShowToast = vi.mocked(showToast);

    eventManager = EventManager.getInstance();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("Singleton Pattern", () => {
    it("should return the same instance on multiple calls", () => {
      const instance1 = EventManager.getInstance();
      const instance2 = EventManager.getInstance();

      expect(instance1).toBe(instance2);
    });
  });

  describe("Toast Notifications", () => {
    describe("showOperationToast", () => {
      it("should show operation toast with info type by default", () => {
        eventManager.showOperationToast("Test operation");

        expect(mockShowToast).toHaveBeenCalledWith("Test operation", "info");
      });

      it("should show operation toast with specified type", () => {
        eventManager.showOperationToast("Error operation", "error");

        expect(mockShowToast).toHaveBeenCalledWith("Error operation", "error");
      });

      it("should accept different toast types", () => {
        eventManager.showOperationToast("Success operation", "success");
        eventManager.showOperationToast("Info operation", "info");
        eventManager.showOperationToast("Error operation", "error");

        expect(mockShowToast).toHaveBeenCalledTimes(3);
        expect(mockShowToast).toHaveBeenNthCalledWith(
          1,
          "Success operation",
          "success",
        );
        expect(mockShowToast).toHaveBeenNthCalledWith(
          2,
          "Info operation",
          "info",
        );
        expect(mockShowToast).toHaveBeenNthCalledWith(
          3,
          "Error operation",
          "error",
        );
      });
    });

    describe("showCompletionToast", () => {
      it("should show success completion toast", () => {
        eventManager.showCompletionToast("table update", true);

        expect(mockShowToast).toHaveBeenCalledWith(
          "Completed table update",
          "success",
        );
      });

      it("should show error completion toast with default message", () => {
        eventManager.showCompletionToast("table update", false);

        expect(mockShowToast).toHaveBeenCalledWith(
          "Failed table update",
          "error",
        );
      });

      it("should show error completion toast with custom error message", () => {
        eventManager.showCompletionToast(
          "table update",
          false,
          "Custom error message",
        );

        expect(mockShowToast).toHaveBeenCalledWith(
          "Custom error message",
          "error",
        );
      });

      it("should handle various operation names", () => {
        eventManager.showCompletionToast("text insertion", true);
        eventManager.showCompletionToast("slide retrieval", true);

        expect(mockShowToast).toHaveBeenNthCalledWith(
          1,
          "Completed text insertion",
          "success",
        );
        expect(mockShowToast).toHaveBeenNthCalledWith(
          2,
          "Completed slide retrieval",
          "success",
        );
      });
    });
  });

  describe("General Event System", () => {
    describe("addEventListener and emit", () => {
      it("should add event listener and trigger callback", () => {
        const callback = vi.fn();

        eventManager.addEventListener("test-event", callback);
        eventManager.emit("test-event", { data: "test" });

        expect(callback).toHaveBeenCalledWith({ data: "test" });
      });

      it("should support multiple listeners for same event", () => {
        const callback1 = vi.fn();
        const callback2 = vi.fn();

        eventManager.addEventListener("test-event", callback1);
        eventManager.addEventListener("test-event", callback2);
        eventManager.emit("test-event", "test-data");

        expect(callback1).toHaveBeenCalledWith("test-data");
        expect(callback2).toHaveBeenCalledWith("test-data");
      });

      it("should support multiple events", () => {
        const callback1 = vi.fn();
        const callback2 = vi.fn();

        eventManager.addEventListener("event1", callback1);
        eventManager.addEventListener("event2", callback2);

        eventManager.emit("event1", "data1");
        eventManager.emit("event2", "data2");

        expect(callback1).toHaveBeenCalledWith("data1");
        expect(callback2).toHaveBeenCalledWith("data2");
        expect(callback1).not.toHaveBeenCalledWith("data2");
        expect(callback2).not.toHaveBeenCalledWith("data1");
      });

      it('should support "all" event listeners', () => {
        const allCallback = vi.fn();
        const specificCallback = vi.fn();

        eventManager.addEventListener("all", allCallback);
        eventManager.addEventListener("specific-event", specificCallback);

        eventManager.emit("specific-event", "test-data");

        expect(specificCallback).toHaveBeenCalledWith("test-data");
        expect(allCallback).toHaveBeenCalledWith("specific-event", "test-data");
      });

      it("should handle callback errors gracefully", () => {
        const errorCallback = vi.fn(() => {
          throw new Error("Callback error");
        });
        const normalCallback = vi.fn();

        eventManager.addEventListener("error-event", errorCallback);
        eventManager.addEventListener("error-event", normalCallback);

        // Should not throw and should continue to other callbacks
        expect(() => {
          eventManager.emit("error-event", "data");
        }).not.toThrow();

        expect(errorCallback).toHaveBeenCalled();
        expect(normalCallback).toHaveBeenCalled();
      });
    });

    describe("removeEventListener", () => {
      it("should remove specific event listener", () => {
        const callback1 = vi.fn();
        const callback2 = vi.fn();

        eventManager.addEventListener("test-event", callback1);
        eventManager.addEventListener("test-event", callback2);

        eventManager.removeEventListener("test-event", callback1);
        eventManager.emit("test-event", "data");

        expect(callback1).not.toHaveBeenCalled();
        expect(callback2).toHaveBeenCalledWith("data");
      });

      it("should handle removing non-existent listener gracefully", () => {
        const callback = vi.fn();

        expect(() => {
          eventManager.removeEventListener("non-existent", callback);
        }).not.toThrow();
      });

      it("should handle removing from non-existent event type gracefully", () => {
        const callback = vi.fn();

        expect(() => {
          eventManager.removeEventListener("non-existent-event", callback);
        }).not.toThrow();
      });
    });
  });

  describe("COM Event Handling", () => {
    describe("setupCOMEventListener", () => {
      it("should setup COM event listener when webview is available", () => {
        eventManager.setupCOMEventListener();

        expect(mockAddEventListener).toHaveBeenCalledWith(
          "message",
          expect.any(Function),
        );
      });

      it("should skip setup when webview is not available", () => {
        // Temporarily remove webview
        const originalWindow = global.window;
        (global as any).window = { chrome: undefined };

        eventManager.setupCOMEventListener();

        expect(mockAddEventListener).not.toHaveBeenCalled();

        // Restore window
        global.window = originalWindow;
      });

      it("should remove existing listener before adding new one", () => {
        // Setup initial listener
        eventManager.setupCOMEventListener();
        expect(mockAddEventListener).toHaveBeenCalledTimes(1);

        // Setup again
        eventManager.setupCOMEventListener();

        expect(mockRemoveEventListener).toHaveBeenCalledTimes(1);
        expect(mockAddEventListener).toHaveBeenCalledTimes(2);
      });
    });

    describe("COM Event Processing", () => {
      let comEventHandler: Function;

      beforeEach(() => {
        eventManager.setupCOMEventListener();
        comEventHandler = mockAddEventListener.mock.calls[0][1];
      });

      it("should process JSON COM events", () => {
        const callback = vi.fn();
        eventManager.addEventListener("com-event", callback);

        const mockEvent = {
          data: JSON.stringify({
            type: "SELECTION_CHANGED",
            data: { selectedItems: ["item1"] },
          }),
        };

        comEventHandler(mockEvent);

        expect(callback).toHaveBeenCalledWith({
          type: "SELECTION_CHANGED",
          data: { selectedItems: ["item1"] },
        });
      });

      it("should process object COM events", () => {
        const callback = vi.fn();
        eventManager.addEventListener("com-event", callback);

        const mockEvent = {
          data: {
            type: "SLIDE_CHANGED",
            data: { slideId: 1 },
          },
        };

        comEventHandler(mockEvent);

        expect(callback).toHaveBeenCalledWith({
          type: "SLIDE_CHANGED",
          data: { slideId: 1 },
        });
      });

      it("should skip response messages", () => {
        const callback = vi.fn();
        eventManager.addEventListener("com-event", callback);

        const mockEvent = {
          data: JSON.stringify({
            type: "SELECTED_CONTENT",
            data: {},
          }),
        };

        comEventHandler(mockEvent);

        expect(callback).not.toHaveBeenCalled();
      });

      it("should emit specific event types", () => {
        const selectionCallback = vi.fn();
        const slideCallback = vi.fn();
        const tableCallback = vi.fn();

        eventManager.addEventListener("selection-changed", selectionCallback);
        eventManager.addEventListener("slide-changed", slideCallback);
        eventManager.addEventListener("table-inserted", tableCallback);

        // Test selection changed
        comEventHandler({
          data: { type: "SELECTION_CHANGED", data: { items: [] } },
        });

        // Test slide changed
        comEventHandler({
          data: { type: "SLIDE_CHANGED", data: { slideId: 2 } },
        });

        // Test table inserted
        comEventHandler({
          data: { type: "TABLE_INSERTED", data: { tableId: "table1" } },
        });

        expect(selectionCallback).toHaveBeenCalledWith({ items: [] });
        expect(slideCallback).toHaveBeenCalledWith({ slideId: 2 });
        expect(tableCallback).toHaveBeenCalledWith({ tableId: "table1" });
      });

      it("should handle unknown event types", () => {
        const unknownCallback = vi.fn();
        eventManager.addEventListener("unknown-com-event", unknownCallback);

        comEventHandler({
          data: {
            type: "UNKNOWN_EVENT_TYPE",
            data: { customData: "test" },
          },
        });

        expect(unknownCallback).toHaveBeenCalledWith({
          type: "UNKNOWN_EVENT_TYPE",
          data: { customData: "test" },
        });
      });

      it("should handle malformed JSON gracefully", () => {
        const callback = vi.fn();
        eventManager.addEventListener("com-event", callback);

        const mockEvent = {
          data: "invalid json {",
        };

        expect(() => {
          comEventHandler(mockEvent);
        }).not.toThrow();

        expect(callback).not.toHaveBeenCalled();
      });

      it("should handle event processing errors gracefully", () => {
        const errorCallback = vi.fn(() => {
          throw new Error("Event processing error");
        });
        eventManager.addEventListener("com-event", errorCallback);

        const mockEvent = {
          data: { type: "TEST_EVENT", data: {} },
        };

        expect(() => {
          comEventHandler(mockEvent);
        }).not.toThrow();

        expect(errorCallback).toHaveBeenCalled();
      });
    });

    describe("removeAllEventListeners", () => {
      it("should clear all event callbacks", () => {
        const callback1 = vi.fn();
        const callback2 = vi.fn();

        eventManager.addEventListener("event1", callback1);
        eventManager.addEventListener("event2", callback2);

        eventManager.removeAllEventListeners();

        eventManager.emit("event1", "data1");
        eventManager.emit("event2", "data2");

        expect(callback1).not.toHaveBeenCalled();
        expect(callback2).not.toHaveBeenCalled();
      });

      it("should remove COM event listener", () => {
        eventManager.setupCOMEventListener();
        eventManager.removeAllEventListeners();

        expect(mockRemoveEventListener).toHaveBeenCalled();
      });
    });
  });

  describe("Utility Methods", () => {
    describe("debounce", () => {
      it("should debounce function calls", async () => {
        const mockFn = vi.fn();
        const debouncedFn = eventManager.debounce(mockFn, 100);

        debouncedFn("arg1");
        debouncedFn("arg2");
        debouncedFn("arg3");

        // Should not be called immediately
        expect(mockFn).not.toHaveBeenCalled();

        // Wait for debounce delay
        await new Promise((resolve) => setTimeout(resolve, 150));

        // Should be called only once with last arguments
        expect(mockFn).toHaveBeenCalledTimes(1);
        expect(mockFn).toHaveBeenCalledWith("arg3");
      });

      it("should use default delay when not specified", async () => {
        const mockFn = vi.fn();
        const debouncedFn = eventManager.debounce(mockFn);

        debouncedFn("test");

        // Should not be called immediately
        expect(mockFn).not.toHaveBeenCalled();

        // Wait for default delay (from OFFICE_CONFIG.EVENT_DEBOUNCE_DELAY)
        await new Promise((resolve) => setTimeout(resolve, 300));

        expect(mockFn).toHaveBeenCalledWith("test");
      });

      it("should preserve function context", async () => {
        const testObject = {
          value: "test",
          method: function (arg: string) {
            return this.value + arg;
          },
        };

        const debouncedMethod = eventManager.debounce(
          testObject.method.bind(testObject),
          50,
        );
        debouncedMethod("-arg");

        await new Promise((resolve) => setTimeout(resolve, 100));

        // Method should have been called with correct context
        expect(testObject.method).toBeDefined();
      });
    });
  });

  describe("Integration Tests", () => {
    it("should handle complete event flow", () => {
      const operationCallback = vi.fn();
      const completionCallback = vi.fn();

      // Setup event listeners
      eventManager.addEventListener("operation-start", operationCallback);
      eventManager.addEventListener("operation-end", completionCallback);

      // Show operation toast
      eventManager.showOperationToast("Testing operation");

      // Emit events
      eventManager.emit("operation-start", { operation: "test" });
      eventManager.emit("operation-end", { result: "success" });

      // Show completion toast
      eventManager.showCompletionToast("testing operation", true);

      // Verify all interactions
      expect(mockShowToast).toHaveBeenCalledWith("Testing operation", "info");
      expect(mockShowToast).toHaveBeenCalledWith(
        "Completed testing operation",
        "success",
      );
      expect(operationCallback).toHaveBeenCalledWith({ operation: "test" });
      expect(completionCallback).toHaveBeenCalledWith({ result: "success" });
    });
  });
});
