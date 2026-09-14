// ABOUTME: Handles tag-based chat processing and PowerPoint content integration
// ABOUTME: Manages tag data preparation, API calls, and response processing

import { showToast } from "../../components/ui/Toast.js";
import type { ChatMessage, FileUpload as FileUploadType } from "../../types.js";
import type { AttachedTag } from "../../types/chat.js";
import { generateSmartTagTitle } from "../../utils/tag-utils.js";
import { apiService } from "../api-service.js";
import {
  ConversationsApi,
  LinkedFile,
  ProgressUpdate,
  Tag,
  TagChatApi,
  TagChatResponse,
} from "../api/index.js";
import { appStore } from "../store.js";
import { UnifiedOfficeService } from "../unified-office-service.js";

export class TagProcessor {
  private static instance: TagProcessor;

  private constructor() {}

  static getInstance(): TagProcessor {
    if (!TagProcessor.instance) {
      TagProcessor.instance = new TagProcessor();
    }
    return TagProcessor.instance;
  }

  /**
   * Processes tag-based message sending with progress updates
   */
  async processTagBasedMessage(
    userMessage: string,
    attachedFiles: FileUploadType[],
    attachedTags: AttachedTag[],
    allTags: any[],
    allFiles: any[],
    onProgress?: (update: ProgressUpdate) => void,
  ): Promise<ChatMessage> {
    try {
      // Prepare tags data from attached tags
      const tags = this.prepareTagsData(attachedTags, allTags);

      // Prepare linked files from attached files and tag-linked files
      const linkedFiles = this.prepareLinkedFiles(
        attachedFiles,
        attachedTags,
        allTags,
        allFiles,
      );

      // Call the tag-chat API
      const request = {
        user_text: userMessage,
        tags: tags,
        linked_files: linkedFiles,
      };

      // Use progress version if callback provided, otherwise use regular version
      const response = onProgress
        ? await TagChatApi.fetchTagChatWithProgress(request, onProgress)
        : await TagChatApi.fetchTagChat(request);

      // Process and return the response as a chat message
      return this.processTagChatResponse(response);
    } catch (error) {
      console.error("Tag-based chat error:", error);
      throw error; // Re-throw to be handled by calling method
    }
  }

  /**
   * Prepares tag data from attached tags
   */
  private prepareTagsData(attachedTags: AttachedTag[], allTags: any[]): Tag[] {
    return attachedTags.map((attachedTag) => {
      const fullTag = allTags.find((tag) => tag.id === attachedTag.id);
      if (!fullTag) {
        throw new Error(`Tag ${attachedTag.id} not found in current tags`);
      }

      // Debug logging to see what's in the full tag

      return {
        id: fullTag.id,
        name: fullTag.name,
        content: fullTag.content || [],
        slideMetadata: fullTag.slideMetadata,
      };
    });
  }

  /**
   * Prepares linked files from attached files and tag-linked files
   */
  private prepareLinkedFiles(
    attachedFiles: FileUploadType[],
    attachedTags: AttachedTag[],
    allTags: any[],
    allFiles: any[],
  ): LinkedFile[] {
    const linkedFiles: LinkedFile[] = [];

    // Add directly attached files
    for (const fileUpload of attachedFiles) {
      if (fileUpload.gcsUrl) {
        linkedFiles.push({
          id: `upload-${fileUpload.name}`,
          name: fileUpload.name,
          gcsUrl: fileUpload.gcsUrl,
        });
      }
    }

    // Add files linked to attached tags
    for (const attachedTag of attachedTags) {
      const fullTag = allTags.find((tag) => tag.id === attachedTag.id);
      if (fullTag && fullTag.fileIds) {
        for (const fileId of fullTag.fileIds) {
          const linkedFile = allFiles.find((file) => file.id === fileId);
          if (
            linkedFile &&
            linkedFile.gcsUrl &&
            !linkedFiles.some((f) => f.id === fileId)
          ) {
            linkedFiles.push({
              id: linkedFile.id,
              name: linkedFile.name,
              gcsUrl: linkedFile.gcsUrl,
            });
          }
        }
      }
    }

    return linkedFiles;
  }

  /**
   * Processes tag chat response and creates assistant message
   */
  private processTagChatResponse(response: TagChatResponse): ChatMessage {
    let responseContent = "";
    let hasUpdates = false;

    // Check for API error first
    if (response.error) {
      responseContent = `❌ **Processing Error**\\n\\n${response.error}\\n\\nPlease check your source data or try a different approach.`;
      return {
        role: "llm" as const,
        content: {
          text: responseContent,
          tagChatData: undefined,
        },
        timestamp: new Date(),
        type: "text" as const,
      };
    }

    // Process updated tags
    if (response.updated_tags && response.updated_tags.length > 0) {
      for (const updatedTag of response.updated_tags) {
        let tagHasUpdates = false;
        let tagErrors: string[] = [];

        for (const contentItem of updatedTag.content || []) {
          // Check for individual content item errors
          if (contentItem.error) {
            tagErrors.push(
              `${contentItem.shapeType} (${contentItem.shapeId}): ${contentItem.error}`,
            );
            continue;
          }

          if (contentItem.suggestions && contentItem.suggestions.length > 0) {
            if (!tagHasUpdates) {
              if (!hasUpdates) {
                responseContent += "## Updated Data\\n\\n";
                hasUpdates = true;
              }
              responseContent += `### ${updatedTag.name || "Tag Content"}\\n\\n`;
              tagHasUpdates = true;
            }

            responseContent += "**Changes made:**\\n";

            // Iterate through suggestions (2D array matching table structure)
            contentItem.suggestions.forEach((row: any[], rowIndex: number) => {
              row.forEach((cell: any, colIndex: number) => {
                if (cell.oldValue !== cell.value && cell.citation) {
                  responseContent += `- Row ${rowIndex + 1}, Column ${colIndex + 1}: `;
                  responseContent += `"${cell.oldValue}" → "${cell.value}"`;
                  if (cell.citation) {
                    responseContent += ` (Source: ${cell.citation})`;
                  }
                  responseContent += "\\n";
                }
              });
            });
            responseContent += "\\n";
          }
        }

        // Add error information if present
        if (tagErrors.length > 0) {
          responseContent += `\\n**Processing Issues for ${updatedTag.name || "this content"}:**\\n`;
          tagErrors.forEach((error) => {
            responseContent += `- ${error}\\n`;
          });
          responseContent += "\\n";
        }
      }
    }

    // Fallback if no content and no errors
    if (!hasUpdates && !response.error) {
      responseContent =
        "Analysis complete. No updates or text refinements were suggested based on the current data and reference files.";
    }

    // Create assistant message
    return {
      role: "llm" as const,
      content: {
        text: responseContent,
        tagChatData: undefined, // TagProcessor doesn't extract semantic data - handled by ChatInterface
      },
      timestamp: new Date(),
      type: "text" as const,
    };
  }

  /**
   * Handles PowerPoint content tagging
   */
  async tagPowerPointSelection(): Promise<void> {
    const userWorkspaceId = appStore.get().userWorkspaceId;
    if (!userWorkspaceId) {
      showToast("No workspace available for tagging", "error");
      return;
    }

    try {
      // Get selected content from PowerPoint using UnifiedOfficeService
      const selectedContent = await UnifiedOfficeService.getSelectedContent();

      // Handle new API response format
      if (!selectedContent || selectedContent.type !== "SELECTED_CONTENT") {
        showToast(
          "Failed to get content from PowerPoint. Please try again.",
          "error",
        );
        return;
      }

      // Check for no selection
      if ("success" in selectedContent.data && !selectedContent.data.success) {
        showToast(
          "No content selected in PowerPoint. Please select some text, tables, or shapes first.",
          "info",
        );
        return;
      }

      // Extract content from new format
      const { slideMetadata, shapes } = selectedContent.data as {
        slideMetadata: any;
        shapes: any[];
      };

      // Filter out shapes with empty content
      const shapesWithContent = shapes.filter(
        (shape) => !this.isShapeContentEmpty(shape),
      );

      // Check if any content remains after filtering
      if (shapesWithContent.length === 0) {
        showToast(
          "No content found in selected shapes. Please select shapes with text, tables, charts, or images.",
          "info",
        );
        return;
      }

      // Generate smart tag title using slide and shape data
      const smartTitle = generateSmartTagTitle({
        slideMetadata: slideMetadata,
        shapes: shapesWithContent,
      });

      // Create enhanced tag data with the selected content
      const tagData = {
        name: smartTitle,
        label: `Tagged Selection ${new Date().toLocaleTimeString()}`,
        content: shapesWithContent,
        source: "PowerPoint",
        createdAt: new Date().toISOString(),
        slideMetadata: slideMetadata,
        contentType: this.determineContentType(shapesWithContent),
      };

      await apiService.createTag(userWorkspaceId, tagData);

      const contentSummary = this.generateContentSummary(shapesWithContent);
      showToast(
        `Successfully tagged ${contentSummary} from PowerPoint`,
        "success",
      );
    } catch (error) {
      console.error("Error tagging selection:", error);
      showToast("Failed to tag selection. Please try again.", "error");
    }
  }

  /**
   * Checks if a shape has empty content
   */
  private isShapeContentEmpty(shape: any): boolean {
    if (!shape.content) return true;

    switch (shape.shapeType) {
      case "text":
        // Text is empty if null, undefined, empty string, or only whitespace
        return (
          !shape.content ||
          typeof shape.content !== "string" ||
          shape.content.trim() === ""
        );

      case "table":
        // Table is empty if no content array or all cells are empty
        if (!Array.isArray(shape.content) || shape.content.length === 0)
          return true;
        return shape.content.every(
          (row: any[]) =>
            !Array.isArray(row) ||
            row.length === 0 ||
            row.every(
              (cell) =>
                !cell ||
                (typeof cell === "string" && cell.trim() === "") ||
                (typeof cell === "object" &&
                  (!cell.text || cell.text.trim() === "")),
            ),
        );

      case "chart":
        // Chart is empty if no content or invalid chart data
        if (!shape.content || typeof shape.content !== "object") return true;
        // Check if chart has data (series, cells, etc.)
        return (
          !shape.content.series &&
          !shape.content.cells &&
          !shape.content.rowCount
        );

      case "image":
        // Images are never considered empty (they have visual content)
        return false;

      case "other":
        // Other shapes are empty if they have no content or empty string content
        return (
          !shape.content ||
          (typeof shape.content === "string" && shape.content.trim() === "")
        );

      default:
        // For unknown types, consider empty if no content or empty string
        return (
          !shape.content ||
          (typeof shape.content === "string" && shape.content.trim() === "")
        );
    }
  }

  /**
   * Determines the primary content type of selected shapes
   */
  private determineContentType(shapes: any[]): string {
    if (shapes.length === 0) return "unknown";

    const shapeTypes = shapes.map((shape) => shape.shapeType);

    if (shapeTypes.includes("table")) return "table";
    if (shapeTypes.includes("chart")) return "chart";
    if (shapeTypes.includes("image")) return "image";
    if (shapeTypes.includes("text")) return "text";

    return "mixed";
  }

  /**
   * Generates a human-readable summary of selected content
   */
  private generateContentSummary(shapes: any[]): string {
    if (shapes.length === 0) return "content";

    const shapeTypes = shapes.map((shape) => shape.shapeType);
    const uniqueTypes = [...new Set(shapeTypes)];

    if (uniqueTypes.length === 1) {
      const type = uniqueTypes[0];
      const count = shapes.length;

      if (type === "table") return count === 1 ? "table" : `${count} tables`;
      if (type === "chart") return count === 1 ? "chart" : `${count} charts`;
      if (type === "image") return count === 1 ? "image" : `${count} images`;
      if (type === "text")
        return count === 1 ? "text shape" : `${count} text shapes`;
    }

    return `${shapes.length} shapes`;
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
        assistantMessage.content.text,
        "assistant",
        [],
      );
    } catch (error) {
      console.error("Failed to send assistant response to backend:", error);
      // Don't throw here as the message is already in UI - just log the error
    }
  }
}
