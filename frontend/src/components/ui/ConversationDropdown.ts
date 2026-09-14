import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { ConversationsApi } from "../../services/api/conversations.js";
import {
  appStore,
  setConversations,
  setCurrentConversation,
} from "../../services/state/index.js";
import { styles } from "./ConversationDropdown.styles.js";
import { showToast } from "./Toast.js";

interface Conversation {
  id: string;
  title: string;
  created: string;
  updated: string;
  createdAt: string;
  userId: string;
}

@customElement("diamyn-conversation-dropdown")
export class ConversationDropdown extends LitElement {
  @property() currentTitle = "New Conversation";
  @property() currentConversationId: string | null = null;
  @state() private isOpen = false;
  @state() private conversations: Conversation[] = [];
  @state() private isLoading = false;

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();

    // Subscribe to conversations from global store
    this.unsubscribe = appStore.subscribe((state) => {
      this.conversations = state.conversations;
      if (
        state.currentConversationId !== this.currentConversationId ||
        state.currentConversationTitle !== this.currentTitle
      ) {
        this.currentConversationId = state.currentConversationId;
        this.currentTitle = state.currentConversationTitle;
        this.requestUpdate();
      }
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  }

  render() {
    return html`
      <div class="dropdown-wrapper">
        <button
          class="dropdown-trigger"
          @click="${this._toggleDropdown}"
          @blur="${this._handleBlur}"
          tabindex="0"
        >
          <span class="trigger-content" title="${this.currentTitle}">
            ${this.currentTitle}
          </span>
          <svg
            class="trigger-icon ${this.isOpen ? "open" : ""}"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
          >
            <path
              d="M6 9l6 6 6-6"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>

        ${this.isOpen
          ? html`
              <div class="dropdown-menu" @click="${this._handleMenuClick}">
                ${this.isLoading
                  ? html`
                      <div class="loading-state">
                        <div class="loading-spinner"></div>
                        Loading conversations...
                      </div>
                    `
                  : ""}
                ${!this.isLoading
                  ? html`
                      <button
                        class="dropdown-item new-conversation-item"
                        @click="${this._startNewConversation}"
                      >
                        + Start New Conversation
                      </button>
                    `
                  : ""}
                ${!this.isLoading && this.conversations.length === 0
                  ? html`
                      <div class="empty-state">
                        No previous conversations found
                      </div>
                    `
                  : ""}
                ${!this.isLoading
                  ? this.conversations.map(
                      (conversation) => html`
                        <button
                          class="dropdown-item ${conversation.id ===
                          this.currentConversationId
                            ? "current"
                            : ""}"
                          @click="${() =>
                            this._selectConversation(conversation)}"
                          data-conversation-id="${conversation.id}"
                        >
                          <div class="item-title">${conversation.title}</div>
                          <div class="item-date">
                            ${this._formatDate(conversation.createdAt)}
                          </div>
                        </button>
                      `,
                    )
                  : ""}
              </div>
            `
          : ""}
      </div>
    `;
  }

  private async _toggleDropdown() {
    this.isOpen = !this.isOpen;

    if (this.isOpen) {
      await this._loadConversations();
    }
  }

  private _handleBlur(e: FocusEvent) {
    // Don't close if focus is moving to a dropdown item
    const relatedTarget = e.relatedTarget as HTMLElement;
    if (relatedTarget && relatedTarget.closest(".dropdown-menu")) {
      return;
    }

    // Small delay to allow for clicks
    setTimeout(() => {
      this.isOpen = false;
    }, 150);
  }

  private _handleMenuClick(e: Event) {
    e.stopPropagation();
  }

  private async _loadConversations(_forceRefresh = false) {
    this.isLoading = true;

    try {
      // Always fetch fresh data - no caching for conversations
      const response = await ConversationsApi.getConversations(20);

      this.conversations = response.conversations.map((conversation) => ({
        ...conversation,
        created: conversation.createdAt,
        updated: conversation.createdAt,
      }));
      setConversations(this.conversations);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to load conversations";
      showToast(errorMessage, "error");
      console.error("Failed to load conversations:", error);
    } finally {
      this.isLoading = false;
    }
  }

  private _selectConversation(conversation: Conversation) {
    this.isOpen = false;

    // Update global state
    setCurrentConversation(conversation.id, conversation.title);

    // Dispatch custom event for parent to handle
    const event = new CustomEvent("conversation-selected", {
      detail: { conversation },
      bubbles: true,
    });

    this.dispatchEvent(event);
  }

  private _startNewConversation() {
    this.isOpen = false;

    // Update global state
    setCurrentConversation(null, "New Conversation");

    // Dispatch custom event for parent to handle
    const event = new CustomEvent("new-conversation", {
      bubbles: true,
    });

    this.dispatchEvent(event);
  }

  private _formatDate(dateString: string): string {
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) {
        return date.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
      } else if (diffDays === 1) {
        return "Yesterday";
      } else if (diffDays < 7) {
        return `${diffDays} days ago`;
      } else {
        return date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year:
            date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
        });
      }
    } catch (error) {
      return dateString;
    }
  }

  // Public method to refresh conversations
  async refreshConversations(forceRefresh = true) {
    await this._loadConversations(forceRefresh);
  }

  // Public method to update current conversation
  updateCurrentConversation(id: string | null, title: string) {
    this.currentConversationId = id;
    this.currentTitle = title;
  }
}
