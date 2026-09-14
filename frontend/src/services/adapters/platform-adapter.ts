// ABOUTME: Platform adapter interface defining common operations across all platforms
// ABOUTME: Provides consistent API regardless of underlying platform (COM, Office.js, Browser)

import {
  InsertionResult,
  PlatformType,
  SelectedContentResponse,
  SlideTextResult,
  TableContext,
} from "../../types/office.js";

export interface PlatformAdapter {
  readonly platformType: PlatformType;

  // Initialization
  initialize(): Promise<boolean>;
  isAvailable(): boolean;

  // Table operations
  getTableContext(): Promise<TableContext | null>;
  insertTable(
    data: string[][],
    preserveFormatting?: boolean,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult>;
  updateTable(
    data: string[][],
    preserveFormatting?: boolean,
    shapeId?: number,
  ): Promise<InsertionResult>;

  updateChart?(data: Record<string, unknown>): Promise<InsertionResult>;

  // Text operations
  getSlideText(): Promise<SlideTextResult | null>;
  insertText(
    text: string,
    preserveFormatting?: boolean,
  ): Promise<InsertionResult>;
  updateTextShape(
    shapeId: number,
    textContent: string,
    preserveFormatting?: boolean,
    updateMode?: string,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult>;

  // Formatting support
  hasFormattingSupport(): boolean;
  captureFormattingContext(): Promise<any>;

  // Conversation titles
  generateConversationTitle(): Promise<string>;

  // Content selection (for tagging)
  getSelectedContent(): Promise<SelectedContentResponse>;

  // Presentation info
  getPresentationInfo(): Promise<any>;

  // Testing
  testConnection(): Promise<{
    success: boolean;
    result?: any;
    error?: string;
    reason?: string;
  }>;

  // Cleanup
  cleanup(): void;
}
