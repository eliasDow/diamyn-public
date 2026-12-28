import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import { ConversationsApi } from "../../services/api/conversations.js";
import {
  TagChatApi,
  type TagChatRequest,
} from "../../services/api/tag-chat.js";
import { SOURCE_EXTENSIONS } from "../../services/api/upload.js";
import { MessageService } from "../../services/chat/MessageService.js";
import {
  buildRequest,
  citationNumbers,
  reviewData,
} from "../../services/chat/proposal.js";
import { ConversationService } from "../../services/conversation.service.js";
import { DragDropService } from "../../services/drag-drop.service.js";
import { NavigationService } from "../../services/navigation.service.js";
import {
  appStore,
  setCurrentConversation,
  type Tag,
  type File as WorkspaceFile,
} from "../../services/store.js";
import type {
  AttachedTag,
  ChatMessage,
  FileUpload as Attachment,
} from "../../types.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./ChatInterface.styles.js";
import type { FileUpload } from "./FileUpload.js";
import "./FileUpload.js";
import "./ChatMessages.js";
import "./InputWithTagPills.js";

@customElement("diamyn-chat-interface")
export class ChatInterface extends LitElement {
  static styles = styles;

  @property({ type: Boolean, reflect: true }) active = true;
  @state() private messages: ChatMessage[] = [];
  @state() private inputValue = "";
  @state() private isLoading = false;
  @state() private progress = "";
  @state() private failure = "";
  @state() private files: Attachment[] = [];
  @state() private dragOver = false;
  @state() private attachedTags: AttachedTag[] = [];
  @state() private allFiles: WorkspaceFile[] = [];
  @state() private allTags: Tag[] = [];

  private userWorkspaceId: string | null = null;
  private conversationId: string | null = null;
  private conversationTitle = "New Conversation";
  private navigationService = NavigationService.getInstance();
  private messageService = MessageService.getInstance();
  private conversationService = ConversationService.getInstance();
  private dragDropService?: DragDropService;
  private unsubscribe?: () => void;
  private pending?: AbortController;
  private retryRequest?: TagChatRequest;

  protected async updated(changes: Map<string, unknown>) {
    if (
      !this.active ||
      !(
        changes.has("messages") ||
        changes.has("active") ||
        changes.has("progress") ||
        changes.has("failure")
      )
    )
      return;
    const messages = this.renderRoot.querySelector<LitElement>(
      "diamyn-chat-messages",
    );
    await messages?.updateComplete;
    const container = this.renderRoot.querySelector(".messages-container");
    if (container) container.scrollTop = container.scrollHeight;
  }

  async connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.userWorkspaceId = state.userWorkspaceId;
      if (state.files !== this.allFiles && state.filesLoaded) {
        const urls = new Set(
          state.files.map((file) => file.url || file.gcsUrl),
        );
        const kept = this.files.filter(
          (file) => !file.gcsUrl || urls.has(file.gcsUrl),
        );
        if (kept.length !== this.files.length) {
          this.files = kept;
          this.navigationService.storeCurrentFiles(kept);
        }
        if (
          this.retryRequest?.linked_files.some((file) => !urls.has(file.gcsUrl))
        ) {
          this.retryRequest = undefined;
          this.failure =
            "A source changed. Refresh the attachments and send a new request.";
        }
      }
      if (state.tags !== this.allTags) {
        this.attachedTags = this.attachedTags.flatMap((tag) => {
          const current = state.tags.find((item) => item.id === tag.id);
          return current
            ? [
                {
                  ...tag,
                  name: current.name,
                  associatedFileIds: current.fileIds ?? [],
                },
              ]
            : [];
        });
      }
      this.allFiles = state.files;
      this.allTags = state.tags;
    });

    this.dragDropService = new DragDropService(this, {
      onDragStateChange: (active) => {
        this.dragOver = active;
      },
      onDrop: (files) => this.addFiles(files),
    });
    await this.refreshConversation();
  }

  disconnectedCallback() {
    this.pending?.abort();
    this.unsubscribe?.();
    this.dragDropService?.destroy();
    super.disconnectedCallback();
  }

  public async refreshConversation() {
    this.pending?.abort();
    const controller = (this.pending = new AbortController());
    this.isLoading = true;
    this.attachedTags = [];
    this.files = this.navigationService
      .getCurrentFiles()
      .filter(
        (file) =>
          !appStore.get().filesLoaded ||
          this.allFiles.some((source) => source.url === file.gcsUrl),
      );
    this.conversationId = null;
    this.messages = [];
    this.inputValue = "";
    this.failure = "";
    this.progress = "";
    this.retryRequest = undefined;
    try {
      const state = await this.conversationService.restoreConversationState();
      if (controller.signal.aborted) return;
      this.conversationId = state.conversationId;
      this.conversationTitle = state.conversationTitle;
      this.inputValue = state.inputValue;
      this.messages = state.messages;
      setCurrentConversation(this.conversationId, this.conversationTitle);
    } catch {
      if (!controller.signal.aborted)
        this.failure = "Could not open this conversation.";
    } finally {
      if (!controller.signal.aborted) this.isLoading = false;
    }
  }

  public startNewConversation() {
    this.pending?.abort();
    this.navigationService.clearStoredData();
    this.conversationId = null;
    this.conversationTitle = "New Conversation";
    setCurrentConversation(null);
    this.isLoading = false;
    this.retryRequest = undefined;
    this.failure = "";
    this.progress = "";
    this.inputValue = "";
    this.messages = [];
    this.files = [];
    this.attachedTags = [];
  }

  render() {
    return html`
      <main class="main-content">
        <div class="messages-container">
          <diamyn-chat-messages
            .messages=${this.messages}
            .isLoading=${this.isLoading}
            .availableTags=${this.allTags}
          ></diamyn-chat-messages>

          ${this.progress
            ? html`<p role="status">${this.progress}</p>`
            : nothing}
          ${this.failure
            ? html`<div role="alert">
                ${this.failure}
                ${this.retryRequest
                  ? html`<button @click=${this.retry}>Retry</button>`
                  : nothing}
              </div>`
            : nothing}
          <diamyn-file-upload
            .files="${this.files}"
            @files-changed="${this._handleFilesChanged}"
            @file-error="${this._handleFileError}"
          ></diamyn-file-upload>
        </div>

        <div class="input-area">
          <div class="input-container">
            <diamyn-input-with-tag-pills
              .inputValue=${this.inputValue}
              .isLoading=${this.isLoading}
              .attachedTags=${this.attachedTags}
              .availableTags=${this.allTags}
              .allFiles=${this.allFiles}
              .userWorkspaceId=${this.userWorkspaceId}
              @input-change=${this._handleInputChange}
              @send-message=${this._sendMessage}
              @attach-tag=${this._handleAttachTag}
              @remove-tag=${this._handleRemoveTag}
              @open-file-dialog=${() =>
                this.renderRoot
                  .querySelector<HTMLInputElement>(".file-input")
                  ?.click()}
            ></diamyn-input-with-tag-pills>
          </div>
        </div>
      </main>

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

      <input
        type="file"
        class="file-input"
        multiple
        accept=${SOURCE_EXTENSIONS}
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          if (input.files) this.addFiles(input.files);
          input.value = "";
        }}
      />
    `;
  }

  private _handleInputChange(event: CustomEvent<{ value: string }>) {
    this.inputValue = event.detail.value;
    this.saveDraft();
  }

  private saveDraft() {
    this.navigationService.storeCurrentConversationState({
      conversationId: this.conversationId,
      conversationTitle: this.conversationTitle,
      inputValue: this.inputValue,
    });
  }

  private _handleAttachTag({ detail: tag }: CustomEvent<Tag>) {
    if (this.attachedTags.some((item) => item.id === tag.id)) return;
    if (this.attachedTags.length >= 3) {
      showToast("You can attach up to three tags per message.", "info");
      return;
    }
    this.attachedTags = [
      ...this.attachedTags,
      {
        id: tag.id,
        name: tag.name,
        associatedFileIds: tag.fileIds ?? [],
        filesExpanded: false,
      },
    ];
  }

  private _handleRemoveTag(event: CustomEvent<string>) {
    this.attachedTags = this.attachedTags.filter(
      (tag) => tag.id !== event.detail,
    );
  }

  private addFiles(files: FileList) {
    this.renderRoot
      .querySelector<FileUpload>("diamyn-file-upload")
      ?.addFiles(files);
  }

  private _handleFileError(event: CustomEvent<{ message: string }>) {
    showToast(event.detail.message, "error");
  }

  private async _handleFilesChanged(
    event: CustomEvent<{ files: Attachment[] }>,
  ) {
    const workspace = this.userWorkspaceId;
    if (!workspace) return;
    const added = event.detail.files.filter(
      (item) => !item.uploaded && !item.uploading && !item.error,
    );
    this.files = event.detail.files.map((item) =>
      added.includes(item) ? { ...item, uploading: true } : item,
    );
    this.navigationService.storeCurrentFiles(this.files);
    for (const item of added) {
      if (!this.files.some((entry) => entry.file === item.file)) continue;
      let result: Partial<Attachment>;
      try {
        const source = await apiService.uploadFile(workspace, item.file);
        result = { uploaded: true, gcsUrl: source.url };
      } catch (error) {
        result = {
          error: error instanceof Error ? error.message : "Upload failed",
        };
      }
      if (!this.isConnected || this.userWorkspaceId !== workspace) return;
      // A removal or another upload may have changed the list while we were waiting.
      this.files = this.files.map((entry) =>
        entry.file === item.file
          ? { ...entry, ...result, uploading: false }
          : entry,
      );
      this.navigationService.storeCurrentFiles(this.files);
    }
  }

  private async _sendMessage() {
    const instruction = this.inputValue.trim();
    const tags = this.attachedTags;
    const files = this.files;
    if (this.isLoading || !tags.length || (!instruction && !files.length))
      return;
    if (files.some((file) => file.uploading || file.error)) {
      showToast(
        "Wait for uploads to finish and remove any failed files.",
        "info",
      );
      return;
    }

    const controller = (this.pending = new AbortController());
    this.isLoading = true;
    this.failure = "";
    this.retryRequest = undefined;
    this.progress = "Saving message…";
    try {
      const request = buildRequest(
        instruction,
        tags,
        files,
        this.allTags,
        this.allFiles,
      );
      if (!this.conversationId) {
        const conversation = await this.conversationService.createConversation(
          this.userWorkspaceId,
          (instruction || tags.map((tag) => tag.name).join(", ")).slice(0, 80),
        );
        if (controller.signal.aborted) return;
        this.conversationId = conversation.id;
        this.conversationTitle = conversation.title;
        setCurrentConversation(conversation.id, conversation.title);
      }
      const id = this.conversationId;
      await this.messageService.sendFileMessages(id, files);
      if (controller.signal.aborted) return;
      if (instruction)
        await this.messageService.sendTextMessage(id, instruction, tags);
      if (controller.signal.aborted) return;
      this.messages = [
        ...this.messages,
        ...this.messageService.createFileMessages(files),
        ...(instruction
          ? [this.messageService.createTextMessage(instruction, tags)]
          : []),
      ];
      this.inputValue = "";
      this.files = [];
      this.attachedTags = [];
      this.navigationService.clearCurrentFiles();
      this.saveDraft();
      await this.requestProposal(id, request, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted)
        this.failure =
          error instanceof Error
            ? error.message
            : "Could not save your message.";
    } finally {
      if (!controller.signal.aborted) {
        this.progress = "";
        this.isLoading = false;
      }
    }
  }

  private async retry() {
    if (!this.retryRequest || !this.conversationId || this.isLoading) return;
    const controller = (this.pending = new AbortController());
    this.isLoading = true;
    try {
      await this.requestProposal(
        this.conversationId,
        this.retryRequest,
        controller.signal,
      );
    } finally {
      if (!controller.signal.aborted) {
        this.progress = "";
        this.isLoading = false;
      }
    }
  }

  private async requestProposal(
    id: string,
    request: TagChatRequest,
    signal: AbortSignal,
  ) {
    this.failure = "";
    this.retryRequest = undefined;
    this.progress = "Preparing proposal…";
    try {
      const response = await TagChatApi.fetchTagChatWithProgress(
        request,
        (event) => {
          if (!signal.aborted && event.message) this.progress = event.message;
        },
        { signal },
      );
      if (signal.aborted) return;
      const data = reviewData(response, request.tags);
      const content = {
        text: data.summary,
        citations: citationNumbers(data),
        tagChatData: data,
        textRefinements: data.textRefinements,
      };
      this.messages = [
        ...this.messages,
        { role: "llm", content, timestamp: new Date(), type: "text" },
      ];
      try {
        await ConversationsApi.addMessage(id, content, "assistant");
      } catch {
        if (!signal.aborted)
          this.failure =
            "The proposal is visible here but could not be saved to conversation history.";
      }
    } catch (error) {
      if (signal.aborted) return;
      this.failure =
        error instanceof Error
          ? error.message
          : "Could not prepare a proposal.";
      this.retryRequest = request;
    }
  }
}
