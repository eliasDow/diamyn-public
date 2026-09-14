// ABOUTME: Conversation API service for conversation management and messaging
// ABOUTME: Handles conversation CRUD, message management, and workspace integration

import { ENDPOINTS } from "../../constants.js";
import type { ChatMessage, TextRefinement } from "../../types.js";
import { ApiCore } from "./core.js";

export class ConversationsApi {
  /**
   * Create conversation with authentication (standalone)
   */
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

  /**
   * Add message to conversation
   */
  static async addMessage(
    conversationId: string,
    content:
      | string
      | {
          text: string;
          citations?: Map<string, number> | null;
          textRefinements?: TextRefinement[];
          tagChatData?: import("../../types.js").TagChatSemanticData;
        },
    role: "user" | "assistant",
    attachments: any[] = [],
    attachedTags: import("../../types.js").AttachedTag[] = [],
  ): Promise<ChatMessage> {
    // Prepare content object for backend
    let contentPayload: any;
    if (typeof content === "string") {
      contentPayload = { text: content };
    } else {
      contentPayload = {
        text: content.text,
        citations: content.citations
          ? Object.fromEntries(content.citations)
          : null,
        textRefinements: content.textRefinements || null,
        tagChatData: content.tagChatData || null,
      };
    }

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

  /**
   * Get conversations list with authentication
   */
  static async getConversations(limit: number = 50): Promise<{
    conversations: Array<{
      id: string;
      title: string;
      createdAt: string;
      userId: string;
    }>;
  }> {
    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.CONVERSATIONS}?limit=${limit}`,
      {
        method: "GET",
      },
    );

    const responseText = await response.text();

    try {
      return JSON.parse(responseText);
    } catch (parseError) {
      console.error("JSON parse error:", parseError);
      console.error("Response text that failed to parse:", responseText);
      throw new Error("Invalid JSON response from server");
    }
  }

  /**
   * Get messages for a conversation
   */
  static async getMessages(
    conversationId: string,
  ): Promise<{ messages: any[] }> {
    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.CONVERSATIONS}/${conversationId}/messages`,
      {
        method: "GET",
      },
    );
    return response.json();
  }
}
