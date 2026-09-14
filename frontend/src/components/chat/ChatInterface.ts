import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import { registerUploadedFile } from "../../services/api/files.js";
import {
  ConversationsApi,
  TagChatApi,
  TagChatResponse,
} from "../../services/api/index.js";
import type {
  ProgressUpdate,
  TagContent,
} from "../../services/api/tag-chat.js";
import { addConversationToUserWorkspace } from "../../services/api/userWorkspace.js";
import { AuthService } from "../../services/auth.js";
import { MessageService } from "../../services/chat/MessageService.js";
import { ConversationService } from "../../services/conversation.service.js";
import { DragDropService } from "../../services/drag-drop.service.js";
import { FileUploadManager } from "../../services/file-upload-manager.service.js";
import { FileUploadService } from "../../services/file-upload.service.js";
import { NavigationService } from "../../services/navigation.service.js";
import { appStore } from "../../services/store.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
import type {
  ChatMessage,
  FileUpload as FileUploadType,
  TagChatChart,
  TagChatSemanticData,
  TagChatTable,
  TagChatTableCell,
  TagChatTextDiff,
} from "../../types.js";
import "../auth/AuthModal.js";
import "../ui/Button.js";
import "../ui/ChartActionModal.js";
import "../ui/ConversationDropdown.js";
import "../ui/EmptyState.js";
import "../ui/FeatureIndicator.js";
import "../ui/LoadingIndicator.js";
import "../ui/ProgressIndicator.js";
import "../ui/Spinner.js";
import "../ui/TagModal.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./ChatInterface.styles.js";
import "./ChatMessage.js";
import "./ChatMessages.js";
import "./FileUpload.js";
import "./InputWithTagPills.js";
import "./StreamingContainer.js";
import "./TextDiff.js";

// Attachment-specific interfaces for better type safety
interface AttachedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  extension: string;
  gcsUrl?: string;
}

interface AttachedTag {
  id: string;
  name: string;
  associatedFileIds: string[];
  filesExpanded: boolean;
}

@customElement("diamyn-chat-interface")
export class ChatInterface extends LitElement {
  // Constants
  private static readonly ATTACHMENT_LIMIT = 3;
  private static readonly SCROLL_DELAY_MS = 10;
  @state() private messages: ChatMessage[] = [];
  @state() private inputValue = "";
  @state() private isLoading = false;
  @state() private files: FileUploadType[] = [];
  @state() private dragOver = false;
  @state() private conversationId: string | null = null;
  @state() private conversationTitle = "New Conversation";

  @property({ type: Boolean, reflect: true }) active = true; // Whether the chat tab is visible

  @property({ type: String }) userWorkspaceId: string | null = null;
  @state() private attachedFiles: AttachedFile[] = [];
  @state() private attachedTags: AttachedTag[] = [];
  @state() private allFiles: any[] = []; // Keep as any for now since these come from store
  @state() private allTags: any[] = []; // Keep as any for now since these come from store
  @state() private selectedTag: any = null;
  @state() private showTagModal = false;
  @state() private showKeyboardHelp = false;

  private authService = AuthService.getInstance();
  private fileUploadService = FileUploadService.getInstance();
  private navigationService = NavigationService.getInstance();
  private messageService = MessageService.getInstance();
  private conversationService = ConversationService.getInstance();
  private fileUploadManager = FileUploadManager.getInstance();
  private fileInput?: HTMLInputElement;
  private dragDropService?: DragDropService;

  // Store subscription
  private unsubscribe?: () => void;

  // Autoscroll management with Intersection Observer
  private intersectionObserver?: IntersectionObserver;
  private lastMessageElement?: HTMLElement;
  private isUserNearBottom = true;

  static styles = styles;

  updated(changedProps: Map<string, any>) {
    super.updated(changedProps);
    if (
      (changedProps.has("active") && this.active) ||
      changedProps.has("messages")
    ) {
      this._scrollToBottom("updated");
    }
  }

  async connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.userWorkspaceId = state.userWorkspaceId;
      this.allFiles = state.files || [];
      this.allTags = state.tags || [];
      this.requestUpdate();
    });

    // Setup global keyboard shortcuts
    this.setupKeyboardShortcuts();
    // Fetch latest tags and files for the workspace
    if (this.userWorkspaceId) {
      try {
        await apiService.loadContentData(this.userWorkspaceId);
      } catch (error) {
        // Show a toast or log error, but don't block UI
        showToast("Failed to load content data", "error");
        console.error("Failed to load content data:", error);
      }
    }

    await UnifiedOfficeService.initialize();

    this._setupDragAndDrop();

    // Setup autoscroll with Intersection Observer
    this._setupIntersectionObserver();

    // Restore conversation state and handle initial messages
    await this._restoreConversationState();

    // Restore files from session storage if available
    this._restoreFilesFromStorage();
  }

  private async _restoreConversationState(): Promise<void> {
    try {
      const result = await this.conversationService.restoreConversationState();
      this.conversationId = result.conversationId;
      this.conversationTitle = result.conversationTitle;
      this.inputValue = result.inputValue;
      this.messages = result.messages;
      setTimeout(
        () => this._scrollToBottom("restoreConversation"),
        ChatInterface.SCROLL_DELAY_MS,
      );
    } catch (error) {
      console.error(
        "🔍 ChatInterface: Error restoring conversation state:",
        error,
      );
      // Handle initial messages if no conversation state
      await this._handleInitialMessage();
      setTimeout(
        () => this._scrollToBottom("restoreConversation_initialMessage"),
        ChatInterface.SCROLL_DELAY_MS,
      );
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    this.dragDropService?.destroy();
    this.removeKeyboardShortcuts();

    // Cleanup intersection observer
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = undefined;
    }
  }

  private setupKeyboardShortcuts() {
    document.addEventListener("keydown", this.handleGlobalKeydown);
  }

  private removeKeyboardShortcuts() {
    document.removeEventListener("keydown", this.handleGlobalKeydown);
  }

  private handleGlobalKeydown = (e: KeyboardEvent) => {
    // Only handle shortcuts when not in input fields
    const target = e.target as HTMLElement;
    if (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable
    ) {
      return;
    }

    if (e.ctrlKey && e.key === "/") {
      e.preventDefault();
      this.showKeyboardHelp = !this.showKeyboardHelp;
    }
  };

  private closeKeyboardHelp = () => {
    this.showKeyboardHelp = false;
  };

  render() {
    return html`
      <!-- Main Content - Simplified Structure -->
      <main class="main-content">
        <!-- Messages Container - Direct scrollable area -->
        <div class="messages-container">
          <diamyn-chat-messages
            .messages=${this.messages}
            .isLoading=${this.isLoading}
            .availableTags=${this.allTags}
          ></diamyn-chat-messages>

          <!-- File Upload Section after messages -->
          <diamyn-file-upload
            .files="${this.files}"
            @files-changed="${this._handleFilesChanged}"
            @file-error="${this._handleFileError}"
          ></diamyn-file-upload>
        </div>

        <!-- Input Area - Always visible, fixed at bottom -->
        <div class="input-area">
          <div class="input-container">
            <diamyn-input-with-tag-pills
              .inputValue=${this.inputValue}
              .isLoading=${this.isLoading}
              .attachedFiles=${this.attachedFiles}
              .attachedTags=${this.attachedTags}
              .availableTags=${this.allTags}
              .allFiles=${this.allFiles}
              .userWorkspaceId=${this.userWorkspaceId}
              @input-change=${this._handleInputChange}
              @send-message=${this._sendMessage}
              @attach-tag=${this._handleAttachTag}
              @remove-tag=${this._handleRemoveTag}
              @open-file-dialog=${this._openFileDialog}
            ></diamyn-input-with-tag-pills>
          </div>
        </div>
      </main>

      <!-- Drag & Drop Overlay -->
      ${this.dragOver
        ? html`
            <div class="drag-overlay">
              <div class="drag-content">
                <div class="drag-icon">📁</div>
                <h3 class="drag-title">Drop your files here</h3>
                <p class="drag-description">
                  Support for documents, spreadsheets, and text files
                </p>
              </div>
            </div>
          `
        : ""}

      <!-- Hidden File Input -->
      <input
        type="file"
        class="file-input"
        multiple
        accept=".txt,.md,.csv,.tsv,.json,.xml,.pdf,.docx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        @change="${this._handleFileInputChange}"
      />

      <!-- Auth Modal -->
      <diamyn-auth-modal></diamyn-auth-modal>

      <!-- Tag Modal -->
      <diamyn-tag-modal
        .tag=${this.selectedTag}
        .files=${this.allFiles}
        .userWorkspaceId=${this.userWorkspaceId || ""}
        ?open=${this.showTagModal}
        @close=${this._closeTagModal}
      ></diamyn-tag-modal>

      <!-- Chart Action Modal -->
      <diamyn-chart-action-modal></diamyn-chart-action-modal>

      <!-- Keyboard Help Overlay -->
      ${this.showKeyboardHelp
        ? html`
            <div class="keyboard-help-overlay" @click=${this.closeKeyboardHelp}>
              <div
                class="keyboard-help-modal"
                @click=${(e: Event) => e.stopPropagation()}
              >
                <div class="keyboard-help-header">
                  <h3>Keyboard Shortcuts</h3>
                  <button class="close-button" @click=${this.closeKeyboardHelp}>
                    ✕
                  </button>
                </div>
                <div class="keyboard-help-content">
                  <div class="shortcut-section">
                    <h4>AI Components</h4>
                    <div class="shortcut-item">
                      <span class="keys">Alt + A</span>
                      <span class="description">Activity Feed</span>
                    </div>
                    <div class="shortcut-item">
                      <span class="keys">Alt + T</span>
                      <span class="description">Table Updates</span>
                    </div>
                    <div class="shortcut-item">
                      <span class="keys">Alt + R</span>
                      <span class="description">AI Reasoning</span>
                    </div>
                    <div class="shortcut-item">
                      <span class="keys">Alt + P</span>
                      <span class="description">Progress Details</span>
                    </div>
                  </div>
                  <div class="shortcut-section">
                    <h4>General</h4>
                    <div class="shortcut-item">
                      <span class="keys">Escape</span>
                      <span class="description">Collapse panels</span>
                    </div>
                    <div class="shortcut-item">
                      <span class="keys">Ctrl + /</span>
                      <span class="description">Show this help</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `
        : ""}
    `;
  }

  private _handleInputChange(e: CustomEvent) {
    this.inputValue = e.detail.value;

    // Store conversation state when input changes
    this._storeConversationStateToStorage();
  }

  private async _sendMessage() {
    if (
      this.isLoading ||
      (!this.inputValue.trim() && this.files.length === 0)
    ) {
      return;
    }

    // Require at least one tag to be attached
    if (this.attachedTags.length === 0) {
      showToast(
        "Please attach at least one tag before sending your message",
        "info",
      );
      return;
    }

    // Check if any files are still uploading
    const uploadingFiles = this.files.filter((f) => f.uploading);
    if (uploadingFiles.length > 0) {
      showToast(
        `Please wait for ${uploadingFiles.length} file(s) to finish uploading`,
        "info",
      );
      return;
    }

    // Check if any files failed to upload
    const failedFiles = this.files.filter((f) => f.error);
    if (failedFiles.length > 0) {
      showToast(
        `${failedFiles.length} file(s) failed to upload. Please remove them or try again.`,
        "error",
      );
      return;
    }

    const userMessage = this.inputValue.trim();
    const attachedFiles = [...this.files];
    const attachedTags = [...this.attachedTags]; // Capture tags before clearing

    // Start loading state immediately for smooth transition
    this.isLoading = true;

    // Add messages to UI first
    const newMessages = [...this.messages];

    // Add file messages first (if any)
    for (const fileUpload of attachedFiles) {
      const extension = fileUpload.name.slice(fileUpload.name.lastIndexOf("."));
      const fileMessage = {
        role: "user" as const,
        content: {
          text: `Uploaded file: ${fileUpload.name}`,
        },
        timestamp: new Date(),
        type: "file" as const,
        fileInfo: {
          name: fileUpload.name,
          size: fileUpload.size,
          type: fileUpload.file.type,
          extension: extension,
          gcsUrl: fileUpload.gcsUrl,
        },
        attachedTags: attachedTags.length > 0 ? attachedTags : undefined,
      };
      newMessages.push(fileMessage);
    }

    // Add user text message (if any)
    if (userMessage) {
      const textMessage = {
        role: "user" as const,
        content: {
          text: userMessage,
        },
        timestamp: new Date(),
        type: "text" as const,
        attachedTags: attachedTags.length > 0 ? attachedTags : undefined,
      };
      newMessages.push(textMessage);
    }

    // Create placeholder assistant message for streaming display IMMEDIATELY
    const streamingMessage = {
      role: "llm" as const,
      content: {
        text: "", // Will be filled when complete
        streamingDisplay: true, // Flag to render streaming component
        streamingActive: true, // Track if streaming is active
        streamingEvents: [], // Array to store all streaming events
      },
      timestamp: new Date(),
      type: "text" as const,
      id: `streaming-${Date.now()}`, // Unique ID to update this specific message
    };

    newMessages.push(streamingMessage);
    this.messages = newMessages;

    // Show initial "Starting AI processing..." event immediately
    const initialStreamingUpdate = {
      timestamp: new Date().toISOString(),
      content: "Starting AI processing...",
      type: "processing" as const,
    };

    const updatedStreamingMessage = { ...streamingMessage };
    const updatedContent = { ...(updatedStreamingMessage.content as any) };
    updatedContent.streamingEvents = [initialStreamingUpdate];
    updatedStreamingMessage.content = updatedContent;

    // Update the last message with the initial processing event
    const finalMessages = [...newMessages];
    finalMessages[finalMessages.length - 1] = updatedStreamingMessage;
    this.messages = finalMessages;

    // Scroll to bottom to show the new messages immediately
    setTimeout(() => this._scrollToBottom(), ChatInterface.SCROLL_DELAY_MS);

    // Clear input, files, and attachments with smooth transition
    this.inputValue = "";
    this.files = [];
    this.attachedFiles = [];
    this.attachedTags = [];

    // Progress is now handled by embedded streaming displays in messages

    // Send the actual message in the background
    await this._sendStoredMessage(userMessage, attachedFiles, attachedTags);
  }

  private async _sendStoredMessage(
    userMessage: string,
    attachedFiles: FileUploadType[],
    attachedTags: AttachedTag[],
  ) {
    try {
      this.isLoading = true;

      // Firebase handles auth state automatically

      // Ensure authentication
      if (!this.authService.isAuthenticated()) {
        await this._requireAuthentication();
      }

      // Create conversation if this is the first message
      if (!this.conversationId) {
        const title = await UnifiedOfficeService.generateConversationTitle();
        const conversation =
          await this.conversationService.createConversation(title);
        this.conversationId = conversation.id;
        this.conversationTitle = title;
        // Add conversation to user workspace if available
        if (this.userWorkspaceId) {
          try {
            await addConversationToUserWorkspace(
              this.userWorkspaceId,
              conversation.id,
            );
          } catch (error) {
            console.warn("Failed to add conversation to workspace:", error);
            // Don't fail the whole operation if workspace linking fails
          }
        }
        this._updateDropdown();
      }

      // Send file messages to backend
      for (const fileUpload of attachedFiles) {
        await ConversationsApi.addMessage(
          this.conversationId,
          `Uploaded file: ${fileUpload.name}`,
          "user",
          [
            {
              name: fileUpload.name,
              size: fileUpload.size,
              type: fileUpload.file.type,
              url: fileUpload.gcsUrl,
            },
          ],
        );
      }

      // Send user text message to backend (if any)
      if (userMessage.trim()) {
        await ConversationsApi.addMessage(
          this.conversationId,
          userMessage,
          "user",
          [],
          attachedTags,
        );
      }

      // Check if any tags contain charts and prompt for action if needed
      // DISABLED: Chart modal popup temporarily disabled
      // const { hasCharts, tagNames } = this._checkForChartsInTags(attachedTags);
      let action: "add" | "update" | "add-and-update" | "replace" | undefined;

      // DISABLED: Chart action modal popup
      // if (hasCharts) {
      //   try {
      //     action = await this._promptForChartAction(tagNames);
      //   } catch (error) {
      //     // User cancelled the action selection
      //     console.log('User cancelled chart action selection');
      //     return;
      //   }
      // }

      // Send tag-based message (tags are now required)
      await this._sendTagBasedMessage(
        userMessage,
        attachedFiles,
        attachedTags,
        action,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.";

      // Add retry button to toast for non-auth errors
      if (errorMessage.includes("Authentication")) {
        await this._requireAuthentication();
        showToast(errorMessage, "error");
      } else {
        this._showErrorWithRetry(
          errorMessage,
          userMessage,
          attachedFiles,
          attachedTags,
        );
      }
    } finally {
      this.isLoading = false;
      this._scrollToBottom();
    }
  }

  private async _sendTagBasedMessage(
    userMessage: string,
    attachedFiles: FileUploadType[],
    attachedTags: AttachedTag[],
    action?: "add" | "update" | "add-and-update" | "replace",
  ) {
    // Progress is now handled by embedded streaming displays in messages

    try {
      // Prepare tags data from attached tags
      const tags = attachedTags.map((attachedTag) => {
        const fullTag = this.allTags.find((tag) => tag.id === attachedTag.id);
        if (!fullTag) {
          throw new Error(`Tag ${attachedTag.id} not found in current tags`);
        }

        // Map content and include series data for charts
        const mappedContent = (fullTag.content || []).map(
          (content: TagContent) => {
            const baseContent: TagContent = {
              shapeId: content.shapeId,
              slideId: content.slideId,
              slideIndex: content.slideIndex,
              shapeType: content.shapeType,
              contentRows: content.contentRows,
            };

            // For text shapes, include the content field
            if (content.shapeType === "text" && content.content) {
              baseContent.content = content.content;
            }

            // Add chart-specific data if available
            if (content.shapeType === "chart" && content.series) {
              return {
                ...baseContent,
                series: content.series,
                chartType: content.chartType,
                seriesCount: content.seriesCount,
              };
            }

            return baseContent;
          },
        );

        return {
          id: fullTag.id,
          name: fullTag.name,
          content: mappedContent,
          slideMetadata: fullTag.slideMetadata,
          fileIds: fullTag.fileIds || [],
        };
      });

      // Prepare linked files from attached files and tag-linked files
      const linkedFiles: any[] = [];

      // Add directly attached files
      for (const fileUpload of attachedFiles) {
        if (fileUpload.gcsUrl) {
          linkedFiles.push({
            id: `upload-${fileUpload.name}`,
            name: fileUpload.name,
            gcsUrl: fileUpload.gcsUrl,
          });
        }
      }

      // Add files linked to attached tags
      for (const attachedTag of tags) {
        if (attachedTag) {
          for (const fileId of attachedTag.fileIds) {
            const linkedFile = this.allFiles.find((file) => file.id === fileId);
            if (linkedFile && (linkedFile.gcsUrl || linkedFile.url)) {
              linkedFiles.push({
                id: linkedFile.id,
                name: linkedFile.name,
                gcsUrl: linkedFile.gcsUrl || linkedFile.url,
              });
            }
          }
        }
      }

      // Component references are already declared at function level

      // Streaming message was already created in _sendMessage() - just use existing one

      // Progress callback to update UI
      const onProgress = async (update: ProgressUpdate) => {
        // Progress updates are now handled by embedded streaming displays

        // Find the active streaming message and add the event directly to it
        const streamingMessageIndex = this.messages.findIndex(
          (msg) =>
            msg.role === "llm" &&
            msg.content &&
            typeof msg.content === "object" &&
            "streamingActive" in msg.content &&
            msg.content.streamingActive === true,
        );

        if (streamingMessageIndex !== -1) {
          // Convert progress update to streaming update
          const streamingUpdate = this.convertProgressToStreamingUpdate(update);

          // Create updated message with new event
          const updatedMessage = { ...this.messages[streamingMessageIndex] };
          const updatedContent = { ...(updatedMessage.content as any) };
          updatedContent.streamingEvents = [
            ...(updatedContent.streamingEvents || []),
            streamingUpdate,
          ];
          updatedMessage.content = updatedContent;

          // Update the message in place
          const newMessages = [...this.messages];
          newMessages[streamingMessageIndex] = updatedMessage;
          this.messages = newMessages;
        } else {
          console.warn(
            "🔄 ChatInterface: No active streaming message found for event:",
            update.stage,
          );
        }

        // Progress is now handled by embedded streaming displays
      };

      // Call the new tag-chat API with progress updates
      const apiPayload = {
        user_text: userMessage,
        tags: tags,
        linked_files: linkedFiles,
        ...(action && { action }),
      };

      const response = await TagChatApi.fetchTagChatWithProgress(
        apiPayload,
        onProgress,
      );

      // Process the response
      this._processTagChatResponse(response);

      // Streaming completion is now handled by the component automatically
    } catch (error) {
      console.error("Tag-based chat error:", error);

      // Error handling is now done by embedded streaming displays

      // Add error to streaming message if one exists
      const streamingMessageIndex = this.messages.findIndex(
        (msg) =>
          msg.role === "llm" &&
          msg.content &&
          typeof msg.content === "object" &&
          "streamingActive" in msg.content &&
          msg.content.streamingActive === true,
      );

      if (streamingMessageIndex !== -1) {
        const errorUpdate = this.convertProgressToStreamingUpdate({
          stage: "error",
          message: "Processing failed",
          timestamp: new Date().toISOString(),
        });

        const updatedMessage = { ...this.messages[streamingMessageIndex] };
        const updatedContent = { ...(updatedMessage.content as any) };
        updatedContent.streamingEvents = [
          ...(updatedContent.streamingEvents || []),
          errorUpdate,
        ];
        updatedContent.streamingActive = false; // Mark as complete
        updatedMessage.content = updatedContent;

        const newMessages = [...this.messages];
        newMessages[streamingMessageIndex] = updatedMessage;
        this.messages = newMessages;
      }

      // Error handling is now done by embedded streaming displays

      throw error; // Re-throw to be handled by the calling method
    }
  }

  private _processTagChatResponse(response: TagChatResponse) {
    // Extract semantic data from response
    const semanticData = this._extractSemanticData(response);

    // Pre-render content using new routing method
    const { citations } = this.messageService.renderTagChatContent(response);

    // Use summary for main message - table content is handled separately in UI
    let responseContent = semanticData.summary;

    // Find and update the existing streaming message
    const streamingMessageIndex = this.messages.findIndex(
      (msg) =>
        msg.role === "llm" &&
        msg.content &&
        typeof msg.content === "object" &&
        "streamingActive" in msg.content &&
        msg.content.streamingActive === true,
    );

    if (streamingMessageIndex !== -1) {
      // Preserve existing streaming events when updating message
      const existingContent = this.messages[streamingMessageIndex]
        .content as any;
      const existingEvents = existingContent.streamingEvents || [];

      // Update the existing streaming message with final content
      const updatedMessage = {
        ...this.messages[streamingMessageIndex],
        content: citations
          ? {
              text: responseContent,
              citations: citations,
              tagChatData: semanticData,
              textRefinements: semanticData.textRefinements,
              streamingDisplay: true, // Keep streaming display visible
              streamingActive: false, // Mark as complete
              streamingEvents: existingEvents, // Preserve all events
            }
          : {
              text: responseContent,
              tagChatData: semanticData,
              textRefinements: semanticData.textRefinements,
              streamingDisplay: true, // Keep streaming display visible
              streamingActive: false, // Mark as complete
              streamingEvents: existingEvents, // Preserve all events
            },
        timestamp: new Date(),
      };

      // Update the message in place
      const newMessages = [...this.messages];
      newMessages[streamingMessageIndex] = updatedMessage;
      this.messages = newMessages;

      // Send assistant response to backend (send full content object to preserve structure)
      ConversationsApi.addMessage(
        this.conversationId!,
        updatedMessage.content,
        "assistant",
        [],
        [],
      );
    } else {
      // Fallback: create new message if streaming message not found
      const assistantMessage = {
        role: "llm" as const,
        content: citations
          ? {
              text: responseContent,
              citations: citations,
              tagChatData: semanticData,
              textRefinements: semanticData.textRefinements,
            }
          : {
              text: responseContent,
              tagChatData: semanticData,
              textRefinements: semanticData.textRefinements,
            },
        timestamp: new Date(),
        type: "text" as const,
      };

      this.messages = [...this.messages, assistantMessage];
      ConversationsApi.addMessage(
        this.conversationId!,
        assistantMessage.content,
        "assistant",
        [],
        [],
      );
    }
  }

  private convertProgressToStreamingUpdate(update: any): Omit<any, "id"> {
    const baseUpdate = {
      timestamp: update.timestamp || new Date().toISOString(),
      content: update.message || `Processing ${update.stage}...`,
      details: update.details,
    };

    // Map actual SSE stages to StreamingUpdate types
    switch (update.stage) {
      case "tool_call":
        return {
          ...baseUpdate,
          type: "tool_call" as const,
          toolId: update.tool_id,
          toolName: update.tool_name,
          status: update.status || "running",
        };
      case "tool_update":
        return {
          ...baseUpdate,
          type: "tool_update" as const,
          toolId: update.tool_id,
          status: update.status || "running",
        };
      case "llm_thinking":
        return {
          ...baseUpdate,
          type: "thinking" as const,
          content: update.content || update.message || "AI is thinking...",
        };
      case "llm_chunk":
        return {
          ...baseUpdate,
          type: "llm_message" as const,
          content: update.content || update.message || "",
        };
      case "cell_update":
        return {
          ...baseUpdate,
          type: "cell_update" as const,
          details: {
            ...update.details,
            row: update.details?.row,
            column: update.details?.column,
            oldValue: update.details?.old_value,
            newValue: update.details?.new_value,
            citation: update.details?.citation,
          },
        };
      case "complete":
        return { ...baseUpdate, type: "complete" as const };
      case "error":
        return { ...baseUpdate, type: "error" as const };
      default:
        return { ...baseUpdate, type: "processing" as const };
    }
  }

  /**
   * Extracts semantic data from TagChatResponse for Firestore storage
   */
  private _extractSemanticData(response: TagChatResponse): TagChatSemanticData {
    const tables: TagChatTable[] = [];
    const charts: TagChatChart[] = [];
    const textDiffs: TagChatTextDiff[] = [];
    let totalChanges = 0;

    // Process updated tags to extract semantic data
    if (response.updated_tags && response.updated_tags.length > 0) {
      for (const updatedTag of response.updated_tags) {
        for (const contentItem of updatedTag.content || []) {
          if (contentItem.suggestions && contentItem.suggestions.length > 0) {
            if (contentItem.shapeType === "table") {
              // Extract table structure
              const suggestions = contentItem.suggestions;
              if (suggestions.length > 0) {
                // Extract cells with change tracking (flattened for Firestore)
                const cells: TagChatTableCell[] = [];

                // Handle both old format (2D array) and new format (flat array with row/column properties)
                if (Array.isArray(suggestions[0])) {
                  // Old format: 2D array
                  suggestions.forEach((row: any[], rowIndex: number) => {
                    row.forEach((cell: any, colIndex: number) => {
                      // Create cell with change tracking
                      const cellData: TagChatTableCell = {
                        rowIndex,
                        colIndex,
                        value: cell.value || "",
                      };

                      // Add change tracking if cell was modified
                      if (
                        cell.oldValue !== undefined &&
                        cell.oldValue !== cell.value
                      ) {
                        cellData.oldValue = cell.oldValue || "";
                        totalChanges++;
                      }

                      // Add citation if present
                      if (cell.citation) {
                        cellData.citation = cell.citation;
                      }

                      cells.push(cellData);
                    });
                  });
                } else {
                  // New format: flat array with row/column properties
                  suggestions.forEach((suggestion: any) => {
                    const cellData: TagChatTableCell = {
                      rowIndex: (suggestion.row || 1) - 1, // Convert 1-based to 0-based
                      colIndex: (suggestion.column || 1) - 1, // Convert 1-based to 0-based
                      value: suggestion.value || "",
                    };

                    // Add change tracking if cell was modified
                    if (
                      suggestion.oldValue !== undefined &&
                      suggestion.oldValue !== suggestion.value
                    ) {
                      cellData.oldValue = suggestion.oldValue || "";
                      totalChanges++;
                    }

                    // Add citation if present
                    if (suggestion.citation) {
                      cellData.citation = suggestion.citation;
                    }

                    cells.push(cellData);
                  });
                }
                const currentFullTag = this.allTags.find(
                  (tag) => tag.id === updatedTag.id,
                );
                // Add table to semantic data
                tables.push({
                  cells,
                  rowCount: suggestions.length,
                  colCount: suggestions[0].length,
                  metadata: {
                    tagName: currentFullTag?.name,
                    slideIndex: contentItem.slideIndex,
                    shapeType: contentItem.shapeType,
                    shapeId: contentItem.shapeId,
                  },
                });
              }
            } else if (contentItem.shapeType === "chart") {
              // Extract chart structure with unified table format
              const suggestions = contentItem.suggestions;
              if (suggestions.length > 0) {
                // Create unified cells structure (same as tables)
                const cells: any[] = [];
                suggestions.forEach((row: any[], rowIndex: number) => {
                  row.forEach((cell: any, colIndex: number) => {
                    const cellData: any = {
                      rowIndex,
                      colIndex,
                      value: cell.value || "",
                    };

                    // Add change tracking if cell was modified
                    if (
                      cell.oldValue !== undefined &&
                      cell.oldValue !== cell.value
                    ) {
                      cellData.oldValue = cell.oldValue;
                      if (cell.citation) {
                        cellData.citation = cell.citation;
                      }
                      totalChanges++;
                    }

                    cells.push(cellData);
                  });
                });

                // Extract chart-specific data using helper method
                const { seriesPoints, excelCells, seriesCount, maxPoints } =
                  this._processChartData(suggestions);

                const currentFullTag = this.allTags.find(
                  (tag) => tag.id === updatedTag.id,
                );

                // Find matching chart content from tag to get original series data
                let originalChartContent = null;
                if (currentFullTag?.content) {
                  originalChartContent = currentFullTag.content.find(
                    (content: any) =>
                      content.shapeType === "chart" &&
                      content.shapeId === contentItem.shapeId,
                  );
                }

                // Add chart to semantic data with unified structure
                charts.push({
                  // Original series data from COM event (preserved for updates)
                  series: originalChartContent?.series,
                  // Updated series data from API response (for storage, not UI)
                  updatedSeries: contentItem.series,
                  // Unified table structure (same as TagChatTable)
                  rowCount: suggestions.length,
                  colCount: suggestions[0]?.length || 0,
                  // Chart-specific fields
                  chartType: originalChartContent?.chartType || "unknown",
                  seriesCount: originalChartContent?.seriesCount || seriesCount,
                  maxPointsPerSeries: maxPoints,
                  seriesPoints,
                  excelCells,
                  excelRowCount: suggestions.length,
                  excelColCount: suggestions[0]?.length || 0,
                  worksheetNames: ["Sheet1"],
                  ranges: [
                    `Sheet1!$A$1:$${String.fromCharCode(65 + (suggestions[0]?.length || 1) - 1)}$${suggestions.length}`,
                  ],
                  metadata: {
                    tagName: currentFullTag?.name || "Unknown",
                    slideIndex: contentItem.slideIndex,
                    shapeType: contentItem.shapeType,
                    shapeId: contentItem.shapeId,
                    title: `Chart from ${currentFullTag?.name || "slide"}`,
                  },
                });
              }
            } else if (contentItem.shapeType === "text") {
              // Extract text diff data
              const suggestions = contentItem.suggestions;
              suggestions.forEach((suggestionGroup: any[]) => {
                suggestionGroup.forEach((suggestion: any) => {
                  const { oldValue, value, citation } = suggestion;

                  // Only store if there are actual changes
                  if (oldValue && oldValue !== value) {
                    textDiffs.push({
                      oldValue,
                      newValue: value,
                      citation: citation || undefined,
                      shapeId: contentItem.shapeId,
                      slideId: contentItem.slideId,
                      slideIndex: contentItem.slideIndex,
                    });
                    totalChanges++;
                  }
                });
              });
            }
          }
        }
      }
    }

    // Generate summary
    const summary = this._generateSemanticSummary(
      totalChanges,
      response.updated_tags?.length || 0,
      response.text_refinements?.length || 0,
    );

    return {
      summary,
      tables,
      charts,
      textDiffs,
      textRefinements: response.text_refinements || [],
      schemaVersion: 1,
      hasUpdates: totalChanges > 0,
      updatedTagsCount: response.updated_tags?.length || 0,
      totalChanges,
    };
  }

  /**
   * Generates user-friendly summary text from semantic data
   */
  private _generateSemanticSummary(
    totalChanges: number,
    tagCount: number,
    refinementCount: number,
  ): string {
    let summaryParts: string[] = [];

    // Generate summary based on what was processed
    if (totalChanges > 0) {
      const tagText = tagCount === 1 ? "tag" : "tags";
      const updateText = totalChanges === 1 ? "item" : "items";

      summaryParts.push(
        `Updated ${totalChanges} ${updateText} across ${tagCount} ${tagText} based on your reference files.`,
      );
    }

    // Add text refinements summary
    if (refinementCount > 0) {
      const refinementText =
        refinementCount === 1 ? "text improvement" : "text improvements";
      summaryParts.push(
        `Found ${refinementCount} suggested ${refinementText}.`,
      );
    }

    // Fallback if no meaningful content
    if (summaryParts.length === 0) {
      return "Analysis complete. No updates or text refinements were suggested based on the current data and reference files.";
    }

    return summaryParts.join(" ");
  }

  private async _requireAuthentication() {
    const modal =
      this.shadowRoot &&
      (this.shadowRoot.querySelector("diamyn-auth-modal") as any);
    if (modal) {
      try {
        const credentials = await modal.show();
        await this.authService.signInWithEmail(
          credentials.username,
          credentials.password,
        );
        showToast("Authentication successful", "success");
      } catch (error) {
        showToast("Authentication failed", "error");
        throw error;
      }
    }
  }

  private _showErrorWithRetry(
    errorMessage: string,
    userMessage: string,
    attachedFiles: FileUploadType[],
    attachedTags: AttachedTag[] = [],
  ) {
    // Add an error message to the chat that includes a retry button
    const errorHtml = `
      <div class="error-message">
        <div class="error-text">${errorMessage}</div>
        <button class="retry-button" onclick="this.closest('diamyn-chat-interface')._retryLastMessage()">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
            <path d="M21 3v5h-5"/>
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
            <path d="M3 21v-5h5"/>
          </svg>
          Retry
        </button>
      </div>
    `;

    const errorChatMessage = {
      role: "llm" as const,
      content: {
        text: errorHtml,
      },
      timestamp: new Date(),
      type: "text" as const,
    };

    this.messages = [...this.messages, errorChatMessage];

    // Store retry context
    this._lastFailedMessage = { userMessage, attachedFiles, attachedTags };

    // Also show toast for immediate feedback
    showToast(errorMessage, "error");
  }

  private _lastFailedMessage: {
    userMessage: string;
    attachedFiles: FileUploadType[];
    attachedTags: AttachedTag[];
  } | null = null;

  public async _retryLastMessage() {
    if (!this._lastFailedMessage) return;

    const { userMessage, attachedFiles, attachedTags } =
      this._lastFailedMessage;

    // Remove the error message from chat
    this.messages = this.messages.filter((msg) => {
      const contentText = msg.content.text;
      return !contentText.includes("error-message");
    });

    // Restore the input, files, and tags
    this.inputValue = userMessage;
    this.files = attachedFiles;
    this.attachedTags = attachedTags;

    // Clear the retry context
    this._lastFailedMessage = null;

    // Retry sending the message
    await this._sendMessage();
  }

  private _openFileDialog() {
    if (!this.fileInput) {
      this.fileInput =
        (this.shadowRoot &&
          (this.shadowRoot.querySelector(".file-input") as HTMLInputElement)) ||
        undefined;
    }
    if (this.fileInput) {
      this.fileInput.click();
    }
  }

  private async _handleFileInputChange(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length) {
      const fileUpload =
        this.shadowRoot &&
        (this.shadowRoot.querySelector("diamyn-file-upload") as any);

      if (fileUpload) {
        // Process files with duplicate detection before adding to upload component
        const results = await this.fileUploadManager.processMultipleFiles(
          input.files,
          async (file: File) => {
            // Return file object for FileUpload component (not actually uploading here)
            return {
              name: file.name,
              size: file.size,
              file: file,
              uploading: false,
              uploaded: false,
              error: null,
              gcsUrl: null,
            };
          },
        );

        // Filter out duplicates and add successful ones to upload component
        const validFiles = results
          .filter((r) => r.success && !r.isDuplicate)
          .map((r) => r.file);

        const duplicates = results.filter((r) => r.isDuplicate).length;
        if (duplicates > 0) {
          showToast(`${duplicates} duplicate file(s) skipped`, "info");
        }

        if (validFiles.length > 0) {
          // Create FileList from valid files
          const dt = new DataTransfer();
          validFiles.forEach((fileObj) => {
            dt.items.add(fileObj.file);
          });

          fileUpload.addFiles(dt.files);
        }
      }

      input.value = "";
    }
  }

  private async _handleFilesChanged(e: CustomEvent) {
    const newFiles = e.detail.files as FileUploadType[];
    this.files = newFiles;

    // Store files in session storage for persistence across tab switches
    this._storeFilesToStorage();

    // Start uploading files to GCS immediately using shared service
    try {
      await this.fileUploadService.uploadAllFiles(
        this.files,
        (updatedFiles) => {
          this.files = updatedFiles;
          // Update stored files after upload
          this._storeFilesToStorage();
        },
        {
          onFileUploaded: async (file, gcsUrl) => {
            // Register uploaded file with the user workspace
            if (this.userWorkspaceId) {
              try {
                await registerUploadedFile(this.userWorkspaceId, {
                  name: file.name,
                  size: file.size,
                  type: file.file.type,
                  gcsUrl: gcsUrl,
                  uploaded: true,
                });
              } catch (error) {
                console.warn("Failed to register file with workspace:", error);
                // Don't fail the whole operation if workspace registration fails
              }
            }
          },
        },
      );
    } catch (error) {
      // Individual file errors are already handled by the service
    }
  }

  private _storeFilesToStorage(): void {
    if (this.files.length > 0) {
      const serializedFiles = this.fileUploadService.serializeFilesForStorage(
        this.files,
      );
      this.navigationService.storeCurrentFiles(serializedFiles);
    } else {
      this.navigationService.clearCurrentFiles();
    }
  }

  private _restoreFilesFromStorage(): void {
    const storedFiles = this.navigationService.getCurrentFiles();
    if (storedFiles) {
      try {
        const restoredFiles =
          this.fileUploadService.deserializeFilesFromStorage(storedFiles);
        this.files = restoredFiles;
      } catch (error) {
        console.error(
          "🔍 ChatInterface: Error restoring files from storage:",
          error,
        );
        this.navigationService.clearCurrentFiles();
      }
    }
  }

  private _storeConversationStateToStorage(): void {
    const state = {
      conversationId: this.conversationId,
      conversationTitle: this.conversationTitle,
      inputValue: this.inputValue,
    };

    this.conversationService.storeConversationState(state);
  }

  private _handleFileError(e: CustomEvent) {
    showToast(e.detail.message, "error");
  }

  private _setupDragAndDrop() {
    this.dragDropService = new DragDropService(this, {
      onDragStateChange: (isDragging) => {
        this.dragOver = isDragging;
      },
      onDrop: (files) => {
        const fileUpload = this.shadowRoot?.querySelector(
          "diamyn-file-upload",
        ) as any;
        if (fileUpload) {
          fileUpload.addFiles(files);
        }
      },
    });
  }

  /**
   * Setup Intersection Observer for reliable autoscroll
   */
  private _setupIntersectionObserver() {
    this.updateComplete.then(() => {
      const messagesContainer = this.shadowRoot?.querySelector(
        ".messages-container",
      ) as HTMLElement;
      if (!messagesContainer) {
        console.warn("📜 [Autoscroll] Messages container not found");
        return;
      }

      // Create intersection observer to watch last message visibility
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            // If last message is visible, user is near bottom
            this.isUserNearBottom = entry.isIntersecting;
          });
        },
        {
          root: messagesContainer,
          rootMargin: "0px 0px -50px 0px", // Trigger when within 50px of bottom
          threshold: 0.1,
        },
      );

      // Watch for new messages and scroll to them
      this._watchForNewMessages();
    });
  }

  /**
   * Watch for new messages and auto-scroll to them
   */
  private _watchForNewMessages() {
    // Use updated() lifecycle to detect when messages change
    let previousMessageCount = this.messages.length;

    const checkForNewMessages = () => {
      if (this.messages.length > previousMessageCount) {
        this._scrollToLatestMessage();
        previousMessageCount = this.messages.length;
      }
    };

    // Use requestAnimationFrame to check after renders
    const observer = new MutationObserver(() => {
      requestAnimationFrame(checkForNewMessages);
    });

    // Observe the entire component for changes
    observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: false,
    });
  }

  /**
   * Scroll to the latest message if user was near bottom
   */
  private _scrollToLatestMessage() {
    if (!this.isUserNearBottom) {
      return;
    }

    requestAnimationFrame(() => {
      const messagesContainer = this.shadowRoot?.querySelector(
        ".messages-container",
      ) as HTMLElement;
      if (!messagesContainer) return;

      // Find the last message element
      const chatMessages = this.shadowRoot?.querySelector(
        "diamyn-chat-messages",
      );
      if (!chatMessages) return;

      // Scroll to bottom of container
      messagesContainer.scrollTo({
        top: messagesContainer.scrollHeight,
        behavior: "smooth",
      });

      // Update last message element for intersection observer
      setTimeout(() => {
        const lastMessage = chatMessages.shadowRoot?.querySelector(
          ":scope > *:last-child",
        ) as HTMLElement;
        if (lastMessage && lastMessage !== this.lastMessageElement) {
          if (this.lastMessageElement && this.intersectionObserver) {
            this.intersectionObserver.unobserve(this.lastMessageElement);
          }
          this.lastMessageElement = lastMessage;
          if (this.intersectionObserver) {
            this.intersectionObserver.observe(lastMessage);
          }
        }
      }, 100);
    });
  }

  private _scrollToBottom(_trigger: string = "manual") {
    // Force scroll regardless of user position (for manual triggers)
    const wasNearBottom = this.isUserNearBottom;
    this.isUserNearBottom = true;
    this._scrollToLatestMessage();
    this.isUserNearBottom = wasNearBottom;
  }

  // Public method that can be called from parent component
  public async refreshConversation() {
    await this._restoreConversationState();
  }

  // Public method to start a new conversation
  public startNewConversation() {
    // Clear all current state
    this.conversationId = null;
    this.conversationTitle = "New Conversation";
    this.inputValue = "";
    this.messages = [];
    this.files = [];
    this.attachedFiles = [];
    this.attachedTags = [];

    // Clear any stored conversation state
    this.conversationService.clearConversationState();

    // Update the dropdown to reflect new conversation
    this._updateDropdown();

    // Scroll to bottom to show empty state
    setTimeout(
      () => this._scrollToBottom("startNewConversation"),
      ChatInterface.SCROLL_DELAY_MS,
    );
  }

  private _updateDropdown() {
    this.conversationService.updateDropdown(
      this.shadowRoot,
      this.conversationId!,
      this.conversationTitle,
    );
  }

  private async _handleInitialMessage() {
    // Check if there's an initial message from the landing page
    const initialMessageData = this.navigationService.getInitialMessage();
    const initialFiles = this.navigationService.getInitialFiles();

    if (initialMessageData || initialFiles) {
      // Start loading state immediately for smooth transition
      this.isLoading = true;

      // Handle initial files - add them as sent messages
      const newMessages = [...this.messages];
      let deserializedFiles: FileUploadType[] = [];
      if (initialFiles) {
        deserializedFiles =
          this.fileUploadService.deserializeFilesFromStorage(initialFiles);
        for (const fileUpload of deserializedFiles) {
          const extension = fileUpload.name.slice(
            fileUpload.name.lastIndexOf("."),
          );
          const fileMessage = {
            role: "user" as const,
            content: {
              text: `Uploaded file: ${fileUpload.name}`,
            },
            timestamp: new Date(),
            type: "file" as const,
            fileInfo: {
              name: fileUpload.name,
              size: fileUpload.size,
              type: fileUpload.file.type,
              extension: extension,
              gcsUrl: fileUpload.gcsUrl,
            },
          };
          newMessages.push(fileMessage);
        }
        // Don't store files in the upload box since they're now displayed as messages
      }

      // Handle initial message - add it as a sent message
      if (initialMessageData) {
        const userMessage = {
          role: "user" as const,
          content: {
            text: initialMessageData.content,
          },
          timestamp: new Date(),
          type: "text" as const,
        };
        newMessages.push(userMessage);

        // Update messages to show user message as already sent
        this.messages = newMessages;

        // Scroll to bottom to show the new message
        setTimeout(
          () => this._scrollToBottom("handleInitialMessage"),
          ChatInterface.SCROLL_DELAY_MS,
        );

        if (initialMessageData.sendImmediately) {
          // Send the message immediately without setting input value
          setTimeout(() => {
            this._sendStoredMessage(
              initialMessageData.content,
              deserializedFiles,
              [],
            );
          }, 0);
        } else {
          // Legacy behavior - set input and send after delay
          this.inputValue = initialMessageData.content;
          this.files = deserializedFiles;

          // Store conversation state after setting input
          this._storeConversationStateToStorage();

          setTimeout(() => {
            this._sendMessage();
          }, 100);
        }
      } else if (initialFiles) {
        // Files only, no text message
        this.messages = newMessages;

        // Scroll to bottom to show the new messages
        setTimeout(
          () => this._scrollToBottom("handleInitialMessage"),
          ChatInterface.SCROLL_DELAY_MS,
        );

        setTimeout(() => {
          this._sendStoredMessage("", deserializedFiles, []);
        }, 0);
      }
    }
  }

  // Utility methods for attachment management
  private _checkAttachmentLimit(): boolean {
    const totalItems = this.attachedFiles.length + this.attachedTags.length;
    if (totalItems >= ChatInterface.ATTACHMENT_LIMIT) {
      showToast(
        `You can attach up to ${ChatInterface.ATTACHMENT_LIMIT} items per message.`,
        "info",
      );
      return false;
    }
    return true;
  }

  private _handleAttachTag = (e: CustomEvent) => {
    const tag = e.detail;
    if (!tag) return;
    this._attachTag(tag);
  };

  private _handleRemoveTag = (e: CustomEvent) => {
    const tagId = e.detail;
    this._removeTag(tagId);
  };

  // Direct methods for cleaner internal usage
  private _attachTag(tag: any): boolean {
    if (!this._checkAttachmentLimit()) return false;

    if (!this.attachedTags.some((t) => t.id === tag.id)) {
      const attachedTag: AttachedTag = {
        id: tag.id,
        name: tag.name,
        associatedFileIds: tag.fileIds || [],
        filesExpanded: false,
      };
      this.attachedTags = [...this.attachedTags, attachedTag];
      return true;
    }
    return false;
  }

  private _removeTag(tagId: string): void {
    const removedTag = this.attachedTags.find((t) => t.id === tagId);
    this.attachedTags = this.attachedTags.filter((t) => t.id !== tagId);

    // Remove files that were attached via this tag's expansion
    if (removedTag && removedTag.filesExpanded) {
      const tagFileIds = removedTag.associatedFileIds;
      this.attachedFiles = this.attachedFiles.filter((f) => {
        // Keep files that are directly attached or attached via other expanded tags
        const attachedViaOtherTag = this.attachedTags.some(
          (otherTag) =>
            otherTag.filesExpanded && otherTag.associatedFileIds.includes(f.id),
        );
        return !tagFileIds.includes(f.id) || attachedViaOtherTag;
      });
    }
  }

  private _closeTagModal = () => {
    this.showTagModal = false;
    this.selectedTag = null;
  };

  /**
   * Processes chart data from suggestions to extract series points and Excel cells
   */
  private _processChartData(
    suggestions: Array<
      Array<{ value?: any; oldValue?: any; citation?: string } | any>
    >,
  ): {
    seriesPoints: any[];
    excelCells: any[];
    seriesCount: number;
    maxPoints: number;
  } {
    const seriesPoints: any[] = [];
    const excelCells: any[] = [];
    let seriesCount = 0;
    let maxPoints = 0;

    // Process chart data from suggestions (Excel-like format)
    suggestions.forEach(
      (
        row: Array<{ value?: any; oldValue?: any; citation?: string } | any>,
        rowIndex: number,
      ) => {
        row.forEach(
          (
            cell: { value?: any; oldValue?: any; citation?: string } | any,
            colIndex: number,
          ) => {
            // Add to Excel cells for source data
            const cellValue = cell?.value !== undefined ? cell.value : cell;
            const cellData: any = {
              rowIndex,
              colIndex,
              value: cellValue,
              worksheetName: "Sheet1", // Default worksheet name
            };

            // Add change tracking only if cell was actually modified
            if (cell.oldValue !== undefined && cell.oldValue !== cellValue) {
              cellData.oldValue = cell.oldValue;
            }

            if (cell.citation) {
              cellData.citation = cell.citation;
            }

            excelCells.push(cellData);

            // For first row after headers, determine series structure
            if (rowIndex === 0) {
              // Header row - series names
              seriesCount = Math.max(seriesCount, colIndex);
            } else if (rowIndex > 0 && colIndex > 0) {
              // Data rows - create series points
              const seriesIndex = colIndex - 1; // Exclude first column (categories)
              const pointIndex = rowIndex - 1; // Exclude header row
              maxPoints = Math.max(maxPoints, pointIndex + 1);

              const seriesName =
                suggestions[0][colIndex]?.value ||
                suggestions[0][colIndex] ||
                `Series ${seriesIndex + 1}`;

              const pointData: any = {
                seriesIndex,
                pointIndex,
                seriesName,
                value: cellValue,
              };

              // Add change tracking for series points only if actually changed
              if (
                cell.oldValue !== undefined &&
                cell.oldValue !== cellValue &&
                cell.citation
              ) {
                pointData.oldValue = cell.oldValue;
                pointData.citation = cell.citation;
              }

              seriesPoints.push(pointData);
            }
          },
        );
      },
    );

    return { seriesPoints, excelCells, seriesCount, maxPoints };
  }
}
