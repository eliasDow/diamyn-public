import { showToast } from "../components/ui/Toast.js";
import type { ChatMessage } from "../types.js";
import { ConversationsApi } from "./api/conversations.js";
import { addConversationToUserWorkspace } from "./api/userWorkspace.js";
import { AuthService } from "./auth.js";
import { MessageService } from "./chat/MessageService.js";
import { NavigationService } from "./navigation.service.js";
import { UnifiedOfficeService } from "./unified-office-service.js";

export interface ConversationState {
  conversationId: string | null;
  conversationTitle: string;
  inputValue: string;
  messages?: ChatMessage[];
}

export class ConversationService {
  private static instance: ConversationService;
  private navigationService = NavigationService.getInstance();
  private messageService = MessageService.getInstance();
  private authService = AuthService.getInstance();

  static getInstance(): ConversationService {
    if (!ConversationService.instance) {
      ConversationService.instance = new ConversationService();
    }
    return ConversationService.instance;
  }

  /**
   * Restore conversation state from navigation service
   */
  async restoreConversationState(): Promise<{
    conversationId: string | null;
    conversationTitle: string;
    inputValue: string;
    messages: ChatMessage[];
  }> {
    // First, check for selected conversation from navigation service
    const selectedConversation =
      this.navigationService.getSelectedConversation();

    if (selectedConversation) {
      // Load the selected conversation

      return await this.loadSelectedConversation(selectedConversation);
    }

    // If no selected conversation, check for stored conversation state
    const storedState = this.navigationService.getCurrentConversationState();

    if (storedState && storedState.conversationId) {
      // Restore conversation state from storage

      return await this.loadConversationFromStorage(storedState);
    }

    // If no conversation state to restore, return default state

    return {
      conversationId: null,
      conversationTitle: "New Conversation",
      inputValue: "",
      messages: [],
    };
  }

  /**
   * Load a selected conversation
   */
  async loadSelectedConversation(selectedConversation: {
    id: string;
    title: string;
  }): Promise<{
    conversationId: string | null;
    conversationTitle: string;
    inputValue: string;
    messages: ChatMessage[];
  }> {
    try {
      const conversationId = selectedConversation.id;
      const conversationTitle = selectedConversation.title;

      const response = await ConversationsApi.getMessages(conversationId);

      const messages = await this.messageService.transformLoadedMessages(
        response.messages || [],
      );

      // Store conversation state after loading
      this.storeConversationState({
        conversationId,
        conversationTitle,
        inputValue: "",
      });

      // Clear the selected conversation since we've loaded it
      this.navigationService.clearSelectedConversation();

      showToast(`Loaded: ${conversationTitle}`, "success");

      return {
        conversationId,
        conversationTitle,
        inputValue: "",
        messages,
      };
    } catch (error) {
      console.error(
        "🔍 ConversationService: Error loading selected conversation:",
        error,
      );
      showToast("Failed to load conversation", "error");
      throw error;
    }
  }

  /**
   * Load conversation from stored state
   */
  async loadConversationFromStorage(storedState: ConversationState): Promise<{
    conversationId: string | null;
    conversationTitle: string;
    inputValue: string;
    messages: ChatMessage[];
  }> {
    try {
      // Load messages for the restored conversation
      const response = await ConversationsApi.getMessages(
        storedState.conversationId!,
      );
      const messages = await this.messageService.transformLoadedMessages(
        response.messages || [],
      );

      return {
        conversationId: storedState.conversationId,
        conversationTitle: storedState.conversationTitle,
        inputValue: storedState.inputValue,
        messages,
      };
    } catch (error) {
      console.error(
        "🔍 ConversationService: Error loading messages for restored conversation:",
        error,
      );
      // Clear invalid conversation state

      this.clearConversationState();
      throw error;
    }
  }

  /**
   * Handle conversation selection from dropdown
   */
  async handleConversationSelected(conversation: {
    id: string;
    title: string;
  }): Promise<{
    conversationId: string;
    conversationTitle: string;
    messages: ChatMessage[];
  }> {
    try {
      const conversationId = conversation.id;
      const conversationTitle = conversation.title;

      // Load messages for the selected conversation
      const response = await ConversationsApi.getMessages(conversation.id);
      const messages = await this.messageService.transformLoadedMessages(
        response.messages || [],
      );

      // Store conversation state after loading
      this.storeConversationState({
        conversationId,
        conversationTitle,
        inputValue: "",
      });

      showToast(`Switched to: ${conversation.title}`, "success");

      return {
        conversationId,
        conversationTitle,
        messages,
      };
    } catch (error) {
      console.error("Error loading conversation messages:", error);
      showToast("Failed to load conversation messages", "error");
      throw error;
    }
  }

  /**
   * Create a new conversation with auto-generated title and workspace integration
   */
  async createConversation(
    title?: string,
    userWorkspaceId?: string | null,
  ): Promise<{ id: string; title: string }> {
    const conversationTitle =
      title || (await UnifiedOfficeService.generateConversationTitle());
    const conversation =
      await ConversationsApi.createConversation(conversationTitle);

    // Add conversation to user workspace if available
    if (userWorkspaceId) {
      try {
        await addConversationToUserWorkspace(userWorkspaceId, conversation.id);
      } catch (error) {
        console.warn("Failed to add conversation to workspace:", error);
        // Don't fail the whole operation if workspace linking fails
      }
    }

    return { id: conversation.id, title: conversationTitle };
  }

  /**
   * Store conversation state to navigation service
   */
  storeConversationState(state: ConversationState): void {
    this.navigationService.storeCurrentConversationState(state);
  }

  /**
   * Clear conversation state
   */
  clearConversationState(): void {
    this.navigationService.clearCurrentConversationState();
    this.navigationService.clearSelectedConversation();
  }

  /**
   * Get current conversation state from storage
   */
  getCurrentConversationState(): ConversationState | null {
    return this.navigationService.getCurrentConversationState();
  }

  /**
   * Get selected conversation from navigation service
   */
  getSelectedConversation(): { id: string; title: string } | null {
    return this.navigationService.getSelectedConversation();
  }

  /**
   * Clear selected conversation
   */
  clearSelectedConversation(): void {
    this.navigationService.clearSelectedConversation();
  }

  // ========================================
  // ENHANCED FUNCTIONALITY FROM CONVERSATION MANAGER
  // ========================================

  /**
   * Ensures user is authenticated before proceeding
   */
  async ensureAuthentication(authModalRef?: any): Promise<void> {
    if (!this.authService.isAuthenticated()) {
      if (authModalRef) {
        try {
          const credentials = await authModalRef.show();
          await this.authService.signInWithEmail(
            credentials.username,
            credentials.password,
          );
          showToast("Authentication successful", "success");
        } catch (error) {
          showToast("Authentication failed", "error");
          throw error;
        }
      } else {
        throw new Error("Authentication required but no modal available");
      }
    }
  }

  /**
   * Creates a new conversation and resets state
   */
  createNewConversation(): ConversationState {
    // Clear stored conversation state
    this.clearConversationState();

    showToast("Started new conversation", "success");

    return {
      conversationId: null,
      conversationTitle: "New Conversation",
      inputValue: "",
      messages: [],
    };
  }

  /**
   * Updates dropdown with current conversation info
   */
  updateDropdown(
    shadowRoot: ShadowRoot | null,
    conversationId: string,
    conversationTitle: string,
  ): void {
    const dropdown = shadowRoot?.querySelector(
      "diamyn-conversation-dropdown",
    ) as any;
    if (dropdown) {
      dropdown.updateCurrentConversation(conversationId, conversationTitle);
      // Refresh the dropdown list to include the new conversation
      dropdown.refreshConversations();
    }
  }

  /**
   * Validates conversation state
   */
  validateConversationState(state: ConversationState): {
    isValid: boolean;
    error?: string;
  } {
    if (!state.conversationId && state.messages && state.messages.length > 0) {
      return {
        isValid: false,
        error: "Conversation ID is required when messages exist",
      };
    }

    if (state.conversationTitle.trim().length === 0) {
      return {
        isValid: false,
        error: "Conversation title cannot be empty",
      };
    }

    return { isValid: true };
  }

  /**
   * Creates initial conversation state
   */
  createInitialState(): ConversationState {
    return {
      conversationId: null,
      conversationTitle: "New Conversation",
      inputValue: "",
      messages: [],
    };
  }

  /**
   * Updates conversation state with new messages
   */
  updateWithMessages(
    currentState: ConversationState,
    messages: ChatMessage[],
  ): ConversationState {
    return {
      ...currentState,
      messages,
    };
  }

  /**
   * Updates input value in conversation state
   */
  updateInputValue(
    currentState: ConversationState,
    inputValue: string,
  ): ConversationState {
    return {
      ...currentState,
      inputValue,
    };
  }

  /**
   * Clears input and attachments after sending message
   */
  clearInputAfterSend(currentState: ConversationState): ConversationState {
    return {
      ...currentState,
      inputValue: "",
    };
  }

  /**
   * Enhanced restore conversation state that returns messages in the state
   */
  async restoreConversationStateWithMessages(): Promise<ConversationState> {
    const result = await this.restoreConversationState();
    return {
      conversationId: result.conversationId,
      conversationTitle: result.conversationTitle,
      inputValue: result.inputValue,
      messages: result.messages,
    };
  }

  /**
   * Enhanced handle conversation selected that returns proper state format
   */
  async handleConversationSelectedWithState(
    conversation: any,
  ): Promise<ConversationState> {
    try {
      const result = await this.handleConversationSelected(conversation);
      return {
        conversationId: result.conversationId,
        conversationTitle: result.conversationTitle,
        inputValue: "",
        messages: result.messages,
      };
    } catch (error) {
      console.error("Error loading conversation messages:", error);
      throw new Error("Failed to load conversation messages");
    }
  }
}
