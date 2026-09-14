import type { User } from "firebase/auth";
import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators.js";
import { apiService } from "../services/api-service.js";
import { fetchOrCreateUserWorkspace } from "../services/api/userWorkspace";
import { AuthService } from "../services/auth.js";
import { DragDropService } from "../services/drag-drop.service.js";
import { FileUploadManager } from "../services/file-upload-manager.service.js";
import { NavigationService } from "../services/navigation.service.js";
import {
  appStore,
  loadPersistedStateForWorkspace,
  setSelectedTab,
  setUserWorkspaceId,
} from "../services/store.js";
import { UnifiedOfficeService } from "../services/unified-office-service.js";
import "./auth/AuthModal.js";
import "./auth/EarlyAccessModal.js";
import "./chat/ChatInterface.js";
import "./chat/FileUpload.js";
import "./content/ContentManager.js";
import { styles } from "./DiamynApp.styles.js";
import "./ui/Button.js";
import "./ui/ConversationDropdown.js";
import "./ui/FeatureIndicator.js";
import { showToast } from "./ui/Toast.js";
import "./ui/UserDropdown.js";

type AuthState =
  | "loading"
  | "unauthenticated"
  | "authenticating"
  | "checking-access"
  | "recovering-session"
  | "needs-access"
  | "ready";

@customElement("diamyn-app")
export class DiamynApp extends LitElement {
  @state() private dragOver = false;
  @state() private conversationTitle = "Recent Conversations";
  @state() private showFeatureModal = false;
  @state() private selectedTab: "chat" | "content" = "chat";
  @state() private userWorkspaceId: string | null = null;
  @state() private chatKey = 0; // Force re-render of chat interface
  @state() private currentUser: User | null = null;
  @state() private authState: AuthState = "loading";

  private navigationService = NavigationService.getInstance();
  private dragDropService?: DragDropService;

  // Store subscription
  private unsubscribe?: () => void;
  // Auth state subscription
  private unsubscribeAuth?: () => void;

  private authService = AuthService.getInstance();
  private officeService = UnifiedOfficeService;

  static styles = styles;

  async connectedCallback() {
    super.connectedCallback();

    // Listen for toast events from child components
    this.addEventListener("show-toast", ((e: CustomEvent) => {
      const { message, type } = e.detail;
      showToast(message, type);
    }) as EventListener);

    // Listen for user logout events
    this.addEventListener("user-logout", this._handleUserLogout.bind(this));

    // Listen for auth modal events
    this.addEventListener("auth-started", (() => {
      this.authState = "authenticating";
    }) as EventListener);

    this.addEventListener("auth-completed", (() => {
      // State will transition automatically via auth state listener
    }) as EventListener);

    // Set up auth state listener
    this.unsubscribeAuth = this.authService.onAuthStateChanged(async (user) => {
      this.currentUser = user;

      if (user) {
        // User authenticated, check access (but only if not already checked recently)

        this.authState = "checking-access";

        try {
          const hasAccess = await this.authService.checkEarlyAccess();

          if (hasAccess) {
            // User has access, initialize workspace
            if (!this.userWorkspaceId) {
              await this._initUserWorkspace();
              await this.loadContentData();
            }
            this.authState = "ready";
          } else {
            // User needs early access code
            this.authState = "needs-access";
          }
        } catch (error) {
          console.error("🔍 DiamynApp: Error during access check:", error);

          // If it's an auth error, try session recovery first
          if (
            error instanceof Error &&
            (error.message.includes("401") ||
              error.message.includes("Authentication"))
          ) {
            await this._attemptSessionRecovery();
          } else {
            this.authState = "needs-access";
          }
        }
      } else {
        // No user authenticated

        this.authState = "unauthenticated";

        // Automatically show auth modal after state update
        setTimeout(() => this._requireAuthentication(), 100);
      }
    });

    // Initialize services
    await this._initialize();
    this._setupDragAndDrop();
    // Subscribe to nanostores
    this.unsubscribe = appStore.subscribe((state) => {
      this.selectedTab = state.selectedTab;
      this.userWorkspaceId = state.userWorkspaceId;
      this.requestUpdate();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.dragDropService?.destroy();
    if (this.unsubscribe) this.unsubscribe();
    if (this.unsubscribeAuth) this.unsubscribeAuth();
  }

  render() {
    // Handle loading states
    if (
      this.authState === "loading" ||
      this.authState === "authenticating" ||
      this.authState === "checking-access" ||
      this.authState === "recovering-session"
    ) {
      return html`
        <!-- Header -->
        <header class="header">
          <div class="header-content">
            <div class="header-left">
              <div class="header-logo">
                <div class="header-logo-icon">D</div>
                <span>Diamyn</span>
              </div>
            </div>
          </div>
        </header>

        <!-- Loading State -->
        <main class="main-content">
          <div class="early-access-required">
            <div class="loading-spinner-large"></div>
            <h2>${this._getLoadingTitle()}</h2>
            <p>${this._getLoadingDescription()}</p>
          </div>
        </main>
      `;
    }

    return html`
      <!-- Header -->
      <header class="header">
        <div class="header-content">
          <div class="header-left">
            <div class="header-logo">
              <div class="header-logo-icon">D</div>
              <span>Diamyn</span>
            </div>
            <nav class="header-nav">
              <button
                class="nav-tab ${this.selectedTab === "chat" ? "active" : ""}"
                @click=${() => this._selectTab("chat")}
              >
                Chat
              </button>
              <button
                class="nav-tab ${this.selectedTab === "content"
                  ? "active"
                  : ""}"
                @click=${() => this._selectTab("content")}
              >
                Content
              </button>
            </nav>
          </div>
          <div class="header-actions">
            <diamyn-conversation-dropdown
              class="conversations-dropdown"
              .currentTitle="${this.conversationTitle}"
              .currentConversationId="${null}"
              @conversation-selected="${this._handleConversationSelected}"
              @new-conversation="${this._handleNewConversation}"
            ></diamyn-conversation-dropdown>

            ${this.currentUser
              ? html`
                  <user-dropdown
                    .user=${this.currentUser}
                    @user-logout=${this._handleUserLogout}
                  ></user-dropdown>
                `
              : ""}
          </div>
        </div>
      </header>

      <!-- Main Content -->
      ${this.authState === "ready"
        ? html`
            <main class="main-content">
              <div
                class="tab-content ${this.selectedTab === "chat"
                  ? "active"
                  : ""}"
              >
                <diamyn-chat-interface
                  .userWorkspaceId=${this.userWorkspaceId}
                  .active=${this.selectedTab === "chat"}
                  id="chat-interface"
                ></diamyn-chat-interface>
              </div>
              <div
                class="tab-content ${this.selectedTab === "content"
                  ? "active"
                  : ""}"
              >
                <diamyn-content-manager
                  id="content-manager"
                  .userWorkspaceId=${this.userWorkspaceId}
                ></diamyn-content-manager>
              </div>
            </main>
          `
        : this.authState === "needs-access"
          ? html`
              <!-- Early Access Required -->
              <main class="main-content">
                <div class="early-access-required">
                  <div class="access-icon">🔑</div>
                  <h2>Early Access Required</h2>
                  <p>
                    Please validate your early access code to continue using the
                    application.
                  </p>
                </div>
              </main>
            `
          : html`
              <!-- Not Authenticated -->
              <main class="main-content">
                <div class="early-access-required">
                  <div class="access-icon">👋</div>
                  <h2>Welcome to Diamyn</h2>
                  <p>Please sign in to access the application.</p>
                </div>
              </main>
            `}

      <!-- Drag & Drop Overlay -->
      ${this.dragOver
        ? html`
            <div class="drag-overlay">
              <div class="drag-content">
                <div class="drag-icon">📁</div>
                <h3 class="drag-title">Drop your files here</h3>
                <p class="drag-description">
                  ${this.selectedTab === "chat"
                    ? "Files will be attached to your message"
                    : "Files will be uploaded to your workspace"}
                </p>
              </div>
            </div>
          `
        : ""}

      <!-- Auth Modal - show when unauthenticated -->
      ${this.authState === "unauthenticated"
        ? html` <diamyn-auth-modal></diamyn-auth-modal> `
        : ""}

      <!-- Early Access Modal - show when user needs access -->
      ${this.authState === "needs-access"
        ? html`
            <diamyn-early-access-modal
              .open=${true}
              @early-access-granted=${this._handleEarlyAccessGranted}
            ></diamyn-early-access-modal>
          `
        : ""}

      <!-- Feature Status Modal -->
      ${this.showFeatureModal
        ? html`
            <div class="modal-overlay" @click="${this._closeFeatureModal}">
              <div
                class="feature-modal"
                @click="${(e: Event) => e.stopPropagation()}"
              >
                <div class="modal-header">
                  <h3 class="modal-title">${this._getPlatformInfo().title}</h3>
                  <button
                    class="modal-close"
                    @click="${this._closeFeatureModal}"
                  >
                    ×
                  </button>
                </div>
                <div class="modal-content">
                  <p class="modal-subtitle">
                    ${this._getPlatformInfo().subtitle}
                  </p>
                  <div class="feature-list">
                    ${this._getPlatformInfo().features.map(
                      (feature: { name: string; available: boolean }) => html`
                        <div class="feature-item">
                          <span
                            class="feature-status ${feature.available
                              ? "available"
                              : "unavailable"}"
                          >
                            ${feature.available ? "✓" : "✗"}
                          </span>
                          <span class="feature-name">${feature.name}</span>
                        </div>
                      `,
                    )}
                  </div>
                  ${this._getPlatform() !== "windows-com"
                    ? html`
                        <div class="upgrade-hint">
                          <strong>Want more features?</strong><br />
                          Open this add-in in PowerPoint desktop (Windows) for
                          advanced formatting and enhanced integration.
                        </div>
                      `
                    : ""}
                </div>
              </div>
            </div>
          `
        : ""}
    `;
  }

  private async _initialize() {
    // Initialize unified platform detection
    await this.officeService.initialize();

    // Firebase handles auth state automatically through the listener
    // Don't require authentication here as it causes flashing
  }

  private _setupDragAndDrop() {
    this.dragDropService = new DragDropService(this, {
      onDragStateChange: (isDragging) => {
        // Show drag overlay for both chat and content tabs
        this.dragOver = isDragging;
      },
      onDrop: (files) => {
        // Delegate to active tab's file upload handling
        if (this.selectedTab === "chat") {
          const chatInterface = this.shadowRoot?.querySelector(
            "#chat-interface",
          ) as any;
          if (chatInterface && chatInterface.shadowRoot) {
            const fileUpload = chatInterface.shadowRoot.querySelector(
              "diamyn-file-upload",
            ) as any;
            if (fileUpload) {
              fileUpload.addFiles(files);
            }
          }
        } else if (this.selectedTab === "content") {
          // Content tab handles its own drag/drop via ContentManager's DragDropService
          const contentManager = this.shadowRoot?.querySelector(
            "#content-manager",
          ) as any;
          if (contentManager && contentManager._handleFileDrop) {
            contentManager._handleFileDrop(files);
          }
        }
      },
    });
  }

  private async _handleConversationSelected(e: CustomEvent) {
    const { conversation } = e.detail;

    // Store the selected conversation data
    this.navigationService.storeSelectedConversation({
      id: conversation.id,
      title: conversation.title,
    });

    // Switch to chat tab immediately for smooth transition
    this.selectedTab = "chat";
    setSelectedTab("chat"); // Update store immediately

    // Show loading feedback immediately
    showToast(`Opening: ${conversation.title}`, "success");

    // Force re-render to show tab switch immediately
    this.requestUpdate();

    // Use requestAnimationFrame for smooth transition to conversation loading
    requestAnimationFrame(() => {
      const chatInterface = this.shadowRoot?.querySelector(
        "#chat-interface",
      ) as any;
      if (chatInterface && chatInterface.refreshConversation) {
        chatInterface.refreshConversation();
      } else {
        // Fallback - wait for next render cycle
        setTimeout(() => {
          const retryInterface = this.shadowRoot?.querySelector(
            "#chat-interface",
          ) as any;
          if (retryInterface && retryInterface.refreshConversation) {
            retryInterface.refreshConversation();
          }
        }, 50);
      }
    });
  }

  private _handleNewConversation() {
    // Clear any stored conversation and switch to chat tab immediately
    this.navigationService.clearStoredData();
    this.selectedTab = "chat";
    setSelectedTab("chat"); // Update store immediately

    showToast("Starting new conversation", "success");

    // Force immediate re-render for smooth transition
    this.requestUpdate();

    // Use requestAnimationFrame for smooth conversation initialization
    requestAnimationFrame(() => {
      const chatInterface = this.shadowRoot?.querySelector(
        "#chat-interface",
      ) as any;
      if (chatInterface && chatInterface.startNewConversation) {
        chatInterface.startNewConversation();
      } else {
        // Fallback - wait for next render cycle
        setTimeout(() => {
          const retryInterface = this.shadowRoot?.querySelector(
            "#chat-interface",
          ) as any;
          if (retryInterface && retryInterface.startNewConversation) {
            retryInterface.startNewConversation();
          }
        }, 50);
      }
    });
  }

  private async _requireAuthentication() {
    // Only show auth modal if we're in unauthenticated state
    if (this.authState !== "unauthenticated") {
      return;
    }

    // Wait for the component to update and render the modal
    await this.updateComplete;

    const modal =
      this.shadowRoot &&
      (this.shadowRoot.querySelector("diamyn-auth-modal") as any);
    if (modal) {
      try {
        await modal.show();
        showToast("Authentication successful", "success");
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Authentication failed";
        showToast(errorMessage, "error");
        throw error;
      }
    } else {
      console.warn("Auth modal not found in DOM");
    }
  }

  private async _handleUserLogout() {
    try {
      // Sign out from Firebase
      await this.authService.signOut();

      // Clear local storage and reset state
      this.currentUser = null;
      this.userWorkspaceId = null;
      this.chatKey++; // Force chat interface re-render

      // Reset store state
      setUserWorkspaceId(null);
      setSelectedTab("chat");

      // Show success message
      showToast("Signed out successfully", "success");

      // Show auth modal to require re-authentication
      setTimeout(() => {
        this._requireAuthentication();
      }, 500); // Small delay to let the success toast show
    } catch (error) {
      console.error("Logout error:", error);
      showToast("Error signing out. Please try again.", "error");
    }
  }

  private async _handleEarlyAccessGranted() {
    // Transition to checking state briefly, then to ready
    this.authState = "checking-access";

    try {
      // Refresh auth service early access status
      await this.authService.refreshEarlyAccessStatus();

      // Initialize workspace
      if (!this.userWorkspaceId) {
        await this._initUserWorkspace();
        await this.loadContentData();
      }
      this.authState = "ready";
    } catch (error) {
      console.error(
        "🔍 DiamynApp: Error initializing after access granted:",
        error,
      );
      this.authState = "ready"; // Still proceed even if workspace init fails
    }
  }

  private _getLoadingTitle(): string {
    switch (this.authState) {
      case "authenticating":
        return "Signing In...";
      case "checking-access":
        return "Checking Access...";
      default:
        return "Loading...";
    }
  }

  private _getLoadingDescription(): string {
    switch (this.authState) {
      case "authenticating":
        return "Completing authentication process...";
      case "checking-access":
        return "Verifying access permissions and initializing workspace...";
      case "recovering-session":
        return "Recovering session... Please wait...";
      default:
        return "Checking authentication and access permissions...";
    }
  }

  private async _attemptSessionRecovery(): Promise<void> {
    this.authState = "recovering-session";

    try {
      // Attempt to recover the session with fresh token
      const recoverySuccessful = await this.authService.attemptTokenRecovery();

      if (recoverySuccessful) {
        // Retry the early access check with fresh token
        const hasAccess = await this.authService.checkEarlyAccess(true);

        if (hasAccess) {
          // Initialize workspace if needed
          if (!this.userWorkspaceId) {
            await this._initUserWorkspace();
            await this.loadContentData();
          }
          this.authState = "ready";
        } else {
          this.authState = "needs-access";
        }
      } else {
        this.authState = "needs-access";
      }
    } catch (error) {
      console.error("❌ DiamynApp: Session recovery error:", error);
      this.authState = "needs-access";
    }
  }

  private _closeFeatureModal() {
    this.showFeatureModal = false;
  }

  private _getPlatform(): string {
    return this.officeService.getPlatform();
  }

  private _getPlatformInfo() {
    const platformInfo: Record<
      string,
      {
        icon: string;
        text: string;
        title: string;
        subtitle: string;
        features: Array<{ name: string; available: boolean }>;
      }
    > = {
      "windows-com": {
        icon: "🖥️",
        text: "Windows PowerPoint",
        title: "Windows PowerPoint - Full Features",
        subtitle:
          "You have access to all advanced features including formatting preservation and enhanced table support.",
        features: [
          { name: "Formatting Preservation", available: true },
          { name: "Advanced Table Support", available: true },
          { name: "Slide Analysis", available: true },
          { name: "Selection Context", available: true },
          { name: "Text & Table Extraction", available: true },
        ],
      },
      "office-js": {
        icon: "🍎",
        text: "Mac/Web PowerPoint",
        title: "Mac/Web PowerPoint - Standard Features",
        subtitle:
          "You have access to core features. Some advanced formatting options are only available on Windows.",
        features: [
          { name: "Text Extraction", available: true },
          { name: "Text Insertion", available: true },
          { name: "Table Extraction", available: true },
          { name: "Auto Titles", available: true },
          { name: "Advanced Formatting", available: false },
        ],
      },
      browser: {
        icon: "🌐",
        text: "Web Browser",
        title: "Web Browser - Basic Features",
        subtitle:
          "For full PowerPoint integration, please open this add-in within PowerPoint.",
        features: [
          { name: "AI Chat", available: true },
          { name: "File Upload", available: true },
          { name: "Conversation History", available: true },
          { name: "PowerPoint Integration", available: false },
          { name: "Content Extraction", available: false },
        ],
      },
    };

    return platformInfo[this._getPlatform()] || platformInfo.browser;
  }

  private _selectTab(tab: "chat" | "content") {
    if (this.selectedTab === tab) return;
    setSelectedTab(tab);
    // Preload content data if switching to content tab
    if (tab === "content" && this.userWorkspaceId) {
      import("../services/api-service.js").then(({ apiService }) => {
        apiService.loadContentData(this.userWorkspaceId!);
      });
    }
  }

  /**
   * Gets the userId from Firebase authentication.
   * Returns null if not authenticated.
   */
  private _getUserIdFromAuth(): string | null {
    const currentUser = this.authService.getCurrentUser();
    return currentUser?.uid || null;
  }

  /**
   * Attempts to get the current PowerPoint file name and a unique file hash.
   * Returns { fileName, fileHash } with fallbacks if not available.
   */
  private async _getFileInfoForWorkspace(): Promise<{
    fileName: string;
    fileHash: string;
  }> {
    let fileName = "default";
    let fileHash = "default";
    try {
      const userId = this._getUserIdFromAuth() || "";
      // Try COM add-in first
      if (this.officeService.isAvailable()) {
        const info = await this.officeService.getPresentationInfo();
        if (info && info.fileHash) {
          fileName = info.presentationName;
          // Combine fileHash and userId for uniqueness per user
          // Option 1: Append and hash again (SHA-256)
          const combined = `${info.fileHash}:${userId}`;
          // Use browser crypto.subtle if available, else fallback to btoa
          if (window.crypto?.subtle) {
            const encoder = new TextEncoder();
            const data = encoder.encode(combined);
            const hashBuffer = await window.crypto.subtle.digest(
              "SHA-256",
              data,
            );
            fileHash = Array.from(new Uint8Array(hashBuffer))
              .map((b) => b.toString(16).padStart(2, "0"))
              .join("");
          } else {
            fileHash = btoa(combined);
          }
          return { fileName, fileHash };
        }
      }
      // Fallback: Office.js or browser
      const capabilities = this.officeService.getCapabilities();
      if (
        capabilities?.officeJs &&
        typeof Office !== "undefined" &&
        Office.context?.document?.url
      ) {
        const url = Office.context.document.url;
        const urlParts = url.split("/");
        const fileNameWithExt = urlParts[urlParts.length - 1];
        fileName = decodeURIComponent(fileNameWithExt);
        fileHash = btoa(`${fileName}:${userId}`);
      }
    } catch (e) {
      // fallback to defaults
    }
    return { fileName, fileHash };
  }

  private async _initUserWorkspace() {
    const userId = this._getUserIdFromAuth();
    if (!userId) {
      setUserWorkspaceId(null);
      return;
    }
    const { fileName, fileHash } = await this._getFileInfoForWorkspace();
    try {
      const ws = await fetchOrCreateUserWorkspace(userId, fileHash, fileName);
      // Load workspace-specific state before setting the workspace ID
      loadPersistedStateForWorkspace(ws.id);
      // Set workspace ID on FileUploadManager for isolation
      FileUploadManager.getInstance().setWorkspaceId(ws.id);
      setUserWorkspaceId(ws.id);
    } catch (e) {
      loadPersistedStateForWorkspace(null);
      FileUploadManager.getInstance().setWorkspaceId(null);
      setUserWorkspaceId(null);
      showToast("Failed to load user workspace", "error");
    }
  }

  private async loadContentData() {
    const userWorkspaceId = appStore.get().userWorkspaceId;
    if (userWorkspaceId) {
      try {
        await apiService.loadContentData(userWorkspaceId);
      } catch (error) {
        console.error("Failed to load content data:", error);
        showToast("Failed to load content data", "error");
      }
    }
  }
}
