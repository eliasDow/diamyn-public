// ABOUTME: Type definitions for Office integration services
// ABOUTME: Centralized types for COM, Office.js, and browser implementations

export interface TableContext {
  data: string[][];
  llmData?: [string, any][][]; // Inline formatting for LLM context
  tableInfo?: {
    shapeId?: number;
    tableIndex?: number;
    position?: { left: number; top: number };
    size?: { width: number; height: number };
    rows?: number;
    columns?: number;
    selectionType?: string;
  };
  source: string;
  hasFormatting?: boolean;
  formattingInfo?: any;
  formatting?: any[][];
  selection?: string;
}

export interface InsertionResult {
  success: boolean;
  message: string;
  formattingApplied?: boolean;
  error?: string;
  platform?: string;
  shapeId?: number;
  shapeName?: string;
  originalText?: string;
  newText?: string;
  updateMode?: string;
  formattingPreserved?: boolean;
  tableIndex?: number;
  updatedRows?: number;
  updatedColumns?: number;
}

export interface OfficeCapabilities {
  hasOfficeIntegration: boolean;
  comAddIn: boolean;
  officeJs: boolean;
  hasFormattingSupport: boolean;
  hasTableSupport: boolean;
  hasSelectionSupport: boolean;
}

export interface SlideTextResult {
  shapes: Array<{
    shapeId: number;
    shapeName: string;
    shapeType: string;
    text: string;
    left: number;
    top: number;
    width: number;
    height: number;
    paragraphCount: number;
    characterCount: number;
  }>;
  source: string;
  hasText: boolean;
}

export interface COMTestResult {
  success: boolean;
  result?: any;
  error?: string;
  reason?: string;
}

export interface TableShape {
  shapeId: number;
  tableIndex: number;
  tableData: string[][];
  tableFormatting: any[][];
  isTable: boolean;
}

export interface SlideMetadata {
  slideId: number;
  slideIndex: number;
  title: string;
}

export interface TableCell {
  text: string;
  hasImage: boolean;
}

export interface ImageContent {
  type: "image";
  width: number;
  height: number;
  left: number;
  top: number;
  name: string;
  alternativeText: string;
}

export interface ChartSeriesPoint {
  seriesIndex: number;
  pointIndex: number;
  seriesName: string;
  value: string | number;
}

export interface ChartExcelCell {
  rowIndex: number;
  colIndex: number;
  value: string | number;
  worksheetName: string;
}

export interface ChartSeries {
  name: string;
  values: string[];
}

export interface ChartExcelWorksheet {
  name: string;
  data: (string | number)[][];
}

export interface ChartExcelData {
  worksheets: ChartExcelWorksheet[];
  ranges: string[];
}

export interface ChartContent {
  chartType: string;
  series: ChartSeries[];
  excelData: ChartExcelData;
  // Legacy support for transformed data
  schemaVersion?: number;
  seriesPoints?: ChartSeriesPoint[];
  seriesCount?: number;
  maxPointsPerSeries?: number;
  excelCells?: ChartExcelCell[];
  excelRowCount?: number;
  excelColCount?: number;
  worksheetNames?: string[];
  ranges?: string[];
  metadata?: {
    title?: string;
    width?: number;
    height?: number;
    alternativeText?: string;
  };
}

export interface Shape {
  shapeId: number;
  slideId: number;
  slideIndex: number;
  shapeType: "table" | "image" | "text" | "chart";
  content: TableCell[][] | ImageContent | string | ChartContent;
}

export interface SelectedContentResponse {
  type: "SELECTED_CONTENT";
  data:
    | {
        slideMetadata: SlideMetadata;
        shapes: Shape[];
      }
    | {
        success: false;
        message: string;
      };
}

export type PlatformType = "windows-com" | "office-js" | "browser";

export type EventType =
  | "SELECTION_CHANGED"
  | "SLIDE_CHANGED"
  | "PRESENTATION_OPENED"
  | "PRESENTATION_CLOSED"
  | "TABLE_INSERTED"
  | "TABLE_DELETED"
  | "SHAPE_ADDED"
  | "SHAPE_DELETED";

export interface COMEventData {
  type: EventType;
  data: any;
}

declare global {
  interface Window {
    chrome?: {
      webview?: {
        addEventListener: (
          event: string,
          handler: (event: any) => void,
        ) => void;
        removeEventListener: (
          event: string,
          handler: (event: any) => void,
        ) => void;
        postMessage: (message: any) => void;
      };
    };
    Office?: any;
  }
}
