// ABOUTME: Office.js adapter implementation for Mac/Web PowerPoint integration
// ABOUTME: Handles Office.js-specific operations with loading state management

import { OFFICE_CONFIG } from "../../config/office.js";
import {
  InsertionResult,
  PlatformType,
  SlideTextResult,
  TableContext,
} from "../../types/office.js";
import { TableDataNormalizer } from "../../utils/table-data-normalizer.js";
import { EventManager } from "../event-manager.js";
import { PlatformAdapter } from "./platform-adapter.js";

export class OfficeJSAdapter implements PlatformAdapter {
  readonly platformType: PlatformType = "office-js";
  private eventManager: EventManager;

  constructor() {
    this.eventManager = EventManager.getInstance();
  }

  async initialize(): Promise<boolean> {
    if (
      typeof window.Office !== "undefined" &&
      typeof window.Office.onReady !== "undefined"
    ) {
      try {
        const officeReady = await new Promise<boolean>((resolve) => {
          window.Office.onReady(() => {
            resolve(true);
          });
          // Timeout after configured time
          setTimeout(() => resolve(false), OFFICE_CONFIG.OFFICE_READY_TIMEOUT);
        });

        if (officeReady) {
          return true;
        }
      } catch (error) {}
    }

    return false;
  }

  isAvailable(): boolean {
    return (
      typeof window.Office !== "undefined" &&
      typeof window.Office.onReady !== "undefined"
    );
  }

  async getTableContext(): Promise<TableContext | null> {
    const operationId = `get-table-context-officejs-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Getting table context",
        "table",
        "Reading table data via Office.js...",
      );

      const result = await new Promise<TableContext | null>((resolve) => {
        window.Office.context.document.getSelectedDataAsync(
          window.Office.CoercionType.Table,
          (result: any) => {
            this.eventManager.updateLoadingProgress(
              operationId,
              70,
              "Processing table data...",
            );

            if (
              result.status === window.Office.AsyncResultStatus.Succeeded &&
              Array.isArray(result.value)
            ) {
              const cleaned = result.value.map((row: any[]) =>
                row.map((cell: any) => (cell || "").replace(/\r/g, "").trim()),
              );
              const llmData = TableDataNormalizer.convertToInlineFormatting({
                data: cleaned,
                formatting: [],
              });

              const tableContext: TableContext = {
                data: cleaned,
                llmData: llmData,
                source: "office-js",
                hasFormatting: false,
              };

              resolve(tableContext);
            } else {
              // Fallback to text
              this.eventManager.updateLoadingProgress(
                operationId,
                80,
                "Falling back to text selection...",
              );

              window.Office.context.document.getSelectedDataAsync(
                window.Office.CoercionType.Text,
                (textResult: any) => {
                  if (
                    textResult.status ===
                    window.Office.AsyncResultStatus.Succeeded
                  ) {
                    const text = textResult.value || "";
                    const rows = text
                      .split("\n")
                      .map((row: string) =>
                        row.split("\t").map((cell: string) => cell.trim()),
                      );
                    const llmData =
                      TableDataNormalizer.convertToInlineFormatting({
                        data: rows,
                        formatting: [],
                      });

                    const tableContext: TableContext = {
                      data: rows,
                      llmData: llmData,
                      selection: text,
                      source: "office-js",
                      hasFormatting: false,
                    };

                    resolve(tableContext);
                  } else {
                    resolve(null);
                  }
                },
              );
            }
          },
        );
      });

      this.eventManager.endLoading(operationId, result !== null);
      return result;
    } catch (error) {
      console.error("Office.js table context failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return null;
    }
  }

  async getSlideText(): Promise<SlideTextResult | null> {
    const operationId = `get-slide-text-officejs-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Getting slide text",
        "slide",
        "Office.js slide text extraction not implemented",
      );

      // Office.js implementation would go here
      // For now, return null as this feature isn't implemented
      console.warn("Office.js slide text extraction not implemented");

      this.eventManager.endLoading(
        operationId,
        false,
        "Feature not implemented for Office.js",
      );
      return null;
    } catch (error) {
      console.error("Office.js slide text failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return null;
    }
  }

  async insertText(
    text: string,
    _preserveFormatting: boolean = false,
  ): Promise<InsertionResult> {
    const operationId = `insert-text-officejs-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Inserting text",
        "text",
        "Inserting text via Office.js...",
      );

      const result = await new Promise<InsertionResult>((resolve) => {
        window.Office.context.document.setSelectedDataAsync(
          text,
          { coercionType: window.Office.CoercionType.Text },
          (result: any) => {
            const insertionResult: InsertionResult = {
              success:
                result.status === window.Office.AsyncResultStatus.Succeeded,
              message:
                result.status === window.Office.AsyncResultStatus.Succeeded
                  ? "Text inserted successfully"
                  : result.error.message,
              formattingApplied: false,
              platform: "office-js",
            };
            resolve(insertionResult);
          },
        );
      });

      this.eventManager.endLoading(operationId, result.success);
      return result;
    } catch (error) {
      console.error("Office.js text insertion failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to insert text",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "office-js",
      };
    }
  }

  async updateTextShape(
    _shapeId: number,
    textContent: string,
    preserveFormatting: boolean = false,
    _updateMode: string = "replace",
    _slideId?: number,
    _slideIndex?: number,
  ): Promise<InsertionResult> {
    // Office.js doesn't support shape-specific updates, fall back to regular text insertion
    console.warn(
      "Office.js does not support shape-specific text updates, falling back to text insertion",
    );
    return this.insertText(textContent, preserveFormatting);
  }

  async insertTable(
    data: string[][],
    _preserveFormatting: boolean = false,
    _shapeId?: number,
    _slideId?: number,
    _slideIndex?: number,
  ): Promise<InsertionResult> {
    const operationId = `insert-table-officejs-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Inserting table",
        "table",
        "Inserting table via Office.js...",
      );

      const tsvData = TableDataNormalizer.dataToTSV(data);

      const result = await new Promise<InsertionResult>((resolve) => {
        window.Office.context.document.setSelectedDataAsync(
          tsvData,
          { coercionType: window.Office.CoercionType.Text },
          (result: any) => {
            const insertionResult: InsertionResult = {
              success:
                result.status === window.Office.AsyncResultStatus.Succeeded,
              message:
                result.status === window.Office.AsyncResultStatus.Succeeded
                  ? "Table inserted successfully"
                  : result.error.message,
              formattingApplied: false,
              platform: "office-js",
            };
            resolve(insertionResult);
          },
        );
      });

      this.eventManager.endLoading(operationId, result.success);
      return result;
    } catch (error) {
      console.error("Office.js table insertion failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to insert table",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "office-js",
      };
    }
  }

  async updateTable(
    data: string[][],
    preserveFormatting: boolean = false,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    // Office.js doesn't have sophisticated table update capabilities, fall back to insertion
    console.warn(
      "Office.js does not support advanced table updates, falling back to table insertion",
    );
    return this.insertTable(
      data,
      preserveFormatting,
      shapeId,
      slideId,
      slideIndex,
    );
  }

  hasFormattingSupport(): boolean {
    return false;
  }

  async captureFormattingContext(): Promise<any> {
    // Office.js has limited formatting support
    console.warn("Office.js has limited formatting context support");
    return null;
  }

  async generateConversationTitle(): Promise<string> {
    const now = new Date();
    const formattedDate = now.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    let fileName = "Document";

    if (window.Office?.context?.document?.url) {
      try {
        const url = window.Office.context.document.url;
        const urlParts = url.split("/");
        const fileNameWithExt = urlParts[urlParts.length - 1];
        fileName = decodeURIComponent(fileNameWithExt.replace(/\.[^/.]+$/, ""));
      } catch (error) {
        console.warn("Could not extract Office.js file name:", error);
      }
    }

    return `${formattedDate} - ${fileName}`;
  }

  async getSelectedContent(): Promise<any> {
    // Office.js has limited selected content capabilities
    console.warn(
      "Office.js getSelectedContent not fully implemented - returning null",
    );
    return null;
  }

  async getPresentationInfo(): Promise<any> {
    // Office.js has limited presentation info capabilities
    console.warn(
      "Office.js getPresentationInfo not fully implemented - returning null",
    );
    return null;
  }

  async testConnection(): Promise<{
    success: boolean;
    result?: any;
    error?: string;
    reason?: string;
  }> {
    if (!this.isAvailable()) {
      return { success: false, reason: "Office.js not available" };
    }

    try {
      // Simple test to check if Office.js is responsive
      const isInitialized = typeof window.Office.context !== "undefined";
      return {
        success: isInitialized,
        result: { context: !!window.Office.context },
        reason: isInitialized ? undefined : "Office.js context not available",
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  cleanup(): void {
    // Office.js doesn't require special cleanup
  }
}
