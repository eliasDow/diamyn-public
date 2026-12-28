import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import {
  appStore,
  type Tag,
  type File as WorkspaceFile,
} from "../../services/store.js";
import { powerPoint } from "../../services/powerpoint.js";
import {
  generateSmartTagTitle,
  tagDate,
  newestTagsFirst,
} from "../../utils/tag-utils.js";
import "./FileList.js";
import "../ui/Spinner.js";
import "../ui/TagModal.js";
import { styles } from "./ContentManager.styles.js";

@customElement("diamyn-content-manager")
export class ContentManager extends LitElement {
  @property({ type: Array }) tags: Tag[] = [];
  @property({ type: Array }) files: WorkspaceFile[] = [];
  @property({ type: String }) userWorkspaceId = "";

  @state() private isLoading = false;
  @state() private selectedFiles: string[] = [];
  @state() private selectedTag: Tag | null = null;
  @state() private showTagModal = false;
  @state() private deletingTagId: string | null = null;
  @state() private editingTagId: string | null = null;
  @state() private editTagName: string = "";

  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.tags = state.tags;
      if (this.selectedTag)
        this.selectedTag =
          state.tags.find((tag) => tag.id === this.selectedTag?.id) ?? null;
      this.files = state.files;
      this.userWorkspaceId = state.userWorkspaceId || "";
      this.selectedFiles = state.selectedFiles;
      this.isLoading = state.isLoading;
      this.requestUpdate();
    });
    this.loadContentData();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private async loadContentData() {
    const userWorkspaceId = appStore.get().userWorkspaceId;
    if (userWorkspaceId) {
      try {
        await apiService.loadContentData(userWorkspaceId);
      } catch (error) {
        console.error("Failed to load content data:", error);
        this._showToast("Failed to load content data", "error");
      }
    }
  }

  static styles = styles;

  render() {
    return html`
      <div class="content-manager">
        <div class="content-header">
          <div class="content-title">Content Manager</div>
          <div class="content-stats">
            <span>${this.tags.length} tags</span>
            <span>${this.files.length} files</span>
          </div>
        </div>

        ${this.isLoading
          ? html`
              <div class="loading">
                <diamyn-spinner></diamyn-spinner>
                <div class="loading-text">Loading content...</div>
              </div>
            `
          : html`
              <div class="content-body">
                <div class="tags-section ${this._getTagsSectionClass()}">
                  <div class="section-header">
                    <div class="section-title">Tags (${this.tags.length})</div>
                    <div class="section-actions">
                      <button
                        class="create-tag-btn"
                        @click=${this._tagSelection}
                        title="Create new tag"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <path
                            d="M12 5v14M5 12h14"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                          />
                        </svg>
                        Create Tag
                      </button>
                    </div>
                  </div>
                  <div class="section-content">
                    <div class="tags-grid">
                      ${newestTagsFirst(this.tags).map(
                        (tag) => html`
                          <div
                            class="tag-card"
                            @click=${(e: Event) => this._handleTagClick(e, tag)}
                            @dragover=${this._handleDragOver}
                            @drop=${(e: DragEvent) => this._handleDrop(e, tag)}
                            @dragleave=${this._handleDragLeave}
                          >
                            <button
                              class="tag-delete-btn ${this.deletingTagId ===
                              tag.id
                                ? "confirming"
                                : ""}"
                              @click=${(e: Event) =>
                                this._handleDeleteTag(e, tag.id)}
                              title=${this.deletingTagId === tag.id
                                ? "Click again to confirm delete"
                                : "Delete tag"}
                            >
                              ${this.deletingTagId === tag.id ? "!" : "×"}
                            </button>
                            ${this.editingTagId === tag.id
                              ? html`
                                  <div
                                    class="tag-edit-form"
                                    @click=${(e: Event) => e.stopPropagation()}
                                    @mousedown=${(e: Event) =>
                                      e.stopPropagation()}
                                    @mouseup=${(e: Event) =>
                                      e.stopPropagation()}
                                    @selectstart=${(e: Event) =>
                                      e.stopPropagation()}
                                  >
                                    <input
                                      type="text"
                                      class="tag-edit-input"
                                      .value=${this.editTagName}
                                      @input=${(e: Event) =>
                                        this._onEditTagNameInput(e)}
                                      @keydown=${(e: KeyboardEvent) =>
                                        this._handleEditKeydown(e, tag.id)}
                                      @blur=${() => this._saveEditTag(tag.id)}
                                      @click=${(e: Event) =>
                                        e.stopPropagation()}
                                      @mousedown=${(e: Event) =>
                                        e.stopPropagation()}
                                      @mouseup=${(e: Event) =>
                                        e.stopPropagation()}
                                      @selectstart=${(e: Event) =>
                                        e.stopPropagation()}
                                      autofocus
                                    />
                                  </div>
                                `
                              : html`
                                  <button
                                    class="tag-edit-btn"
                                    @click=${(e: Event) =>
                                      this._handleEditTag(e, tag.id)}
                                    title="Edit tag name"
                                  >
                                    ✏️
                                  </button>
                                `}
                            <div class="tag-primary">
                              <span class="tag-slide-icon">📊</span>
                              ${this.editingTagId === tag.id
                                ? html`
                                    <span class="tag-title"
                                      >${this.editTagName}</span
                                    >
                                  `
                                : html`
                                    <span class="tag-title"
                                      >${tag.name || "Untitled Tag"}</span
                                    >
                                  `}
                            </div>
                            <div class="tag-metadata">
                              ${this._formatFileCount(tag.fileIds?.length || 0)}
                              • ${tagDate(tag)}
                            </div>
                          </div>
                        `,
                      )}
                    </div>
                  </div>
                </div>

                <div class="files-section ${this._getFilesSectionClass()}">
                  <div class="section-header">
                    <div class="section-title">
                      Files (${this.files.length})
                    </div>
                  </div>
                  <div class="section-content">
                    <diamyn-file-list
                      .files=${this.files}
                      .selectedFiles=${this.selectedFiles}
                      .userWorkspaceId=${this.userWorkspaceId}
                      .loading=${this.isLoading}
                    ></diamyn-file-list>
                  </div>
                </div>
              </div>
            `}

        <diamyn-tag-modal
          .tag=${this.selectedTag}
          .files=${this.files}
          ?open=${this.showTagModal}
          @close=${this._closeTagModal}
        ></diamyn-tag-modal>
      </div>
    `;
  }

  _openTagModal = (tag: Tag) => {
    this.selectedTag = tag;
    this.showTagModal = true;
  };

  _closeTagModal = () => {
    this.showTagModal = false;
    this.selectedTag = null;
  };

  _handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.classList.add("drag-over");
  };

  _handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.classList.remove("drag-over");
  };

  _handleDrop = (e: DragEvent, tag: Tag) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.classList.remove("drag-over");

    try {
      const fileIdsData = e.dataTransfer?.getData("application/x-file-ids");
      if (fileIdsData) {
        const fileIds = fileIdsData.split(",");
        this._linkFilesToTag(fileIds, tag);
        // Prevent modal from opening after drag and drop
        return;
      } else {
        this._showToast("No file data found", "error");
      }
    } catch (error) {
      console.error("Error processing drop:", error);
      this._showToast("Failed to link files to tag", "error");
    }
  };

  _linkFilesToTag = async (fileIds: string[], tag: Tag) => {
    try {
      const fileCount = fileIds.length;
      const fileText = fileCount === 1 ? "file" : "files";

      const slideInfo = tag.name || "this tag";

      this._showToast(
        `Linking ${fileCount} ${fileText} to ${slideInfo}...`,
        "info",
      );

      await apiService.linkFilesToTag(this.userWorkspaceId, tag.id, fileIds);

      this._showToast(
        `Linked ${fileCount} ${fileText} to ${slideInfo}`,
        "success",
      );
    } catch (error) {
      console.error("Failed to link files to tag:", error);
      this._showToast("Failed to link files to tag", "error");
    }
  };

  _formatFileCount = (count: number) => {
    if (count === 0) return "No Files";
    if (count === 1) return "1 File";
    return `${count} Files`;
  };

  _handleTagClick = (e: Event, tag: Tag) => {
    // Don't open modal if clicking delete button, edit button, edit form, or if currently editing
    const target = e.target as HTMLElement;
    if (
      target.closest(".tag-delete-btn") ||
      target.closest(".tag-edit-btn") ||
      target.closest(".tag-edit-form") ||
      this.editingTagId === tag.id
    ) {
      return;
    }
    this._openTagModal(tag);
  };

  _handleEditTag = (e: Event, tagId: string) => {
    e.stopPropagation();
    const tag = this.tags.find((t) => t.id === tagId);
    if (!tag) return;

    this.editingTagId = tagId;
    this.editTagName = tag.name || "";
  };

  _onEditTagNameInput = (e: Event) => {
    const target = e.target as HTMLInputElement;
    this.editTagName = target.value;
  };

  _handleEditKeydown = (e: KeyboardEvent, tagId: string) => {
    if (e.key === "Enter") {
      this._saveEditTag(tagId);
    } else if (e.key === "Escape") {
      this._cancelEditTag();
    }
  };

  _saveEditTag = async (tagId: string) => {
    if (!this.userWorkspaceId || !this.editTagName.trim()) {
      this._cancelEditTag();
      return;
    }

    const tag = this.tags.find((t) => t.id === tagId);
    if (!tag) {
      this._cancelEditTag();
      return;
    }

    try {
      // Only update the name and label fields, preserve all other data
      const updates = {
        name: this.editTagName.trim(),
        label: this.editTagName.trim(),
      };

      await apiService.updateTag(this.userWorkspaceId, tagId, updates);
      this._showToast("Tag renamed successfully", "success");
      this._cancelEditTag();
    } catch (error) {
      console.error("Failed to rename tag:", error);
      this._showToast("Failed to rename tag. Please try again.", "error");
      this._cancelEditTag();
    }
  };

  _cancelEditTag = () => {
    this.editingTagId = null;
    this.editTagName = "";
  };

  _handleDeleteTag = async (e: Event, tagId: string) => {
    e.stopPropagation();

    // First click: show confirmation
    if (this.deletingTagId !== tagId) {
      this.deletingTagId = tagId;
      // Reset confirmation after 3 seconds
      setTimeout(() => {
        if (this.deletingTagId === tagId) {
          this.deletingTagId = null;
        }
      }, 3000);
      return;
    }

    // Second click: actually delete
    try {
      await apiService.deleteTag(this.userWorkspaceId, tagId);
      this.deletingTagId = null;
      this._showToast("Tag deleted successfully", "success");
    } catch (error) {
      console.error("Failed to delete tag:", error);
      this.deletingTagId = null;
      this._showToast("Failed to delete tag. Please try again.", "error");
    }
  };

  private async _tagSelection() {
    const userWorkspaceId = appStore.get().userWorkspaceId;
    if (!userWorkspaceId) {
      this._showToast("No workspace available for tagging", "error");
      return;
    }

    try {
      if (!powerPoint.available()) {
        this._showToast(
          "Open Diamyn in PowerPoint for Windows to tag a selection.",
          "info",
        );
        return;
      }
      const selection = await powerPoint.selection();
      const { shapes, slideMetadata } = selection;
      if (!shapes.length) {
        this._showToast("Select a table, chart, or text box.", "info");
        return;
      }
      const name = generateSmartTagTitle(selection);
      const tagData = {
        name,
        label: name,
        content: shapes,
        fileIds: [],
        source: "PowerPoint",
        slideMetadata,
      };

      await apiService.createTag(userWorkspaceId, tagData);

      this._showToast(`Created tag "${tagData.name}"`, "success");
    } catch (error) {
      this._showToast(
        error instanceof Error ? error.message : "Could not tag the selection.",
        "error",
      );
    }
  }

  private _getTagsSectionClass() {
    const tagCount = this.tags.length;
    if (tagCount === 0) return "has-no-tags";
    if (tagCount >= 12) return "has-many-tags";
    if (tagCount >= 6) return "has-some-tags";
    return "has-few-tags";
  }

  private _getFilesSectionClass() {
    const fileCount = this.files.length;
    if (fileCount === 0) return "has-no-files";
    if (fileCount >= 8) return "has-many-files";
    if (fileCount >= 4) return "has-some-files";
    return "has-few-files";
  }

  _showToast(message: string, type: string) {
    this.dispatchEvent(
      new CustomEvent("show-toast", {
        detail: { message, type },
        bubbles: true,
        composed: true,
      }),
    );
  }
}
