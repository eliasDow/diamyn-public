import { getPresentationContext } from "./presentation-context.js";

export interface ConversationData {
  id: string;
  title: string;
}

export interface CurrentConversationState {
  conversationId: string | null;
  conversationTitle: string;
  inputValue: string;
}

export class NavigationService {
  private static instance: NavigationService;

  static getInstance(): NavigationService {
    if (!NavigationService.instance) {
      NavigationService.instance = new NavigationService();
    }
    return NavigationService.instance;
  }

  storeCurrentFiles(serializedFiles: string): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-files",
    );
    if (serializedFiles) {
      sessionStorage.setItem(key, serializedFiles);
    } else {
      sessionStorage.removeItem(key);
    }
  }

  getCurrentFiles(): string | null {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-files",
    );
    const files = sessionStorage.getItem(key);
    return files;
  }

  clearCurrentFiles(): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-files",
    );
    sessionStorage.removeItem(key);
  }

  storeCurrentConversationState(state: CurrentConversationState): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-conversation-state",
    );
    sessionStorage.setItem(key, JSON.stringify(state));
  }

  getCurrentConversationState(): CurrentConversationState | null {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-conversation-state",
    );
    const state = sessionStorage.getItem(key);

    if (state) {
      try {
        const parsed = JSON.parse(state);

        return parsed;
      } catch (error) {
        console.error(
          "🔍 NavigationService: Error parsing conversation state:",
          error,
        );
        return null;
      }
    }
    return null;
  }

  clearCurrentConversationState(): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-current-conversation-state",
    );
    sessionStorage.removeItem(key);
  }

  storeSelectedConversation(conversation: ConversationData): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-selected-conversation",
    );
    sessionStorage.setItem(key, JSON.stringify(conversation));
  }

  getSelectedConversation(): ConversationData | null {
    const key = getPresentationContext().createStorageKey(
      "diamyn-selected-conversation",
    );
    const conversationData = sessionStorage.getItem(key);

    if (conversationData) {
      try {
        const parsed = JSON.parse(conversationData);

        return parsed;
      } catch (error) {
        console.error(
          "🔍 NavigationService: Error parsing selected conversation:",
          error,
        );
      }
    }
    return null;
  }

  clearSelectedConversation(): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-selected-conversation",
    );
    sessionStorage.removeItem(key);
  }

  clearStoredData(): void {
    this.clearCurrentFiles();
    this.clearCurrentConversationState();
    this.clearSelectedConversation();
  }
}
