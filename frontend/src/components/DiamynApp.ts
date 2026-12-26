import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { LitElement, html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { auth } from "../config/firebase.js";
import { fetchOrCreateUserWorkspace } from "../services/api/userWorkspace.js";
import { FileUploadManager } from "../services/file-upload-manager.service.js";
import {
  NavigationService,
  type ConversationData,
} from "../services/navigation.service.js";
import {
  appStore,
  loadPersistedStateForWorkspace,
  resetStore,
  setSelectedTab,
} from "../services/store.js";
import { UnifiedOfficeService } from "../services/unified-office-service.js";
import "./auth/AuthModal.js";
import type { ChatInterface } from "./chat/ChatInterface.js";
import { styles } from "./DiamynApp.styles.js";
import "./ui/ConversationDropdown.js";
import { showToast } from "./ui/Toast.js";
import "./ui/UserDropdown.js";

type Screen = "loading" | "sign-in" | "ready" | "error";

@customElement("diamyn-app")
export class DiamynApp extends LitElement {
  static styles = styles;

  @state() private screen: Screen = "loading";
  @state() private selectedTab: "chat" | "content" = "chat";
  private user: User | null = null;
  private navigation = NavigationService.getInstance();
  private unsubscribe?: () => void;
  private unsubscribeAuth?: () => void;
  private session = 0;

  connectedCallback() {
    super.connectedCallback();
    if (!auth) return;
    this.unsubscribe = appStore.subscribe(({ selectedTab }) => {
      this.selectedTab = selectedTab;
    });
    this.unsubscribeAuth = onAuthStateChanged(auth, (user) =>
      this.openWorkspace(user),
    );
  }

  disconnectedCallback() {
    this.session++;
    this.unsubscribeAuth?.();
    this.unsubscribe?.();
    super.disconnectedCallback();
  }

  private async openWorkspace(user: User | null) {
    const session = ++this.session;
    if (this.user && this.user.uid !== user?.uid) {
      this.navigation.clearStoredData();
      FileUploadManager.getInstance().setWorkspaceId(null);
      resetStore();
    }
    this.user = user;
    if (!user) {
      this.screen = "sign-in";
      return;
    }

    this.screen = "loading";
    try {
      await UnifiedOfficeService.initialize();
      const { fileName, fileHash } = await presentationKey(user.uid);
      if (session !== this.session) return;
      const [workspace] = await Promise.all([
        fetchOrCreateUserWorkspace(user.uid, fileHash, fileName),
        import("./chat/ChatInterface.js"),
        import("./content/ContentManager.js"),
      ]);
      // Sign-out or a newer sign-in can win the race with the workspace request.
      if (session !== this.session) return;
      loadPersistedStateForWorkspace(workspace.id);
      FileUploadManager.getInstance().setWorkspaceId(workspace.id);
      this.screen = "ready";
    } catch (error) {
      if (session !== this.session) return;
      console.error("Could not open workspace", error);
      this.screen = "error";
    }
  }

  private async logout() {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch {
      showToast("Could not sign out. Please try again.", "error");
    }
  }

  private async openChat(
    event?: CustomEvent<{ conversation: ConversationData }>,
  ) {
    if (event)
      this.navigation.storeSelectedConversation(event.detail.conversation);
    else this.navigation.clearStoredData();
    setSelectedTab("chat");
    await this.updateComplete;
    const chat = this.renderRoot.querySelector<ChatInterface>(
      "diamyn-chat-interface",
    );
    if (event) await chat?.refreshConversation();
    else chat?.startNewConversation();
  }

  render() {
    return html`
      <header class="header">
        <div class="header-content">
          <div class="header-left">
            <div class="header-logo">
              <span class="header-logo-icon">D</span> Diamyn
            </div>
            ${this.screen === "ready"
              ? html` <nav class="header-nav">
                  ${(["chat", "content"] as const).map(
                    (tab) => html`
                      <button
                        class="nav-tab ${this.selectedTab === tab
                          ? "active"
                          : ""}"
                        aria-pressed=${this.selectedTab === tab}
                        @click=${() => setSelectedTab(tab)}
                      >
                        ${tab === "chat" ? "Chat" : "Content"}
                      </button>
                    `,
                  )}
                </nav>`
              : nothing}
          </div>
          <div class="header-actions">
            ${this.screen === "ready"
              ? html` <diamyn-conversation-dropdown
                  class="conversations-dropdown"
                  @conversation-selected=${this.openChat}
                  @new-conversation=${() => this.openChat()}
                ></diamyn-conversation-dropdown>`
              : nothing}
            ${this.user
              ? html`<user-dropdown
                  .user=${this.user}
                  @user-logout=${this.logout}
                ></user-dropdown>`
              : nothing}
          </div>
        </div>
      </header>
      <main class="main-content">${this.renderContent()}</main>
    `;
  }

  private renderContent() {
    if (!auth)
      return html` <div class="status" role="alert">
        <h2>Configure Firebase to sign in</h2>
        <p>
          Copy frontend/.env.example to frontend/.env, fill in your Firebase app
          settings and restart Vite.
        </p>
      </div>`;
    switch (this.screen) {
      case "loading":
        return html`<div class="status" role="status">Opening workspace…</div>`;
      case "sign-in":
        return html`<diamyn-auth-modal .auth=${auth}></diamyn-auth-modal>`;
      case "error":
        return html`<div class="status" role="alert">
          <h2>Could not open this workspace</h2>
          <p>Check the API connection or sign out and try again.</p>
          <button class="nav-tab" @click=${() => this.openWorkspace(this.user)}>
            Retry
          </button>
        </div>`;
      case "ready":
        return html` <div
            class="tab-content ${this.selectedTab === "chat" ? "active" : ""}"
          >
            <diamyn-chat-interface
              .active=${this.selectedTab === "chat"}
            ></diamyn-chat-interface>
          </div>
          <div
            class="tab-content ${this.selectedTab === "content"
              ? "active"
              : ""}"
          >
            <diamyn-content-manager
              @show-toast=${(e: CustomEvent) =>
                showToast(e.detail.message, e.detail.type)}
            ></diamyn-content-manager>
          </div>`;
    }
  }
}

// Preserve workspace keys created by earlier versions of the task pane.
async function presentationKey(userId: string) {
  if (UnifiedOfficeService.getPlatform() === "windows-com") {
    const info = await UnifiedOfficeService.getPresentationInfo();
    if (info?.fileHash) {
      const key = `${info.fileHash}:${userId}`;
      if (!window.crypto?.subtle)
        return { fileName: info.presentationName, fileHash: btoa(key) };
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(key),
      );
      const fileHash = Array.from(new Uint8Array(hash), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      return { fileName: info.presentationName, fileHash };
    }
  }
  if (typeof Office !== "undefined" && Office.context?.document?.url) {
    const fileName = decodeURIComponent(
      Office.context.document.url.split("/").pop() || "",
    );
    const key = new TextEncoder().encode(`${fileName}:${userId}`);
    return { fileName, fileHash: btoa(String.fromCharCode(...key)) };
  }
  return { fileName: "default", fileHash: "default" };
}
