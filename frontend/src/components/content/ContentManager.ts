import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import { appStore } from "../../services/store.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
import { generateSmartTagTitle } from "../../utils/tag-utils.js";
import "../content/FileList";
import "../content/TagList";
import "../ui/Spinner";
import "../ui/TagModal";
import "../ui/Toast";
import { styles } from "./ContentManager.styles.js";

@customElement("diamyn-content-manager")
export class ContentManager extends LitElement {
  @property({ type: Array }) tags: any[] = [];
  @property({ type: Array }) files: any[] = [];
  @property({ type: String }) userWorkspaceId = "";
  @property({ type: String }) selectedTab = "content";

  @state() private isLoading = false;
  @state() private selectedFiles: string[] = [];
  @state() private selectedTag: any = null;
  @state() private showTagModal = false;
  @state() private deletingTagId: string | null = null;
  @state() private editingTagId: string | null = null;
  @state() private editTagName: string = "";

  // Store subscription
  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.tags = state.tags;
      this.files = state.files;
      this.userWorkspaceId = state.userWorkspaceId || "";
      this.selectedTab = state.selectedTab;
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
                      ${this._sortTagsByDate(this.tags).map(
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
                              •
                              ${this._formatDate(tag.created || tag.createdAt)}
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
                      @show-toast=${this._handleShowToast}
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

  _handleTagSuccess = (e: CustomEvent) => {
    this._showToast(e.detail.message, "success");
  };

  _handleTagError = (e: CustomEvent) => {
    this._showToast(e.detail.message, "error");
  };

  _handleShowToast = (e: CustomEvent) => {
    this._showToast(e.detail.message, e.detail.type);
  };

  _openTagModal = (tag: any) => {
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

  _handleDrop = (e: DragEvent, tag: any) => {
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

  _linkFilesToTag = async (fileIds: string[], tag: any) => {
    try {
      const fileCount = fileIds.length;
      const fileText = fileCount === 1 ? "file" : "files";

      // Get slide information from tag name
      const slideInfo = tag.name || "Unknown Tag";

      this._showToast(
        `Linking ${fileCount} ${fileText} to ${slideInfo}...`,
        "info",
      );

      await apiService.linkFilesToTag(this.userWorkspaceId, tag.id, fileIds);

      this._showToast(
        `Successfully linked ${fileCount} ${fileText} to ${slideInfo}`,
        "success",
      );
    } catch (error) {
      console.error("Failed to link files to tag:", error);
      this._showToast("Failed to link files to tag", "error");
    }
  };

  _formatShapeTypes = (shapes: any[] = []) => {
    if (!shapes || shapes.length === 0) return "No shapes";

    const shapeTypes = shapes.reduce((acc: any, shape: any) => {
      const type = shape.type || "unknown";
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {});

    const formatted = Object.entries(shapeTypes)
      .map(([type, count]) => `${count} ${type}${count === 1 ? "" : "s"}`)
      .slice(0, 2) // Show max 2 shape types
      .join(", ");

    const remaining = Object.keys(shapeTypes).length - 2;
    return remaining > 0 ? `${formatted}, +${remaining} more` : formatted;
  };

  _formatContentTypes = (content: any[] = []) => {
    if (!content || content.length === 0) return "No content";

    const contentTypes = content.reduce((acc: any, item: any) => {
      // Try to determine content type from the item structure
      let type = "item";
      if (item.shapeType === "table") type = "table";
      if (item.shapeType === "text") type = "text";
      if (item.name) type = "named item";

      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {});

    const formatted = Object.entries(contentTypes)
      .map(([type, count]) => `${count} ${type}${count === 1 ? "" : "s"}`)
      .slice(0, 1) // Show max 1 content type for compact view
      .join(", ");

    const remaining = Object.keys(contentTypes).length - 1;
    return remaining > 0 ? `${formatted}, +${remaining}` : formatted;
  };

  _formatDate = (dateString: string) => {
    if (!dateString) return "";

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
      return `${diffDays}d ago`;
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }
  };

  _truncateTitle = (title: string) => {
    if (!title) return "";
    // Truncate to reasonable length for two-column layout
    return title.length > 20 ? title.substring(0, 17) + "..." : title;
  };

  _formatFileCount = (count: number) => {
    if (count === 0) return "No Files";
    if (count === 1) return "1 File";
    return `${count} Files`;
  };

  _sortTagsByDate = (tags: any[]) => {
    return [...tags].sort((a, b) => {
      const dateA = new Date(a.created || a.createdAt || 0).getTime();
      const dateB = new Date(b.created || b.createdAt || 0).getTime();
      return dateB - dateA; // Newest first
    });
  };

  _handleTagClick = (e: Event, tag: any) => {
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
      // Get selected content from PowerPoint using UnifiedOfficeService
      const selectedContent = await UnifiedOfficeService.getSelectedContent();

      if (!selectedContent || !("shapes" in selectedContent.data)) {
        this._showToast(
          "No content selected in PowerPoint. Please select some text, tables, or shapes first.",
          "info",
        );
        return;
      }

      // Generate smart tag title based on slide and content
      const smartTitle = generateSmartTagTitle({
        slideMetadata: selectedContent.data.slideMetadata,
        shapes: selectedContent.data.shapes,
      });

      const shapes =
        selectedContent.data && Array.isArray(selectedContent.data.shapes)
          ? selectedContent.data.shapes
          : [];
      const hasMeaningfulContent = shapes.some((shape) =>
        this._shapeHasContent(shape),
      );

      if (!hasMeaningfulContent) {
        this._showToast(
          "Selected content is empty or unsupported. Please select text, tables, or charts with data.",
          "info",
        );
        return;
      }

      // Create tag data with the selected content
      const tagData = {
        name: smartTitle,
        label: `Tagged Selection ${new Date().toLocaleTimeString()}`,
        content: shapes,
        source: "PowerPoint",
        createdAt: new Date().toISOString(),
        slideMetadata: selectedContent.data.slideMetadata,
      };

      await apiService.createTag(userWorkspaceId, tagData);

      this._showToast(`Successfully created tag "${tagData.name}"`, "success");
    } catch (error) {
      console.error("Error tagging selection:", error);
      this._showToast("Failed to tag selection. Please try again.", "error");
    }
  }

  private _shapeHasContent(shape: any): boolean {
    if (!shape || shape.content === undefined || shape.content === null) {
      return false;
    }

    const content = shape.content;

    if (typeof content === "string") {
      return content.trim().length > 0;
    }

    if (Array.isArray(content)) {
      return content.some((row: any) => {
        if (Array.isArray(row)) {
          return row.some((cell: any) => {
            if (typeof cell === "string") {
              return cell.trim().length > 0;
            }
            if (cell && typeof cell === "object") {
              return Object.values(cell).some((value) => {
                if (typeof value === "string") {
                  return value.trim().length > 0;
                }
                return value !== null && value !== undefined;
              });
            }
            return cell !== null && cell !== undefined;
          });
        }

        if (typeof row === "string") {
          return row.trim().length > 0;
        }

        if (row && typeof row === "object") {
          return Object.keys(row).length > 0;
        }

        return row !== null && row !== undefined;
      });
    }

    if (typeof content === "object") {
      return Object.keys(content).length > 0;
    }

    return true;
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
