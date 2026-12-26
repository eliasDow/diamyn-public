import type { ChatMessage, FileUpload as FileUploadType } from "../../types.js";
import type { AttachedTag } from "../../types.js";
import { ConversationsApi } from "../api/conversations.js";

export class MessageService {
  private static instance: MessageService;

  private constructor() {}

  static getInstance(): MessageService {
    if (!MessageService.instance) {
      MessageService.instance = new MessageService();
    }
    return MessageService.instance;
  }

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
}
