import { escapeHtml, renderTable } from "./table-renderer.js";
// ABOUTME: Unified message service handling creation, transformation, sending, and rendering
// ABOUTME: Consolidates ChatMessageHandler and ChatMessageService for better maintainability

import { showToast } from "../../components/ui/Toast.js";
import type {
  AutoCompleteResponse,
  ChatMessage,
  FileUpload as FileUploadType,
  TagChatSemanticData,
} from "../../types.js";
import type {
  AttachedTag,
  MessageProcessingResult,
  RetryContext,
} from "../../types/chat.js";
import { ConversationsApi } from "../api/conversations.js";
import type { TagChatResponse, UpdatedTagContent } from "../api/tag-chat.js";

export class MessageService {
  private static instance: MessageService;
  private _currentCitations: Map<string, number> | null = null;
  private lastFailedMessage: RetryContext | null = null;

  private constructor() {}

  static getInstance(): MessageService {
    if (!MessageService.instance) {
      MessageService.instance = new MessageService();
    }
    return MessageService.instance;
  }

  // ========================================
  // MESSAGE CREATION & VALIDATION
  // ========================================

  /**
   * Creates file messages from uploaded files
   */
  createFileMessages(attachedFiles: FileUploadType[]): ChatMessage[] {
    return attachedFiles.map((fileUpload) => {
      const extension = fileUpload.name.slice(fileUpload.name.lastIndexOf("."));
      return {
        role: "user" as const,
        content: {
          text: `Uploaded file: ${fileUpload.name}`,
        },
        timestamp: new Date(),
        type: "file" as const,
        fileInfo: {
          name: fileUpload.name,
          size: fileUpload.size,
          type: fileUpload.file.type,
          extension: extension,
          gcsUrl: fileUpload.gcsUrl,
        },
      };
    });
  }

  /**
   * Creates a text message
   */
  createTextMessage(
    text: string,
    attachedTags: AttachedTag[] = [],
  ): ChatMessage {
    return {
      role: "user" as const,
      content: {
        text: text,
      },
      timestamp: new Date(),
      type: "text" as const,
      attachedTags: attachedTags.length > 0 ? attachedTags : undefined,
    };
  }

  /**
   * Validates message sending parameters
   */
  validateMessageSending(params: {
    conversationId: string | null;
    message: string;
    files: FileUploadType[];
    tags: AttachedTag[];
  }): { isValid: boolean; error?: string } {
    if (!params.conversationId) {
      return { isValid: false, error: "No conversation selected" };
    }

    const hasMessage = params.message.trim().length > 0;
    const hasFiles = params.files.length > 0;
    const hasTags = params.tags.length > 0;

    if (!hasMessage && !hasFiles && !hasTags) {
      return { isValid: false, error: "Message cannot be empty" };
    }

    // Check for upload failures
    const failedUploads = params.files.filter((f) => !f.uploaded || !f.gcsUrl);
    if (failedUploads.length > 0) {
      return {
        isValid: false,
        error: `${failedUploads.length} file(s) failed to upload. Please retry or remove them.`,
      };
    }

    return { isValid: true };
  }

  // ========================================
  // API OPERATIONS & SENDING
  // ========================================

  /**
   * Sends file messages to the backend
   */
  async sendFileMessages(
    conversationId: string,
    files: FileUploadType[],
  ): Promise<void> {
    for (const fileUpload of files) {
      const fileMessage = this.createFileMessages([fileUpload])[0];

      try {
        await ConversationsApi.addMessage(
          conversationId,
          fileMessage.content.text,
          "user",
          [
            {
              name: fileUpload.name,
              size: fileUpload.size,
              type: fileUpload.file.type,
              gcsUrl: fileUpload.gcsUrl,
            },
          ],
        );
      } catch (error) {
        console.error(
          `Failed to send file message for ${fileUpload.name}:`,
          error,
        );
        throw new Error(`Failed to send file: ${fileUpload.name}`);
      }
    }
  }

  /**
   * Sends a text message to the backend
   */
  async sendTextMessage(
    conversationId: string,
    message: string,
    attachedTags: AttachedTag[] = [],
  ): Promise<void> {
    try {
      await ConversationsApi.addMessage(
        conversationId,
        message,
        "user",
        [],
        attachedTags,
      );
    } catch (error) {
      console.error("Failed to send text message:", error);
      throw new Error("Failed to send message");
    }
  }

  /**
   * Process message sending with comprehensive error handling
   */
  async processMessageSending(params: {
    conversationId: string;
    userMessage: string;
    attachedFiles: FileUploadType[];
    attachedTags: AttachedTag[];
    onSuccess?: (result: MessageProcessingResult) => void;
    onError?: (error: string) => void;
  }): Promise<MessageProcessingResult> {
    const validation = this.validateMessageSending({
      conversationId: params.conversationId,
      message: params.userMessage,
      files: params.attachedFiles,
      tags: params.attachedTags,
    });

    if (!validation.isValid) {
      const error = validation.error || "Invalid message";
      params.onError?.(error);
      return { success: false, messages: [], error };
    }

    try {
      // Send files first
      if (params.attachedFiles.length > 0) {
        await this.sendFileMessages(
          params.conversationId,
          params.attachedFiles,
        );
      }

      // Send text message if present
      if (params.userMessage.trim()) {
        await this.sendTextMessage(
          params.conversationId,
          params.userMessage,
          params.attachedTags,
        );
      }

      const messages: ChatMessage[] = [];

      // Add file messages
      if (params.attachedFiles.length > 0) {
        messages.push(...this.createFileMessages(params.attachedFiles));
      }

      // Add text message
      if (params.userMessage.trim()) {
        messages.push(
          this.createTextMessage(params.userMessage, params.attachedTags),
        );
      }

      const result: MessageProcessingResult = {
        success: true,
        messages,
      };

      params.onSuccess?.(result);
      return result;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";

      // Store retry context
      this.lastFailedMessage = {
        conversationId: params.conversationId,
        userMessage: params.userMessage,
        attachedFiles: params.attachedFiles,
        attachedTags: params.attachedTags,
        timestamp: new Date(),
        error: errorMessage,
      };

      params.onError?.(errorMessage);
      return { success: false, messages: [], error: errorMessage };
    }
  }

  // ========================================
  // TRANSFORMATION & PARSING
  // ========================================

  /**
   * Transform raw messages from API to ChatMessage format
   */
  async transformLoadedMessages(messages: any[]): Promise<ChatMessage[]> {
    return Promise.all(
      messages.map(async (msg: any) => {
        // Convert Firestore timestamp to Date
        let timestamp: Date | undefined;
        if (msg.createdAt) {
          // Handle Firestore timestamp format
          if (typeof msg.createdAt.seconds === "number") {
            timestamp = new Date(msg.createdAt.seconds * 1000);
          } else if (typeof msg.createdAt._seconds === "number") {
            timestamp = new Date(msg.createdAt._seconds * 1000);
          } else {
            timestamp = new Date(msg.createdAt);
          }
        }

        // Extract file info and GCS URL from attachments
        let fileInfo: any = undefined;
        let messageType: "text" | "file" | "system" = "text";

        if (msg.attachments && msg.attachments.length > 0) {
          const attachment = msg.attachments[0];
          messageType = "file";

          // Try to extract file extension from name or URL
          const fileName = attachment.name || attachment.filename || "file";
          const extension = fileName.includes(".")
            ? fileName.substring(fileName.lastIndexOf("."))
            : "";

          fileInfo = {
            name: fileName,
            size: attachment.size || 0,
            type: attachment.type || "application/octet-stream",
            extension: extension,
            gcsUrl: attachment.gcsUrl || attachment.url,
          };
        }

        // Handle content - could be string or object with text/citations/textRefinements
        return {
          role: msg.role === "user" ? "user" : "llm",
          content:
            typeof msg.content === "string"
              ? { text: msg.content }
              : {
                  ...msg.content,
                  citations:
                    msg.content?.citations instanceof Map
                      ? msg.content.citations
                      : new Map(Object.entries(msg.content?.citations ?? {})),
                },
          timestamp: timestamp || new Date(),
          type: messageType,
          fileInfo,
          attachedTags: msg.attachedTags || undefined,
        };
      }),
    );
  }

  /**
   * Parse citations from HTML content and return citation map
   */
  parseCitationsFromContent(htmlContent: string): Map<string, number> {
    const citations = new Map<string, number>();
    let citationCounter = 1;

    // Extract citations from data-citation attributes in HTML
    const citationRegex = /data-citation="([^"]+)"/g;
    let match;

    while ((match = citationRegex.exec(htmlContent)) !== null) {
      const citation = match[1];
      if (!citations.has(citation)) {
        citations.set(citation, citationCounter++);
      }
    }

    return citations;
  }

  // ========================================
  // RENDERING & DISPLAY
  // ========================================

  /**
   * Process TagChatResponse to render all content types (tables and text) with proper routing
   */
  renderTagChatContent(response: TagChatResponse): {
    html: string;
    citations: Map<string, number> | null;
  } {
    if (!response.updated_tags || response.updated_tags.length === 0) {
      return { html: "<p>No updates available</p>", citations: null };
    }

    this._currentCitations = new Map();
    let citationCounter = 1;
    let html = "";

    response.updated_tags.forEach((tag) => {
      if (response.updated_tags.length > 1) {
        html += `<div class="tag-header">Tag: ${escapeHtml(tag.name || tag.id)}</div>`;
      }

      tag.content.forEach((content: UpdatedTagContent) => {
        if (content.shapeType === "table" || content.shapeType === "chart") {
          // Render table suggestions directly in the chat
          const tableHtml = this.renderTableFromTagContent(
            content,
            citationCounter,
          );
          html += tableHtml.html;
          citationCounter = tableHtml.nextCitationCounter;
        } else if (content.shapeType === "chart") {
          // For charts, show a summary - the actual chart data is handled by semantic data
          html += `<p><strong>Chart Updated:</strong> ${content.series?.length || 0} data series updated</p>`;
        } else if (content.shapeType === "text") {
          // For text, show a summary - the actual text diffs are handled by the TextDiff component
          const changeCount =
            content.suggestions?.reduce(
              (count, group) =>
                count +
                group.filter((s) => s.oldValue && s.oldValue !== s.value)
                  .length,
              0,
            ) || 0;
          html += `<p><strong>Text Updated:</strong> ${changeCount} change${changeCount !== 1 ? "s" : ""} suggested</p>`;
        }
      });
    });

    return {
      html: html || "<p>No content available</p>",
      citations: this._currentCitations,
    };
  }

  /**
   * Convert AutoCompleteResponse to unified TagChatSemanticData format
   */
  convertAutoCompleteToSemantic(
    response: AutoCompleteResponse,
  ): TagChatSemanticData {
    if (!response.suggestions || response.suggestions.length === 0) {
      return {
        schemaVersion: 1,
        summary: "No table updates available",
        hasUpdates: false,
        updatedTagsCount: 0,
        totalChanges: 0,
        tables: [],
        charts: [],
        textDiffs: [],
        textRefinements: [],
      };
    }

    // Calculate dimensions
    const rowCount = response.suggestions.length;
    const colCount = response.suggestions[0]?.length || 0;

    // Flatten suggestions into cell format
    const cells: any[] = [];
    let changeCount = 0;

    response.suggestions.forEach((row, rowIndex) => {
      row.forEach((cell, colIndex) => {
        const cellValue = typeof cell === "object" ? cell.value : cell;
        const citation = typeof cell === "object" ? cell.citation : null;

        cells.push({
          rowIndex,
          colIndex,
          value: cellValue || "",
          citation: citation || undefined,
        });

        if (cellValue) changeCount++;
      });
    });

    return {
      schemaVersion: 1,
      summary: `1 table updated with ${changeCount} changes`,
      hasUpdates: changeCount > 0,
      updatedTagsCount: 1,
      totalChanges: changeCount,
      tables: [
        {
          metadata: {
            tagName: "Table Updates",
          },
          rowCount,
          colCount,
          cells,
        },
      ],
      charts: [],
      textDiffs: [],
      textRefinements: [],
    };
  }

  /**
   * Render table content from TagChatResponse format
   */
  private renderTableFromTagContent(
    content: UpdatedTagContent,
    _startCitationCounter: number,
  ): { html: string; nextCitationCounter: number } {
    const rows = content.suggestions ?? [];
    const citations = this._currentCitations ?? new Map<string, number>();
    const cells = rows.flatMap((row, rowIndex) =>
      row.map((cell, colIndex) => ({ ...cell, rowIndex, colIndex })),
    );
    const html = renderTable(
      cells,
      rows.length,
      Math.max(0, ...rows.map((row) => row.length)),
      citations,
    );
    return { html, nextCitationCounter: citations.size + 1 };
  }

  /**
   * Render content from semantic data (for loaded conversations) - handles both tables and text diffs
   */
  renderFromSemanticData(data: TagChatSemanticData): {
    html: string;
    citations: Map<string, number> | null;
  } {
    if (
      (!data.tables || data.tables.length === 0) &&
      (!data.charts || data.charts.length === 0) &&
      (!data.textDiffs || data.textDiffs.length === 0)
    ) {
      return { html: "<p>No content available</p>", citations: null };
    }

    this._currentCitations = new Map();
    let citationCounter = 1;
    let html = "";

    // Process tables only if no charts specified (for separate rendering)
    if (
      data.tables &&
      data.tables.length > 0 &&
      (!data.charts || data.charts.length === 0)
    ) {
      const tablesResult = this.renderTablesFromSemanticData(data);
      html += tablesResult.html;
      citationCounter = tablesResult.nextCitationCounter;
    }

    // Process charts only if no tables specified (for separate rendering)
    if (
      data.charts &&
      data.charts.length > 0 &&
      (!data.tables || data.tables.length === 0)
    ) {
      const chartsResult = this.renderChartsFromSemanticData(
        data,
        citationCounter,
      );
      html += chartsResult.html;
      citationCounter = chartsResult.nextCitationCounter;
    }

    // If both tables and charts are present, render both (legacy support)
    if (
      data.tables &&
      data.tables.length > 0 &&
      data.charts &&
      data.charts.length > 0
    ) {
      const tablesResult = this.renderTablesFromSemanticData(data);
      html += tablesResult.html;
      citationCounter = tablesResult.nextCitationCounter;

      const chartsResult = this.renderChartsFromSemanticData(
        data,
        citationCounter,
      );
      html += chartsResult.html;
      citationCounter = chartsResult.nextCitationCounter;
    }

    return {
      html: html || "<p>No content available</p>",
      citations: this._currentCitations,
    };
  }

  /**
   * Render only tables from semantic data
   */
  private renderTablesFromSemanticData(data: TagChatSemanticData): {
    html: string;
    nextCitationCounter: number;
  } {
    const citations = this._currentCitations ?? new Map<string, number>();
    const html = (data.tables ?? [])
      .map((table) => {
        const title =
          data.tables.length > 1
            ? `<div class="table-header">${escapeHtml(table.metadata.tagName)}</div>`
            : "";
        return (
          title +
          renderTable(table.cells, table.rowCount, table.colCount, citations)
        );
      })
      .join("");
    return { html, nextCitationCounter: citations.size + 1 };
  }

  private renderChartsFromSemanticData(
    data: TagChatSemanticData,
    _startCitationCounter = 1,
  ): { html: string; nextCitationCounter: number } {
    const citations = this._currentCitations ?? new Map<string, number>();
    const html = (data.charts ?? [])
      .map((chart) => {
        const title =
          data.charts.length > 1
            ? `<div class="table-header">${escapeHtml(chart.metadata.tagName)}</div>`
            : "";
        return (
          title +
          renderTable(
            chart.excelCells,
            chart.rowCount,
            chart.colCount,
            citations,
          )
        );
      })
      .join("");
    return { html, nextCitationCounter: citations.size + 1 };
  }

  /**
   * Re-render a chat message if it contains semantic tag-chat data
   * Useful for applying new rendering logic to historical conversations
   */
  reRenderMessageIfNeeded(message: ChatMessage): ChatMessage {
    // Check if this message has semantic tag-chat data
    if (
      message.content.tagChatData &&
      "schemaVersion" in message.content.tagChatData
    ) {
      const semanticData = message.content.tagChatData as TagChatSemanticData;

      // Re-render tables from semantic data
      const { html: renderedTables, citations } =
        this.renderFromSemanticData(semanticData);

      // Combine summary with newly rendered tables
      let newContent = semanticData.summary;
      if (renderedTables.trim()) {
        newContent += "\n\n" + renderedTables;
      }

      // Add text refinements if any
      if (semanticData.textRefinements.length > 0) {
        newContent += "\n\n## Suggested Text Improvements\n\n";

        for (const refinement of semanticData.textRefinements) {
          newContent += `**Original:** "${refinement.originalText}"\n`;
          newContent += `**Suggested:** "${refinement.suggestedText}"\n`;
          newContent += `**Reason:** ${refinement.reasoning}\n\n`;
        }
      }

      // Return updated message
      return {
        ...message,
        content: {
          ...message.content,
          text: newContent,
          citations: citations || message.content.citations,
        },
      };
    }

    // Return original message if no semantic data
    return message;
  }

  /**
   * Format a single citation for display
   */
  formatCitation(citation: string, number: number): string {
    return `[${number}] ${citation}`;
  }

  /**
   * Get current citations from last render operation
   */
  getCurrentCitations(): Map<string, number> | null {
    return this._currentCitations;
  }

  // ========================================
  // DISPLAY LOGIC & CONDITIONS
  // ========================================

  /**
   * Determine if citations should be shown for a message
   */
  shouldShowCitations(message: ChatMessage): boolean {
    return !!(message.content.citations && message.content.citations.size > 0);
  }

  /**
   * Determine if text refinements should be shown for a message
   */
  shouldShowTextRefinements(message: ChatMessage): boolean {
    return !!(
      message.content.textRefinements &&
      message.content.textRefinements.length > 0
    );
  }

  shouldShowTextDiffs(message: ChatMessage): boolean {
    return !!(
      message.content.tagChatData &&
      message.content.tagChatData.textDiffs &&
      message.content.tagChatData.textDiffs.length > 0
    );
  }

  // ========================================
  // ERROR HANDLING & RETRY
  // ========================================

  /**
   * Create an error message with retry context
   */
  createErrorMessageWithRetry(
    error: string,
    context: RetryContext,
  ): {
    message: ChatMessage;
    canRetry: boolean;
    retryContext: RetryContext;
  } {
    const errorMessage: ChatMessage = {
      role: "llm",
      content: {
        text: `❌ ${error}`,
      },
      timestamp: new Date(),
      type: "system",
    };

    return {
      message: errorMessage,
      canRetry: true,
      retryContext: context,
    };
  }

  /**
   * Get the last failed message for retry
   */
  getLastFailedMessage(): RetryContext | null {
    return this.lastFailedMessage;
  }

  /**
   * Clear the last failed message
   */
  clearLastFailedMessage(): void {
    this.lastFailedMessage = null;
  }

  /**
   * Retry sending the last failed message
   */
  async retryLastFailedMessage(): Promise<MessageProcessingResult> {
    if (!this.lastFailedMessage) {
      return {
        success: false,
        messages: [],
        error: "No failed message to retry",
      };
    }

    const context = this.lastFailedMessage;
    this.lastFailedMessage = null; // Clear before retry

    return this.processMessageSending({
      conversationId: context.conversationId,
      userMessage: context.userMessage,
      attachedFiles: context.attachedFiles,
      attachedTags: context.attachedTags,
    });
  }

  /**
   * Remove error messages from message list
   */
  removeErrorMessages(messages: ChatMessage[]): ChatMessage[] {
    return messages.filter(
      (msg) => msg.type !== "system" || !msg.content.text.startsWith("❌"),
    );
  }

  /**
   * Show success toast
   */
  showSuccessToast(message: string): void {
    showToast(message, "success");
  }

  /**
   * Show error toast
   */
  showErrorToast(message: string): void {
    showToast(message, "error");
  }
}
