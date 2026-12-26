import { ConversationsApi } from "./api/conversations.js";
import { addConversationToUserWorkspace } from "./api/userWorkspace.js";
import { MessageService } from "./chat/MessageService.js";
import { NavigationService } from "./navigation.service.js";
import { UnifiedOfficeService } from "./unified-office-service.js";

export class ConversationService {
  private static instance = new ConversationService();
  private navigation = NavigationService.getInstance();

  static getInstance() {
    return this.instance;
  }

  async restoreConversationState() {
    const state = this.navigation.getCurrentConversationState() ?? {
      conversationId: null,
      conversationTitle: "New Conversation",
      inputValue: "",
    };
    if (!state.conversationId) return { ...state, messages: [] };
    const { messages } = await ConversationsApi.getMessages(
      state.conversationId,
    );
    return {
      ...state,
      messages:
        await MessageService.getInstance().transformLoadedMessages(messages),
    };
  }

  async createConversation(workspaceId: string | null) {
    const title = await UnifiedOfficeService.generateConversationTitle();
    const conversation = await ConversationsApi.createConversation(title);
    if (workspaceId)
      await addConversationToUserWorkspace(workspaceId, conversation.id);
    return conversation;
  }
}
