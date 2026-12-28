import { ENDPOINTS } from "../../constants.js";
import type { AttachedTag, ChatMessage } from "../../types.js";
import { ApiCore } from "./core.js";

type Attachment = Omit<NonNullable<ChatMessage["fileInfo"]>, "extension">;

export interface SavedMessage {
  role: string;
  content:
    | string
    | (Omit<ChatMessage["content"], "citations"> & {
        citations?: Record<string, number> | null;
      });
  createdAt?: string | { seconds: number } | { _seconds: number };
  attachments?: Array<
    Partial<Attachment> & { filename?: string; url?: string }
  >;
  attachedTags?: AttachedTag[];
}

export class ConversationsApi {
  static async createConversation(
    title: string,
  ): Promise<{ id: string; userId: string; title: string }> {
    const response = await ApiCore.authenticatedFetch(ENDPOINTS.CONVERSATIONS, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title }),
    });
    return response.json();
  }

  static async addMessage(
    conversationId: string,
    content: string | ChatMessage["content"],
    role: "user" | "assistant",
    attachments: Attachment[] = [],
    attachedTags: AttachedTag[] = [],
  ): Promise<SavedMessage> {
    const contentPayload =
      typeof content === "string"
        ? { text: content }
        : {
            ...content,
            citations: content.citations
              ? Object.fromEntries(content.citations)
              : null,
          };

    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.CONVERSATIONS}/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: contentPayload,
          role,
          attachments,
          attachedTags,
        }),
      },
    );
    return response.json();
  }

  static async getConversations(
    workspaceId: string,
    limit: number = 50,
  ): Promise<{
    conversations: Array<{
      id: string;
      title: string;
      createdAt: string;
      userId: string;
    }>;
  }> {
    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.CONVERSATIONS}?workspaceId=${encodeURIComponent(workspaceId)}&limit=${limit}`,
      {
        method: "GET",
      },
    );

    return response.json();
  }

  static async getMessages(
    conversationId: string,
  ): Promise<{ messages: SavedMessage[] }> {
    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.CONVERSATIONS}/${conversationId}/messages`,
      {
        method: "GET",
      },
    );
    return response.json();
  }
}
