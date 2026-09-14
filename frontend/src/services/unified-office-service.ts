import type { LoadingState } from "./operation-tracker.js";
// ABOUTME: Refactored unified Office service with platform adapters and loading states
// ABOUTME: Clean architecture with dependency injection and separation of concerns

import { OFFICE_CONFIG } from "../config/office.js";
import {
  InsertionResult,
  OfficeCapabilities,
  PlatformType,
  SelectedContentResponse,
  SlideTextResult,
  TableContext,
} from "../types/office.js";
import { BrowserAdapter } from "./adapters/browser-adapter.js";
import { OfficeJSAdapter } from "./adapters/office-js-adapter.js";
import { PlatformAdapter } from "./adapters/platform-adapter.js";
import { WindowsCOMAdapter } from "./adapters/windows-com-adapter.js";
import { EventManager } from "./event-manager.js";

export class UnifiedOfficeService {
  private static instance: UnifiedOfficeService;
  private adapter: PlatformAdapter | null = null;
  private eventManager: EventManager;
  private initializationPromise: Promise<boolean> | null = null;

  constructor(
    private readonly adapters: readonly PlatformAdapter[] = [
      new WindowsCOMAdapter(),
      new OfficeJSAdapter(),
      new BrowserAdapter(),
    ],
    eventManager = EventManager.getInstance(),
  ) {
    this.eventManager = eventManager;
  }

  static getInstance(): UnifiedOfficeService {
    if (!UnifiedOfficeService.instance) {
      UnifiedOfficeService.instance = new UnifiedOfficeService();
    }
    return UnifiedOfficeService.instance;
  }

  // === INITIALIZATION ===

  initialize(): Promise<boolean> {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = this._performInitialization();
    return this.initializationPromise;
  }

  private async _performInitialization(): Promise<boolean> {
    // Try adapters in priority order
    for (const adapter of this.adapters) {
      if (adapter.isAvailable()) {
        try {
          const initialized = await adapter.initialize();
          if (initialized) {
            this.adapter = adapter;

            // Setup event listeners for platform-specific events

            return true;
          }
        } catch (error) {
          console.warn(
            `⚠️ ${adapter.platformType} adapter failed to initialize:`,
            error,
          );
          continue;
        }
      }
    }

    console.error("❌ No Office adapters could be initialized");
    return false;
  }

  // === PLATFORM DETECTION ===

  isAvailable(): boolean {
    return this.adapter !== null && this.adapter.isAvailable();
  }

  getPlatform(): PlatformType {
    if (!this.adapter) return "browser";
    return this.adapter.platformType;
  }

  getCapabilities(): OfficeCapabilities {
    const platform = this.getPlatform();
    const features = OFFICE_CONFIG.PLATFORM_FEATURES[platform];

    return {
      hasOfficeIntegration: platform !== "browser",
      comAddIn: platform === "windows-com",
      officeJs: platform === "office-js",
      hasFormattingSupport: features.hasFormatting,
      hasTableSupport: features.hasTableSupport,
      hasSelectionSupport: features.hasSelectionSupport,
    };
  }

  showCapabilityBadge(): string {
    const platform = this.getPlatform();
    return OFFICE_CONFIG.PLATFORM_BADGES[platform];
  }

  // === CORE OPERATIONS ===

  async getTableContext(): Promise<TableContext | null> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    return await this.adapter.getTableContext();
  }

  async getSlideText(): Promise<SlideTextResult | null> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    return await this.adapter.getSlideText();
  }

  async insertText(
    text: string,
    preserveFormatting: boolean = true,
  ): Promise<InsertionResult> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    // Validate input
    if (!text || typeof text !== "string") {
      throw new Error("Invalid text input");
    }

    if (text.length > OFFICE_CONFIG.MAX_TEXT_LENGTH) {
      throw new Error(OFFICE_CONFIG.MESSAGES.TEXT_TOO_LONG);
    }

    return await this.adapter.insertText(text, preserveFormatting);
  }

  async updateTextShape(
    shapeId: number,
    textContent: string,
    preserveFormatting: boolean = true,
    updateMode: string = "replace",
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    // Validate input
    if (typeof shapeId !== "number" || shapeId <= 0) {
      throw new Error("Invalid shape ID");
    }

    if (!textContent || typeof textContent !== "string") {
      throw new Error("Invalid text content");
    }

    if (textContent.length > OFFICE_CONFIG.MAX_TEXT_LENGTH) {
      throw new Error(OFFICE_CONFIG.MESSAGES.TEXT_TOO_LONG);
    }

    return await this.adapter.updateTextShape(
      shapeId,
      textContent,
      preserveFormatting,
      updateMode,
      slideId,
      slideIndex,
    );
  }

  async insertTable(
    data: string[][],
    preserveFormatting: boolean = true,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ): Promise<InsertionResult> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    // Validate input
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("Invalid table data");
    }

    const totalCells = data.length * (data[0]?.length || 0);
    if (totalCells > OFFICE_CONFIG.MAX_TABLE_SIZE) {
      throw new Error(OFFICE_CONFIG.MESSAGES.TABLE_TOO_LARGE);
    }

    return await this.adapter.insertTable(
      data,
      preserveFormatting,
      shapeId,
      slideId,
      slideIndex,
    );
  }

  async updateTable(
    data: string[][],
    preserveFormatting: boolean = true,
    shapeId?: number,
    _slideId?: number,
    _slideIndex?: number,
  ): Promise<InsertionResult> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    // Validate input
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("Invalid table data");
    }

    const totalCells = data.length * (data[0]?.length || 0);
    if (totalCells > OFFICE_CONFIG.MAX_TABLE_SIZE) {
      throw new Error(OFFICE_CONFIG.MESSAGES.TABLE_TOO_LARGE);
    }

    return await this.adapter.updateTable(data, preserveFormatting, shapeId);
  }

  // === FORMATTING SUPPORT ===

  hasFormattingSupport(): boolean {
    if (!this.adapter) return false;
    return this.adapter.hasFormattingSupport();
  }

  async captureFormattingContext(): Promise<any> {
    if (!this.adapter) return null;
    return await this.adapter.captureFormattingContext();
  }

  // === CONVERSATION TITLES ===

  async generateConversationTitle(): Promise<string> {
    if (!this.adapter) {
      // Fallback if service not initialized
      const now = new Date();
      return (
        now.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }) + " - Office Session"
      );
    }

    return await this.adapter.generateConversationTitle();
  }

  // === CONTENT SELECTION (for tagging) ===

  async getSelectedContent(): Promise<SelectedContentResponse> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    return await this.adapter.getSelectedContent();
  }

  async getPresentationInfo(): Promise<any> {
    if (!this.adapter) {
      throw new Error("Service not initialized. Call initialize() first.");
    }

    return await this.adapter.getPresentationInfo();
  }

  // === TESTING ===

  async testConnection(): Promise<{
    success: boolean;
    result?: any;
    error?: string;
    reason?: string;
  }> {
    if (!this.adapter) {
      return { success: false, reason: "Service not initialized" };
    }

    return await this.adapter.testConnection();
  }

  // === LOADING STATE QUERIES ===

  isLoading(operationId?: string): boolean {
    return this.eventManager.isLoading(operationId);
  }

  getLoadingState(operationId: string): LoadingState | null {
    return this.eventManager.getLoadingState(operationId);
  }

  // === EVENT MANAGEMENT ===

  addEventListener(eventType: string, callback: Function): void {
    this.eventManager.addEventListener(eventType, callback);
  }

  removeEventListener(eventType: string, callback: Function): void {
    this.eventManager.removeEventListener(eventType, callback);
  }

  // === CLEANUP ===

  cleanup(): void {
    if (this.adapter) {
      this.adapter.cleanup();
      this.adapter = null;
    }
    this.eventManager.removeAllEventListeners();
    this.initializationPromise = null;
  }

  async updateChart(data: Record<string, unknown>): Promise<InsertionResult> {
    if (!this.adapter?.updateChart)
      throw new Error("Chart updates require Windows PowerPoint");
    return this.adapter.updateChart(data);
  }

  // Static entry points share the same instance as getInstance().
  static initialize() {
    return this.getInstance().initialize();
  }
  static isAvailable() {
    return this.getInstance().isAvailable();
  }
  static getPlatform() {
    return this.getInstance().getPlatform();
  }
  static getCapabilities() {
    return this.getInstance().getCapabilities();
  }
  static showCapabilityBadge() {
    return this.getInstance().showCapabilityBadge();
  }
  static getTableContext() {
    return this.getInstance().getTableContext();
  }
  static getSlideText() {
    return this.getInstance().getSlideText();
  }
  static insertText(text: string, preserveFormatting = true) {
    return this.getInstance().insertText(text, preserveFormatting);
  }
  static updateTextShape(
    shapeId: number,
    text: string,
    preserveFormatting = true,
    updateMode = "replace",
    slideId?: number,
    slideIndex?: number,
  ) {
    return this.getInstance().updateTextShape(
      shapeId,
      text,
      preserveFormatting,
      updateMode,
      slideId,
      slideIndex,
    );
  }
  static insertTable(
    data: string[][],
    preserveFormatting = true,
    shapeId?: number,
    slideId?: number,
    slideIndex?: number,
  ) {
    return this.getInstance().insertTable(
      data,
      preserveFormatting,
      shapeId,
      slideId,
      slideIndex,
    );
  }
  static updateChart(data: Record<string, unknown>) {
    return this.getInstance().updateChart(data);
  }
  static generateConversationTitle() {
    return this.getInstance().generateConversationTitle();
  }
  static hasFormattingSupport() {
    return this.getInstance().hasFormattingSupport();
  }
  static testCOMConnection() {
    return this.getInstance().testConnection();
  }
  static getSelectedContent() {
    return this.getInstance().getSelectedContent();
  }
  static getPresentationInfo() {
    return this.getInstance().getPresentationInfo();
  }
  static addEventListener(type: string, callback: Function) {
    this.getInstance().addEventListener(type, callback);
  }
  static removeEventListener(type: string, callback: Function) {
    this.getInstance().removeEventListener(type, callback);
  }
}
