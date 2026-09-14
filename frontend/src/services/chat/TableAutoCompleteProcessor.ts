// ABOUTME: Handles table autocomplete and text refinements when no tags are attached
// ABOUTME: Manages PowerPoint table context, slide text, and parallel API calls for autocomplete and refinements

import type {
  AutoCompleteResponse,
  ChatMessage,
  FileUpload as FileUploadType,
  TextRefinementResponse,
} from "../../types.js";
import {
  AutocompleteApi,
  ConversationsApi,
  TextRefinementApi,
} from "../api/index.js";
import { UnifiedOfficeService } from "../unified-office-service.js";
import { MessageService } from "./MessageService.js";

export class TableAutoCompleteProcessor {
  private static instance: TableAutoCompleteProcessor;
  private messageService = MessageService.getInstance();
  private _currentCitations: Map<string, number> | null = null;

  private constructor() {}

  static getInstance(): TableAutoCompleteProcessor {
    if (!TableAutoCompleteProcessor.instance) {
      TableAutoCompleteProcessor.instance = new TableAutoCompleteProcessor();
    }
    return TableAutoCompleteProcessor.instance;
  }

  /**
   * Processes table autocomplete and text refinements when no tags are attached
   */
  async processTableAutoComplete(
    userMessage: string,
    attachedFiles: FileUploadType[],
  ): Promise<ChatMessage> {
    try {
      // Get both table context and slide text from PowerPoint
      const [tableContext, slideText] = await Promise.all([
        UnifiedOfficeService.getTableContext(),
        UnifiedOfficeService.getSlideText(),
      ]);

      // Make both API calls in parallel
      const firstFile = attachedFiles[0];
      const [tableResponse, textRefinementsResponse] = await Promise.allSettled(
        [
          // Table autocomplete call
          AutocompleteApi.fetchSuggestions(
            tableContext?.llmData || null,
            userMessage,
            firstFile?.gcsUrl ? undefined : firstFile?.file,
            firstFile?.gcsUrl,
          ),
          // Text refinements call
          TextRefinementApi.fetchTextRefinements(
            slideText,
            userMessage,
            firstFile?.gcsUrl ? undefined : firstFile?.file,
            firstFile?.gcsUrl,
          ),
        ],
      );

      // Handle table response
      let tableResult: AutoCompleteResponse;
      if (tableResponse.status === "fulfilled") {
        tableResult = tableResponse.value;
      } else {
        console.error("Table API call failed:", tableResponse.reason);
        tableResult = { suggestions: [] };
      }

      // Handle text refinements response
      let textRefinementsResult: TextRefinementResponse | null = null;
      if (textRefinementsResponse.status === "fulfilled") {
        textRefinementsResult = textRefinementsResponse.value;
      } else {
        console.error(
          "Text refinements API call failed:",
          textRefinementsResponse.reason,
        );
        // Don't show error to user for text refinements - it's optional
      }

      // Process table response
      let semanticData: any = null;
      let responseContent: string;

      if (typeof tableResult === "string") {
        responseContent = tableResult;
      } else if (tableResult && tableResult.suggestions) {
        // Convert AutoCompleteResponse to semantic data
        semanticData =
          this.messageService.convertAutoCompleteToSemantic(tableResult);
        responseContent = semanticData.summary;

        // Get citations from semantic data rendering
        const { citations } =
          this.messageService.renderFromSemanticData(semanticData);
        this._currentCitations = citations;
      } else {
        responseContent = "No table suggestions available";
      }

      // Create assistant message with semantic data storage
      const assistantMessage: ChatMessage = {
        role: "llm" as const,
        content: semanticData
          ? {
              text: responseContent,
              tagChatData: semanticData,
              citations: this._currentCitations,
              textRefinements: textRefinementsResult?.refinements || [],
            }
          : {
              text: responseContent,
              textRefinements: textRefinementsResult?.refinements || [],
            },
        timestamp: new Date(),
        type: "text" as const,
      };

      return assistantMessage;
    } catch (error) {
      console.error("Table autocomplete processing error:", error);
      throw error; // Re-throw to be handled by calling method
    }
  }

  /**
   * Sets current citations for table responses
   */
  setCitations(citations: Map<string, number>): void {
    this._currentCitations = citations;
  }

  /**
   * Gets current citations
   */
  getCitations(): Map<string, number> | null {
    return this._currentCitations;
  }

  /**
   * Clears current citations
   */
  clearCitations(): void {
    this._currentCitations = null;
  }

  /**
   * Validates if table autocomplete should be used
   */
  shouldUseTableAutoComplete(attachedTags: any[]): boolean {
    return attachedTags.length === 0;
  }

  /**
   * Gets PowerPoint context for table processing
   */
  async getPowerPointContext(): Promise<{
    tableContext: any;
    slideText: string | { shapes: any[]; source: string; hasText: boolean };
  }> {
    try {
      const [tableContext, slideText] = await Promise.all([
        UnifiedOfficeService.getTableContext(),
        UnifiedOfficeService.getSlideText(),
      ]);

      return {
        tableContext: tableContext?.llmData || null,
        slideText: slideText || "",
      };
    } catch (error) {
      console.error("Failed to get PowerPoint context:", error);
      return {
        tableContext: null,
        slideText: "",
      };
    }
  }

  /**
   * Makes parallel API calls for table suggestions and text refinements
   */
  async makeParallelApiCalls(
    tableContext: any,
    slideText: string,
    userMessage: string,
    firstFile?: FileUploadType,
  ): Promise<{
    tableResult: AutoCompleteResponse;
    textRefinementsResult: TextRefinementResponse | null;
  }> {
    const [tableResponse, textRefinementsResponse] = await Promise.allSettled([
      // Table autocomplete call
      AutocompleteApi.fetchSuggestions(
        tableContext,
        userMessage,
        firstFile?.gcsUrl ? undefined : firstFile?.file,
        firstFile?.gcsUrl,
      ),
      // Text refinements call
      TextRefinementApi.fetchTextRefinements(
        slideText,
        userMessage,
        firstFile?.gcsUrl ? undefined : firstFile?.file,
        firstFile?.gcsUrl,
      ),
    ]);

    // Handle table response
    let tableResult: AutoCompleteResponse;
    if (tableResponse.status === "fulfilled") {
      tableResult = tableResponse.value;
    } else {
      console.error("Table API call failed:", tableResponse.reason);
      tableResult = { suggestions: [] };
    }

    // Handle text refinements response
    let textRefinementsResult: TextRefinementResponse | null = null;
    if (textRefinementsResponse.status === "fulfilled") {
      textRefinementsResult = textRefinementsResponse.value;
    } else {
      console.error(
        "Text refinements API call failed:",
        textRefinementsResponse.reason,
      );
      // Don't show error to user for text refinements - it's optional
      textRefinementsResult = null;
    }

    return { tableResult, textRefinementsResult };
  }

  /**
   * Formats table and text refinements into assistant message content
   */
  formatAssistantMessageContent(
    tableResult: AutoCompleteResponse,
    textRefinementsResult: TextRefinementResponse | null,
  ): any {
    // Process table response
    let responseContent: string;
    let isTableResponse = false;

    if (typeof tableResult === "string") {
      responseContent = tableResult;
    } else if (tableResult && tableResult.suggestions) {
      let { html, citations } = this.messageService.renderFromSemanticData(
        this.messageService.convertAutoCompleteToSemantic(tableResult),
      );
      responseContent = html;
      this._currentCitations = citations;
      isTableResponse = true;
    } else {
      responseContent = "No table suggestions available";
    }

    // Return content with citations and text refinements
    return isTableResponse && this._currentCitations
      ? {
          text: responseContent,
          citations: this._currentCitations,
          textRefinements: textRefinementsResult?.refinements || [],
        }
      : {
          text: responseContent,
          textRefinements: textRefinementsResult?.refinements || [],
        };
  }

  /**
   * Sends assistant response to backend
   */
  async sendAssistantResponse(
    conversationId: string,
    assistantMessage: ChatMessage,
  ): Promise<void> {
    try {
      await ConversationsApi.addMessage(
        conversationId,
        assistantMessage.content,
        "assistant",
        [],
      );
    } catch (error) {
      console.error(
        "Failed to send table autocomplete response to backend:",
        error,
      );
      // Don't throw here as the message is already in UI - just log the error
    }
  }
}
