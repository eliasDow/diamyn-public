import { ComBridge } from "./com-bridge.js";
// ABOUTME: Windows COM adapter implementation for PowerPoint integration
// ABOUTME: Handles all COM-specific operations with loading state management

import {
  InsertionResult,
  PlatformType,
  SelectedContentResponse,
  SlideTextResult,
  TableContext,
} from "../../types/office.js";
import { TableDataNormalizer } from "../../utils/table-data-normalizer.js";
import { EventManager } from "../event-manager.js";
import { getPresentationContext } from "../presentation-context.js";
import { PlatformAdapter } from "./platform-adapter.js";

export class WindowsCOMAdapter implements PlatformAdapter {
  readonly platformType: PlatformType = "windows-com";

  private storedFormatContext: any = null;
  private currentTableInfo: any = null;
  private currentSlideMetadata: any = null;
  private eventManager: EventManager;

  constructor(
    private readonly bridge: Pick<ComBridge, "request"> = new ComBridge(),
  ) {
    this.eventManager = EventManager.getInstance();
  }

  async initialize(): Promise<boolean> {
    // Test if COM add-in is responding
    try {
      const testResult = await this.testConnection();
      if (!testResult.success) {
        console.warn(
          "⚠️ COM add-in detected but not responding - initialization failed",
        );
        return false;
      }

      // Extract presentation ID from COM and set context
      try {
        const presentationInfo = await this.sendCOMMessage(
          "GET_PRESENTATION_INFO",
        );
        if (
          presentationInfo &&
          presentationInfo.data &&
          presentationInfo.data.success
        ) {
          // Use the full file path as the unique identifier
          const presentationPath =
            presentationInfo.data.fullName ||
            presentationInfo.data.path ||
            presentationInfo.data.name ||
            `ppt-${Date.now()}`;
          const presentationName = presentationInfo.data.name;

          getPresentationContext().setPresentationContext(
            presentationPath, // Use full path as-is, service will sanitize
            presentationName,
          );
        }
      } catch (error) {
        console.warn("⚠️ Could not get presentation info for context:", error);
      }

      // Setup COM event listener
      this.eventManager.setupCOMEventListener();

      return true;
    } catch (error) {
      console.warn("⚠️ COM add-in initialization failed:", error);
      return false;
    }
  }

  isAvailable(): boolean {
    return typeof window.chrome?.webview !== "undefined";
  }

  async getTableContext(): Promise<TableContext | null> {
    try {
      this.eventManager.showOperationToast("Getting table context...");

      let selectedContent = await this.sendCOMMessage("GET_SELECTED_CONTENT");

      if (
        selectedContent.message === "No valid selection found" ||
        !selectedContent.success
      ) {
        selectedContent = await this.sendCOMMessage("DETECT_TABLES");
      }

      // Store slide metadata from selected content for use in updates
      this.currentSlideMetadata = selectedContent.slideMetadata || null;

      // Normalize the response data to handle different formatting structures
      const normalizedData =
        TableDataNormalizer.normalizeTableData(selectedContent);

      if (normalizedData) {
        // Store table info for UPDATE_TABLE operations
        this.currentTableInfo = normalizedData.tableInfo;

        const result: TableContext = {
          data: normalizedData.storedData.data,
          llmData: normalizedData.llmData,
          formatting: normalizedData.storedData.formatting,
          tableInfo: normalizedData.tableInfo,
          source: "windows-com",
          hasFormatting: true,
        };

        this.eventManager.showCompletionToast("table context retrieval", true);
        return result;
      }

      if (selectedContent?.shapes?.some((shape: any) => shape.isTable)) {
        const tableShape = selectedContent.shapes.find(
          (shape: any) => shape.isTable,
        );
        const storedData = {
          data: tableShape.tableData,
          formatting: tableShape.tableFormatting,
        };
        const llmData =
          TableDataNormalizer.convertToInlineFormatting(storedData);

        // Store table info for UPDATE_TABLE operations
        this.currentTableInfo = {
          shapeId: tableShape.shapeId,
          tableIndex: tableShape.tableIndex,
        };

        const result: TableContext = {
          data: storedData.data,
          llmData: llmData,
          formatting: storedData.formatting,
          tableInfo: this.currentTableInfo,
          source: "windows-com",
          hasFormatting: true,
        };

        this.eventManager.showCompletionToast("table context retrieval", true);
        return result;
      }

      if (selectedContent?.shapes?.length > 0) {
        const combinedText = selectedContent.shapes
          .filter((shape: any) => shape.text)
          .map((shape: any) => shape.text)
          .join("\n");
        const data = [combinedText.split("\n")];
        const llmData = TableDataNormalizer.convertToInlineFormatting({
          data,
          formatting: [],
        });

        const result: TableContext = {
          data: data,
          llmData: llmData,
          selection: combinedText,
          source: "windows-com",
          hasFormatting: true,
        };

        this.eventManager.showCompletionToast("table context retrieval", true);
        return result;
      }

      this.eventManager.showCompletionToast(
        "table context retrieval",
        false,
        "No table or text content found",
      );
      return null;
    } catch (error) {
      console.error("COM table context failed:", error);
      this.eventManager.showCompletionToast(
        "table context retrieval",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return null;
    }
  }

  async getSlideText(): Promise<SlideTextResult | null> {
    try {
      this.eventManager.showOperationToast("Getting slide text...");

      const response = await this.sendCOMMessage("GET_SLIDE_TEXT");

      if (response && Array.isArray(response)) {
        const result: SlideTextResult = {
          shapes: response,
          source: "windows-com",
          hasText: response.some((shape) => shape.text && shape.text.trim()),
        };

        this.eventManager.showCompletionToast("slide text retrieval", true);
        return result;
      }

      this.eventManager.showCompletionToast(
        "slide text retrieval",
        false,
        "No slide text found",
      );
      return null;
    } catch (error) {
      console.error("COM slide text failed:", error);
      this.eventManager.showCompletionToast(
        "slide text retrieval",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return null;
    }
  }

  async insertText(
    text: string,
    preserveFormatting: boolean = true,
  ): Promise<InsertionResult> {
    try {
      this.eventManager.showOperationToast("Inserting text...");

      // Use stored format context if preserveFormatting is enabled
      const formatContext = preserveFormatting
        ? this.storedFormatContext
        : null;

      const result = await this.sendCOMMessage("INSERT_AT_SELECTION", {
        content: text,
        contentType: "text",
        formatContext: formatContext,
        preserveFormatting: preserveFormatting,
      });

      const insertionResult: InsertionResult = {
        success: result.success,
        message: result.message,
        formattingApplied: result.formattingApplied || false,
        platform: "windows-com",
      };

      this.eventManager.showCompletionToast(
        "text insertion",
        result.success,
        result.success ? undefined : result.message,
      );
      return insertionResult;
    } catch (error) {
      console.error("COM text insertion failed:", error);
      this.eventManager.showCompletionToast(
        "text insertion",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to insert text",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "windows-com",
      };
    }
  }

  async updateTextShape(
    shapeId: number,
    textContent: string,
    preserveFormatting: boolean = true,
    updateMode: string = "replace",
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    try {
      // Use provided slide info or fall back to stored metadata
      const actualSlideId = slideId ?? this.currentSlideMetadata?.slideId;
      const actualSlideIndex =
        slideIndex ?? this.currentSlideMetadata?.slideIndex;

      this.eventManager.showOperationToast(`Updating text shape ${shapeId}...`);

      const result = await this.sendCOMMessage("UPDATE_TEXT_SHAPE", {
        targetShapeId: shapeId,
        slideId: actualSlideId,
        slideIndex: actualSlideIndex,
        textContent: textContent,
        updateConfig: {
          preserveFormatting: preserveFormatting,
          updateMode: updateMode,
        },
      });

      const insertionResult: InsertionResult =
        result && result.success
          ? {
              success: true,
              message: result.message || "Text shape updated successfully",
              shapeId: result.shapeId,
              shapeName: result.shapeName,
              originalText: result.originalText,
              newText: result.newText,
              updateMode: result.updateMode,
              formattingPreserved: result.formattingPreserved,
              platform: "windows-com",
            }
          : {
              success: false,
              message: result?.message || "Failed to update text shape",
              error: result?.error,
              platform: "windows-com",
            };

      const operationName =
        actualSlideIndex !== undefined
          ? `text shape update on slide ${actualSlideIndex}`
          : "text shape update";
      this.eventManager.showCompletionToast(
        operationName,
        insertionResult.success,
        insertionResult.success ? undefined : insertionResult.message,
      );
      return insertionResult;
    } catch (error) {
      console.error("COM update text shape failed:", error);
      this.eventManager.showCompletionToast(
        "text shape update",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to update text shape",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "windows-com",
      };
    }
  }

  async insertTable(
    data: string[][],
    preserveFormatting: boolean = true,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    // If we have current table info, use UPDATE_TABLE, otherwise use INSERT_AT_SELECTION
    if (this.currentTableInfo) {
      return await this.updateTable(
        data,
        preserveFormatting,
        undefined,
        slideId,
        slideIndex,
      );
    } else if (shapeId) {
      return await this.updateTable(
        data,
        preserveFormatting,
        shapeId,
        slideId,
        slideIndex,
      );
    } else {
      return await this.insertNewTable(
        data,
        preserveFormatting,
        slideId,
        slideIndex,
      );
    }
  }

  async updateTable(
    data: string[][],
    preserveFormatting: boolean = true,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    try {
      // Use provided slide info or fall back to stored metadata
      const actualSlideId = slideId ?? this.currentSlideMetadata?.slideId;
      const actualSlideIndex =
        slideIndex ?? this.currentSlideMetadata?.slideIndex;

      this.eventManager.showOperationToast("Updating table...");

      if (!this.currentTableInfo && !shapeId) {
        throw new Error("No table detected. Please select a table first.");
      }

      const result = await this.sendCOMMessage("UPDATE_TABLE", {
        tableData: data,
        slideId: actualSlideId,
        slideIndex: actualSlideIndex,
        updateConfig: {
          targetTableIndex: this.currentTableInfo?.tableIndex,
          shapeId: shapeId,
          preserveFormatting: preserveFormatting,
          resizeStrategy: "auto",
          updateMode: "replace",
          formattingOverrides: preserveFormatting
            ? {
                headerFormat: { fontName: "Calibri", fontSize: 14, bold: true },
                dataFormat: { fontName: "Calibri", fontSize: 12, bold: false },
              }
            : null,
        },
      });

      const insertionResult: InsertionResult = {
        success: result.success,
        message: result.message,
        formattingApplied: result.formattingPreserved || false,
        platform: "windows-com",
        tableIndex: result.tableIndex,
        updatedRows: result.updatedRows,
        updatedColumns: result.updatedColumns,
      };

      const operationName =
        actualSlideIndex !== undefined
          ? `table update on slide ${actualSlideIndex}`
          : "table update";
      this.eventManager.showCompletionToast(
        operationName,
        result.success,
        result.success ? undefined : result.message,
      );
      return insertionResult;
    } catch (error) {
      console.error("COM table update failed:", error);
      this.eventManager.showCompletionToast(
        "table update",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to update table",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "windows-com",
      };
    }
  }

  private async insertNewTable(
    data: string[][],
    preserveFormatting: boolean,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    try {
      // Use provided slide info or fall back to stored metadata
      const actualSlideId = slideId ?? this.currentSlideMetadata?.slideId;
      const actualSlideIndex =
        slideIndex ?? this.currentSlideMetadata?.slideIndex;

      this.eventManager.showOperationToast("Inserting table...");

      const tsvData = TableDataNormalizer.dataToTSV(data);
      const formatContext = preserveFormatting
        ? this.storedFormatContext
        : null;

      const result = await this.sendCOMMessage("INSERT_AT_SELECTION", {
        content: tsvData,
        contentType: "table",
        formatContext: formatContext,
        preserveFormatting: preserveFormatting,
        slideId: actualSlideId,
        slideIndex: actualSlideIndex,
      });

      const insertionResult: InsertionResult = {
        success: result.success,
        message: result.message,
        formattingApplied: result.formattingApplied || false,
        platform: "windows-com",
      };

      const operationName =
        actualSlideIndex !== undefined
          ? `table insertion on slide ${actualSlideIndex}`
          : "table insertion";
      this.eventManager.showCompletionToast(
        operationName,
        result.success,
        result.success ? undefined : result.message,
      );
      return insertionResult;
    } catch (error) {
      console.error("COM table insertion failed:", error);
      this.eventManager.showCompletionToast(
        "table insertion",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );
      return {
        success: false,
        message: "Failed to insert table",
        error: error instanceof Error ? error.message : "Unknown error",
        platform: "windows-com",
      };
    }
  }

  hasFormattingSupport(): boolean {
    return true;
  }

  async captureFormattingContext(): Promise<any> {
    if (!this.isAvailable()) return null;

    try {
      const selectedContent = await this.sendCOMMessage("GET_SELECTED_CONTENT");
      if (selectedContent && selectedContent.formatting) {
        this.storedFormatContext = selectedContent.formatting;
        return this.storedFormatContext;
      }
    } catch (error) {
      console.warn("Could not capture formatting context:", error);
    }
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

    try {
      const presentationInfo = await this.sendCOMMessage(
        "GET_PRESENTATION_INFO",
      );
      if (
        presentationInfo &&
        presentationInfo.data &&
        presentationInfo.data.success
      ) {
        fileName = presentationInfo.data.name.replace(/\.[^/.]+$/, "");

        // Update presentation context if not already set
        const presentationPath =
          presentationInfo.data.fullName ||
          presentationInfo.data.path ||
          presentationInfo.data.name ||
          `ppt-${Date.now()}`;
        getPresentationContext().setPresentationContext(
          presentationPath,
          presentationInfo.data.name,
        );
      }
    } catch (error) {
      console.warn("Could not get COM presentation info:", error);
    }

    return `${formattedDate} - ${fileName}`;
  }

  async getSelectedContent(): Promise<SelectedContentResponse> {
    try {
      this.eventManager.showOperationToast("Getting selected content...");

      const rawResponse = await this.sendCOMMessage("GET_SELECTED_CONTENT");

      // Transform COM response to new API format
      const transformedResponse =
        this.transformSelectedContentResponse(rawResponse);

      const success =
        transformedResponse.data && "shapes" in transformedResponse.data;
      this.eventManager.showCompletionToast(
        "selected content retrieval",
        success,
        success ? undefined : "No selection available",
      );
      return transformedResponse;
    } catch (error) {
      console.error("COM get selected content failed:", error);
      this.eventManager.showCompletionToast(
        "selected content retrieval",
        false,
        error instanceof Error ? error.message : "Unknown error",
      );

      // Return error response in new format
      return {
        type: "SELECTED_CONTENT",
        data: {
          success: false,
          message: error instanceof Error ? error.message : "Unknown error",
        },
      };
    }
  }

  private transformSelectedContentResponse(
    rawResponse: any,
  ): SelectedContentResponse {
    // Handle no selection case
    if (!rawResponse || rawResponse.message === "No valid selection found") {
      return {
        type: "SELECTED_CONTENT",
        data: {
          success: false,
          message: rawResponse?.message || "No selection available",
        },
      };
    }

    // Extract slide metadata - use defaults if not available
    const slideMetadata = {
      slideId: rawResponse.slideMetadata?.slideId || 0,
      slideIndex: rawResponse.slideMetadata?.slideIndex || 0,
      title: rawResponse.slideMetadata?.title || "Untitled Slide",
    };

    // Transform shapes to new format
    const shapes = [];

    if (rawResponse.shapes && Array.isArray(rawResponse.shapes)) {
      for (const shape of rawResponse.shapes) {
        const transformedShape = {
          shapeId: shape.shapeId,
          slideId: slideMetadata.slideId,
          slideIndex: slideMetadata.slideIndex,
          shapeType: this.determineShapeType(shape),
          content: this.transformShapeContent(shape),
        };
        shapes.push(transformedShape);
      }
    }

    return {
      type: "SELECTED_CONTENT",
      data: {
        slideMetadata,
        shapes,
      },
    };
  }

  private determineShapeType(shape: any): "table" | "image" | "text" | "chart" {
    if (shape.shapeType === "table") return "table";
    if (shape.shapeType === "chart") return "chart";
    if (
      shape.content &&
      typeof shape.content === "object" &&
      shape.content.type === "image"
    )
      return "image";
    return "text";
  }

  private transformShapeContent(shape: any): any {
    // Handle table content
    if (shape.shapeType === "table") {
      const tableData = shape.content || [];
      return tableData.map((row: any[]) =>
        row.map((cell: any) => ({
          text: typeof cell === "string" ? cell : cell.text || "",
          hasImage: cell.hasImage || false,
        })),
      );
    }

    // Handle chart content
    if (shape.shapeType === "chart") {
      return this.transformChartContent(shape.content);
    }

    // Handle image content
    if (
      shape.content &&
      typeof shape.content === "object" &&
      shape.content.type === "image"
    ) {
      return shape.content;
    }

    // Handle text content
    return shape.content || "";
  }

  private transformChartContent(chartData: any): any {
    if (!chartData) return null;

    const { chartType, series = [], excelData } = chartData;

    // Flatten series data for Firestore
    const seriesPoints: any[] = [];
    let maxPoints = 0;

    series.forEach((s: any, seriesIndex: number) => {
      const values = s.values || [];
      maxPoints = Math.max(maxPoints, values.length);

      values.forEach((value: any, pointIndex: number) => {
        seriesPoints.push({
          seriesIndex,
          pointIndex,
          seriesName: s.name || `Series ${seriesIndex + 1}`,
          value: value,
        });
      });
    });

    // Flatten Excel data for Firestore
    const excelCells: any[] = [];
    let maxRows = 0;
    let maxCols = 0;
    const worksheetNames: string[] = [];

    if (excelData?.worksheets) {
      excelData.worksheets.forEach((worksheet: any) => {
        const name = worksheet.name || "Sheet1";
        worksheetNames.push(name);

        const data = worksheet.data || [];
        maxRows = Math.max(maxRows, data.length);

        data.forEach((row: any[], rowIndex: number) => {
          maxCols = Math.max(maxCols, row.length);
          row.forEach((cell: any, colIndex: number) => {
            excelCells.push({
              rowIndex,
              colIndex,
              value: cell,
              worksheetName: name,
            });
          });
        });
      });
    }

    // Create unified cells structure (same as tables) from Excel data
    const cells: any[] = [];
    if (excelData?.worksheets) {
      excelData.worksheets.forEach((worksheet: any) => {
        const data = worksheet.data || [];
        data.forEach((row: any[], rowIndex: number) => {
          row.forEach((cell: any, colIndex: number) => {
            cells.push({
              rowIndex,
              colIndex,
              value: cell || "",
            });
          });
        });
      });
    }

    return {
      // Original series data from COM event (for updates)
      series,
      excelData,
      // Unified table structure (same as TagChatTable)
      cells,
      rowCount: maxRows,
      colCount: maxCols,
      // Chart-specific fields
      chartType: chartType || "unknown",
      schemaVersion: 1,
      seriesPoints,
      seriesCount: series.length,
      maxPointsPerSeries: maxPoints,
      excelCells,
      excelRowCount: maxRows,
      excelColCount: maxCols,
      worksheetNames,
      ranges: excelData?.ranges || [],
      metadata: {
        title: chartData.title,
        width: chartData.width,
        height: chartData.height,
        alternativeText: chartData.alternativeText,
      },
    };
  }

  async getPresentationInfo(): Promise<any> {
    try {
      const presentationInfo = await this.sendCOMMessage(
        "GET_PRESENTATION_INFO",
      );
      return presentationInfo;
    } catch (error) {
      console.error("COM get presentation info failed:", error);
      throw error;
    }
  }

  async testConnection(): Promise<{
    success: boolean;
    result?: any;
    error?: string;
    reason?: string;
  }> {
    if (!this.isAvailable()) {
      return { success: false, reason: "COM add-in not detected" };
    }

    try {
      // Try to get presentation info as a test
      const result = await this.sendCOMMessage("GET_PRESENTATION_INFO");

      return { success: true, result };
    } catch (error) {
      console.error("❌ COM connection test failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  cleanup(): void {
    this.storedFormatContext = null;
    this.currentTableInfo = null;
    // EventManager cleanup is handled globally
  }

  private sendCOMMessage(type: string, data: unknown = {}): Promise<any> {
    return this.bridge.request(type, data);
  }

  updateChart(data: Record<string, unknown>): Promise<InsertionResult> {
    return this.bridge.request("INSERT_CHART_DATA", data);
  }
}
