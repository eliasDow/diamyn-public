import { styles } from "./InputWithTagPills.styles.js";
// ABOUTME: Input component with inline tag pills and # icon for tag selection
// ABOUTME: Combines textarea, tag management, and action buttons in unified interface

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { AttachedTag } from "../../types.js";
import "../ui/TagModal.js";

interface AttachedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  extension: string;
  gcsUrl?: string;
}

interface TagItem {
  id: string;
  name: string;
  fileIds: string[];
  files?: any[];
  content?: any[];
  created?: string;
  createdAt?: string;
}

@customElement("diamyn-input-with-tag-pills")
export class InputWithTagPills extends LitElement {
  @property({ type: String }) inputValue = "";
  @property({ type: Boolean }) isLoading = false;
  @property({ type: Array }) attachedFiles: AttachedFile[] = [];
  @property({ type: Array }) attachedTags: AttachedTag[] = [];
  @property({ type: Array }) availableTags: TagItem[] = [];
  @property({ type: Array }) allFiles: any[] = [];
  @property({ type: String }) userWorkspaceId: string | null = null;

  @state() private selectedTag: TagItem | null = null;
  @state() private showTagModal = false;
  @state() private tagSearch = "";
  @state() private showAllTags = false;

  static styles = styles;

  private _handleInputChange(e: Event) {
    const target = e.target as HTMLTextAreaElement;
    this.inputValue = target.value;

    // Auto-resize textarea
    target.style.height = "auto";
    target.style.height = Math.min(target.scrollHeight, 120) + "px";

    this.dispatchEvent(
      new CustomEvent("input-change", {
        detail: { value: this.inputValue },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _handleKeyDown(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      this._sendMessage();
    }
  }

  private _sendMessage() {
    this.dispatchEvent(
      new CustomEvent("send-message", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _attachTag(tag: TagItem) {
    this.dispatchEvent(
      new CustomEvent("attach-tag", {
        detail: tag,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _removeTag(tagId: string) {
    this.dispatchEvent(
      new CustomEvent("remove-tag", {
        detail: tagId,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _closeTagModal = () => {
    this.showTagModal = false;
    this.selectedTag = null;
  };

  private _showAttachedTagInfo(attachedTag: AttachedTag) {
    // Find the full tag data from available tags
    const fullTag = this.availableTags.find((t) => t.id === attachedTag.id);
    if (fullTag) {
      this.selectedTag = fullTag;
      this.showTagModal = true;
    }
  }

  private _getTagInfo(tagId: string) {
    const fullTag = this.availableTags.find((t) => t.id === tagId);
    if (!fullTag) return { fileCount: 0, shapeCount: 0, createdDate: null };

    const fileCount = fullTag.fileIds?.length || 0;
    const shapeCount = fullTag.content?.length || 0;
    const createdDate = fullTag.created || fullTag.createdAt || null;

    return { fileCount, shapeCount, createdDate };
  }

  private _formatDate(dateString: string | null) {
    if (!dateString) return "Unknown date";

    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) {
        return "Today";
      } else if (diffDays === 1) {
        return "Yesterday";
      } else if (diffDays < 7) {
        return `${diffDays} days ago`;
      } else if (diffDays < 30) {
        const weeks = Math.floor(diffDays / 7);
        return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
      } else {
        return date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year:
            date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
        });
      }
    } catch (error) {
      return "Invalid date";
    }
  }

  private _sortTagsByDate(tags: TagItem[]) {
    return [...tags].sort((a, b) => {
      const dateA = new Date(a.created || a.createdAt || 0).getTime();
      const dateB = new Date(b.created || b.createdAt || 0).getTime();
      return dateB - dateA; // Newest first
    });
  }

  private _openFileDialog() {
    this.dispatchEvent(
      new CustomEvent("open-file-dialog", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _getFilteredTags() {
    let filtered = this.availableTags.filter(
      (tag) => !this.attachedTags.some((attached) => attached.id === tag.id),
    );

    // Apply search filter
    if (this.tagSearch.trim()) {
      filtered = filtered.filter((tag) =>
        tag.name.toLowerCase().includes(this.tagSearch.toLowerCase()),
      );
    }

    const sorted = this._sortTagsByDate(filtered);

    // Limit to 6 unless showing all
    return this.showAllTags ? sorted : sorted.slice(0, 6);
  }

  private _handleTagSearch(e: Event) {
    this.tagSearch = (e.target as HTMLInputElement).value;
    // Reset show all when searching
    if (this.tagSearch.trim()) {
      this.showAllTags = false;
    }
  }

  private _toggleShowAllTags() {
    this.showAllTags = !this.showAllTags;
  }

  render() {
    const filteredTags = this._getFilteredTags();
    const canSend =
      !this.isLoading && this.inputValue.trim() && this.attachedTags.length > 0;
    const hasTextButNoTags =
      this.inputValue.trim() && this.attachedTags.length === 0;

    return html`
      <div class="input-card">
        <!-- Attached Tags (Always Visible) -->
        ${this.attachedTags.length > 0
          ? html`
              <div class="attached-tags">
                ${this.attachedTags.map((attachedTag) => {
                  const fullTag = this.availableTags.find(
                    (t) => t.id === attachedTag.id,
                  );
                  const tagName =
                    fullTag?.name || attachedTag.name || "Unknown Tag";
                  return html`
                    <div
                      class="attached-tag-pill"
                      @click=${() => this._showAttachedTagInfo(attachedTag)}
                    >
                      <span class="attached-tag-name">#${tagName}</span>
                      <button
                        class="remove-tag-btn"
                        @click=${(e: Event) => {
                          e.stopPropagation();
                          this._removeTag(attachedTag.id);
                        }}
                        title="Remove tag"
                      >
                        <svg
                          width="8"
                          height="8"
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <path
                            d="M18 6L6 18M6 6l12 12"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                          />
                        </svg>
                      </button>
                    </div>
                  `;
                })}
              </div>
            `
          : ""}

        <!-- Available Tags Section -->
        ${this.availableTags.filter(
          (tag) =>
            !this.attachedTags.some((attached) => attached.id === tag.id),
        ).length > 0
          ? html`
              <div class="tag-search-section">
                <input
                  class="tag-search-input"
                  placeholder="Search tags..."
                  .value=${this.tagSearch}
                  @input=${this._handleTagSearch}
                />

                ${filteredTags.length > 0
                  ? html`
                      <div class="available-tags">
                        ${filteredTags.map((tag) => {
                          const { fileCount, createdDate } = this._getTagInfo(
                            tag.id,
                          );
                          return html`
                            <div
                              class="available-tag-pill"
                              @click=${() => this._attachTag(tag)}
                              title="#${tag.name} - ${fileCount} files • ${this._formatDate(
                                createdDate,
                              )}"
                            >
                              <span class="available-tag-name"
                                >#${tag.name}</span
                              >
                            </div>
                          `;
                        })}
                      </div>

                      ${!this.showAllTags &&
                      !this.tagSearch.trim() &&
                      this.availableTags.filter(
                        (tag) =>
                          !this.attachedTags.some(
                            (attached) => attached.id === tag.id,
                          ),
                      ).length > 6
                        ? html`
                            <button
                              class="show-more-btn"
                              @click=${this._toggleShowAllTags}
                            >
                              Show
                              ${this.availableTags.filter(
                                (tag) =>
                                  !this.attachedTags.some(
                                    (attached) => attached.id === tag.id,
                                  ),
                              ).length - 6}
                              more tags
                            </button>
                          `
                        : ""}
                      ${this.showAllTags && !this.tagSearch.trim()
                        ? html`
                            <button
                              class="show-more-btn"
                              @click=${this._toggleShowAllTags}
                            >
                              Show less
                            </button>
                          `
                        : ""}
                    `
                  : html`
                      <div class="empty-state">
                        ${this.tagSearch.trim()
                          ? "No tags match your search"
                          : "No available tags"}
                      </div>
                    `}
              </div>
            `
          : ""}

        <!-- Main Input -->
        <div class="input-wrapper">
          <textarea
            class="input-field"
            placeholder="Message Diamyn..."
            .value=${this.inputValue}
            @input=${this._handleInputChange}
            @keydown=${this._handleKeyDown}
            ?disabled=${this.isLoading}
            rows="1"
          ></textarea>

          <div class="input-actions">
            <button
              class="action-btn attach-btn"
              @click=${this._openFileDialog}
              title="Attach file"
              ?disabled=${this.isLoading}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66L9.64 16.2a2 2 0 0 1-2.83-2.83l8.49-8.49"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              class="action-btn send-btn ${hasTextButNoTags ? "needs-tag" : ""}"
              @click=${this._sendMessage}
              ?disabled=${!canSend}
              title=${hasTextButNoTags
                ? "Please attach a tag to send your message"
                : "Send message"}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>

        <!-- Tag Requirement Notification -->
        ${hasTextButNoTags
          ? html`
              <div class="tag-requirement-notice">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  class="notice-icon"
                >
                  <path
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
                <span>Please attach at least one tag to send your message</span>
              </div>
            `
          : ""}
      </div>

      <!-- Tag Modal -->
      <diamyn-tag-modal
        .tag=${this.selectedTag}
        .files=${this.allFiles}
        .userWorkspaceId=${this.userWorkspaceId || ""}
        ?open=${this.showTagModal}
        @close=${this._closeTagModal}
      ></diamyn-tag-modal>
    `;
  }
}
