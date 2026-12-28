import { ConversationsApi } from "./api/conversations.js";
import { addConversationToUserWorkspace } from "./api/userWorkspace.js";
import { transformLoadedMessages } from "./chat/messages.js";
import { NavigationService } from "./navigation.service.js";

export async function restoreConversationState() {
  const state =
    NavigationService.getInstance().getCurrentConversationState() ?? {
      conversationId: null,
      conversationTitle: "New Conversation",
      inputValue: "",
    };
  if (!state.conversationId) return { ...state, messages: [] };
  const { messages } = await ConversationsApi.getMessages(state.conversationId);
  return {
    ...state,
    messages: transformLoadedMessages(messages),
  };
}

export async function createConversation(workspaceId: string, title: string) {
  const conversation = await ConversationsApi.createConversation(title);
  await addConversationToUserWorkspace(workspaceId, conversation.id);
  return conversation;
}
