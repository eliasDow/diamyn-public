import { OperationTracker } from "./operation-tracker.js";
// ABOUTME: Event management system for Office service operations
// ABOUTME: Handles COM events and simple toast-based loading feedback

import { showToast } from "../components/ui/Toast.js";
import { OFFICE_CONFIG } from "../config/office.js";
import { COMEventData } from "../types/office.js";

export class EventManager {
  private static instance: EventManager;
  private eventCallbacks: Map<string, Function[]> = new Map();
  private generalEventListener: ((event: any) => void) | null = null;

  private readonly operations = new OperationTracker((state) =>
    this.emit("loading-state-changed", state),
  );

  startLoading(
    id: string,
    operation: string,
    category: string,
    message?: string,
  ): void {
    this.operations.start(id, operation, category, message);
  }

  updateLoadingProgress(id: string, progress: number, message?: string): void {
    this.operations.update(id, progress, message);
  }

  endLoading(id: string, success: boolean, error?: string): void {
    this.operations.end(id, success, error);
  }

  isLoading(id?: string): boolean {
    return this.operations.isLoading(id);
  }
  getLoadingState(id: string) {
    return this.operations.get(id);
  }

  private constructor() {}

  static getInstance(): EventManager {
    if (!EventManager.instance) {
      EventManager.instance = new EventManager();
    }
    return EventManager.instance;
  }

  // === SIMPLE LOADING FEEDBACK ===

  showOperationToast(
    operation: string,
    type: "info" | "success" | "error" = "info",
  ): void {
    showToast(operation, type);
  }

  showCompletionToast(
    operation: string,
    success: boolean = true,
    error?: string,
  ): void {
    if (success) {
      showToast(`Completed ${operation}`, "success");
    } else {
      showToast(error || `Failed ${operation}`, "error");
    }
  }

  // === GENERAL EVENT SYSTEM ===

  addEventListener(eventType: string, callback: Function): void {
    if (!this.eventCallbacks.has(eventType)) {
      this.eventCallbacks.set(eventType, []);
    }
    this.eventCallbacks.get(eventType)?.push(callback);
  }

  removeEventListener(eventType: string, callback: Function): void {
    if (this.eventCallbacks.has(eventType)) {
      const callbacks = this.eventCallbacks.get(eventType);
      const index = callbacks?.indexOf(callback) ?? -1;
      if (index > -1 && callbacks) {
        callbacks.splice(index, 1);
      }
    }
  }

  emit(eventType: string, data?: any): void {
    // Trigger specific event callbacks
    if (this.eventCallbacks.has(eventType)) {
      const callbacks = this.eventCallbacks.get(eventType);
      callbacks?.forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error(`❌ Error in event callback for ${eventType}:`, error);
        }
      });
    }

    // Also trigger 'all' callbacks for any event
    if (this.eventCallbacks.has("all")) {
      const allCallbacks = this.eventCallbacks.get("all");
      allCallbacks?.forEach((callback) => {
        try {
          callback(eventType, data);
        } catch (error) {
          console.error(`❌ Error in 'all' event callback:`, error);
        }
      });
    }
  }

  // === COM EVENT HANDLING ===

  setupCOMEventListener(): void {
    if (typeof window.chrome?.webview === "undefined") {
      return;
    }

    // Remove existing listener if present
    if (this.generalEventListener) {
      window.chrome?.webview?.removeEventListener(
        "message",
        this.generalEventListener,
      );
    }

    this.generalEventListener = (event) => {
      try {
        // Handle different message formats
        let messageData = event.data;
        if (typeof event.data === "string") {
          try {
            messageData = JSON.parse(event.data);
          } catch (e) {
            console.warn("📨 Failed to parse event data as JSON:", e);
            return;
          }
        }

        // Skip if this is a response to a sendCOMMessage request
        const responseTypes = [
          "SELECTED_CONTENT",
          "TABLES_DETECTED",
          "INSERTED_AT_SELECTION",
          "TABLE_UPDATED",
          "TEXT_SHAPE_UPDATED",
          "PRESENTATION_INFO",
          "ERROR",
        ];
        if (responseTypes.includes(messageData.type)) {
          return;
        }

        // Handle actual events
        this.handleCOMEvent(messageData);
      } catch (error) {
        console.error("📨 Error processing COM event:", error);
      }
    };

    window.chrome?.webview?.addEventListener(
      "message",
      this.generalEventListener,
    );
  }

  private handleCOMEvent(messageData: COMEventData): void {
    const { type, data } = messageData;

    // Emit the COM event through the general event system
    this.emit("com-event", { type, data });
    this.emit(`com-${type.toLowerCase()}`, data);

    // Handle specific COM events
    switch (type) {
      case "SELECTION_CHANGED":
        this.emit("selection-changed", data);
        break;
      case "SLIDE_CHANGED":
        this.emit("slide-changed", data);
        break;
      case "PRESENTATION_OPENED":
        this.emit("presentation-opened", data);
        break;
      case "PRESENTATION_CLOSED":
        this.emit("presentation-closed", data);
        break;
      case "TABLE_INSERTED":
        this.emit("table-inserted", data);
        break;
      case "TABLE_DELETED":
        this.emit("table-deleted", data);
        break;
      case "SHAPE_ADDED":
        this.emit("shape-added", data);
        break;
      case "SHAPE_DELETED":
        this.emit("shape-deleted", data);
        break;
      default:
        this.emit("unknown-com-event", { type, data });
    }
  }

  removeAllEventListeners(): void {
    this.eventCallbacks.clear();
    if (this.generalEventListener) {
      window.chrome?.webview?.removeEventListener(
        "message",
        this.generalEventListener,
      );
      this.generalEventListener = null;
    }
  }

  // === UTILITY METHODS ===

  debounce<T extends (...args: any[]) => void>(
    func: T,
    delay: number = OFFICE_CONFIG.EVENT_DEBOUNCE_DELAY,
  ): T {
    let timeoutId: NodeJS.Timeout;
    return ((...args: any[]) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => func.apply(this, args), delay);
    }) as T;
  }
}
