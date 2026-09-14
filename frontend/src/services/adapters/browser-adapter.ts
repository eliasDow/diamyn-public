// ABOUTME: Browser adapter implementation for fallback functionality
// ABOUTME: Provides clipboard-based operations when Office integration is not available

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

export class BrowserAdapter implements PlatformAdapter {
  readonly platformType: PlatformType = "browser";
  private eventManager: EventManager;

  constructor() {
    this.eventManager = EventManager.getInstance();
  }

  async initialize(): Promise<boolean> {
    // Browser adapter is always available

    return true;
  }

  isAvailable(): boolean {
    return true; // Browser adapter is always available
  }

  async getTableContext(): Promise<TableContext | null> {
    const operationId = `get-table-context-browser-${Date.now()}`;

    this.eventManager.startLoading(
      operationId,
      "Getting table context",
      "table",
      "Browser mode - no automatic context available",
    );

    // Browser mode doesn't have access to Office documents
    this.eventManager.endLoading(
      operationId,
      false,
      "Browser mode has no access to document content",
    );
    return null;
  }

  async getSlideText(): Promise<SlideTextResult | null> {
    const operationId = `get-slide-text-browser-${Date.now()}`;

    this.eventManager.startLoading(
      operationId,
      "Getting slide text",
      "slide",
      "Providing demo slide text for browser mode...",
    );

    // Return demo data for browser mode
    const result: SlideTextResult = {
      shapes: [
        {
          shapeId: 1,
          shapeName: "Demo Text",
          shapeType: "msoTextBox",
          text: "Sample slide text for demonstration",
          left: 100.0,
          top: 50.0,
          width: 600.0,
          height: 100.0,
          paragraphCount: 1,
          characterCount: 35,
        },
      ],
      source: "browser",
      hasText: true,
    };

    this.eventManager.endLoading(operationId, true);
    return result;
  }

  async insertText(
    text: string,
    _preserveFormatting: boolean = false,
  ): Promise<InsertionResult> {
    const operationId = `insert-text-browser-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Copying text to clipboard",
        "text",
        "Copying text to clipboard for manual paste...",
      );

      // Copy to clipboard as fallback
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);

        const result: InsertionResult = {
          success: true,
          message: "Text copied to clipboard - paste where needed",
          formattingApplied: false,
          platform: "browser",
        };

        this.eventManager.endLoading(operationId, true);
        return result;
      }

      throw new Error("Clipboard API not available");
    } catch (error) {
      console.error("Browser text copy failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "No insertion method available",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "browser",
      };
    }
  }

  async updateTextShape(
    shapeId: number,
    textContent: string,
    preserveFormatting: boolean = false,
    updateMode: string = "replace",
    _slideId?: number,
    _slideIndex?: number,
  ): Promise<InsertionResult> {
    const operationId = `update-text-shape-browser-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        `Copying shape ${shapeId} text`,
        "text",
        "Copying text update to clipboard...",
      );

      // Browser fallback - copy to clipboard with shape info
      if (navigator.clipboard && navigator.clipboard.writeText) {
        const message = `Shape ${shapeId} text update: ${textContent}`;
        await navigator.clipboard.writeText(message);

        const result: InsertionResult = {
          success: true,
          message: `Text for shape ${shapeId} copied to clipboard - paste where needed`,
          shapeId: shapeId,
          newText: textContent,
          updateMode: updateMode,
          formattingPreserved: preserveFormatting,
          platform: "browser",
        };

        this.eventManager.endLoading(operationId, true);
        return result;
      }

      throw new Error("Clipboard API not available");
    } catch (error) {
      console.error("Browser text shape update failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "No update method available",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "browser",
      };
    }
  }

  async insertTable(
    data: string[][],
    _preserveFormatting: boolean = false,
    _shapeId?: number,
    _slideId?: number,
    _slideIndex?: number,
  ): Promise<InsertionResult> {
    const operationId = `insert-table-browser-${Date.now()}`;

    try {
      this.eventManager.startLoading(
        operationId,
        "Copying table to clipboard",
        "table",
        "Converting table to clipboard formats...",
      );

      // Validate table size
      if (
        !TableDataNormalizer.validateTableSize(
          data,
          OFFICE_CONFIG.MAX_TABLE_SIZE,
        )
      ) {
        throw new Error(OFFICE_CONFIG.MESSAGES.TABLE_TOO_LARGE);
      }

      this.eventManager.updateLoadingProgress(
        operationId,
        50,
        "Generating HTML and TSV formats...",
      );

      // Convert to HTML table and TSV
      const html = TableDataNormalizer.dataToHTMLTable(data);
      const tsv = TableDataNormalizer.dataToTSV(data);

      if (navigator.clipboard && "write" in navigator.clipboard) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([tsv], { type: "text/plain" }),
          }),
        ]);

        const result: InsertionResult = {
          success: true,
          message: "Table copied to clipboard - paste where needed",
          formattingApplied: false,
          platform: "browser",
        };

        this.eventManager.endLoading(operationId, true);
        return result;
      }

      throw new Error("Advanced clipboard API not available");
    } catch (error) {
      console.error("Browser table insertion failed:", error);
      this.eventManager.endLoading(
        operationId,
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "No table insertion method available",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "browser",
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
    // Browser mode treats update the same as insert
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
    // Browser mode has no formatting context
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

    // Browser mode can't access document names
    return `${formattedDate} - Browser Session`;
  }

  async getSelectedContent(): Promise<any> {
    // Browser mode has no access to document content
    console.warn("Browser mode has no access to selected content");
    return null;
  }

  async getPresentationInfo(): Promise<any> {
    // Browser mode has no access to presentation info
    console.warn("Browser mode has no access to presentation info");
    return null;
  }

  async testConnection(): Promise<{
    success: boolean;
    result?: any;
    error?: string;
    reason?: string;
  }> {
    // Browser adapter is always "connected"
    return {
      success: true,
      result: {
        clipboardSupport: !!navigator.clipboard,
        advancedClipboard: !!(
          navigator.clipboard && "write" in navigator.clipboard
        ),
      },
    };
  }

  cleanup(): void {
    // Browser mode doesn't require cleanup
  }
}
