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

  storeInitialMessage(message: string, sendImmediately = false): void {
    if (message.trim()) {
      const messageData = {
        content: message.trim(),
        sendImmediately,
      };
      const key = getPresentationContext().createStorageKey(
        "diamyn-initial-message",
      );
      sessionStorage.setItem(key, JSON.stringify(messageData));
    }
  }

  storeInitialFiles(serializedFiles: string): void {
    if (serializedFiles) {
      const key = getPresentationContext().createStorageKey(
        "diamyn-initial-files",
      );
      sessionStorage.setItem(key, serializedFiles);
    }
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
    } else {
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
    } else {
    }
    return null;
  }

  clearSelectedConversation(): void {
    const key = getPresentationContext().createStorageKey(
      "diamyn-selected-conversation",
    );
    sessionStorage.removeItem(key);
  }

  getInitialMessage(): { content: string; sendImmediately: boolean } | null {
    const key = getPresentationContext().createStorageKey(
      "diamyn-initial-message",
    );
    const messageData = sessionStorage.getItem(key);
    if (messageData) {
      sessionStorage.removeItem(key);
      try {
        // Try to parse as new format first
        const parsed = JSON.parse(messageData);
        if (typeof parsed === "object" && parsed.content) {
          return parsed;
        }
        // Fall back to old format (plain string)
        return { content: parsed, sendImmediately: false };
      } catch (error) {
        // Handle legacy plain string format
        return { content: messageData, sendImmediately: false };
      }
    }
    return null;
  }

  getInitialFiles(): string | null {
    const key = getPresentationContext().createStorageKey(
      "diamyn-initial-files",
    );
    const files = sessionStorage.getItem(key);
    if (files) {
      sessionStorage.removeItem(key);
    }
    return files;
  }

  clearStoredData(): void {
    sessionStorage.removeItem("diamyn-initial-message");
    sessionStorage.removeItem("diamyn-initial-files");
    sessionStorage.removeItem("diamyn-current-files");
    sessionStorage.removeItem("diamyn-current-conversation-state");
    sessionStorage.removeItem("diamyn-selected-conversation");
  }

  navigateToChat(): void {
    window.location.href =
      process.env.NODE_ENV === "production" ? "/ppt/chat.html" : "chat.html";
  }

  navigateToHome(): void {
    window.location.href =
      process.env.NODE_ENV === "production" ? "/ppt/index.html" : "index.html";
  }
}
