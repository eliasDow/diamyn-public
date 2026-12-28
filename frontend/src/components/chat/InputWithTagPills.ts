import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { AttachedTag } from "../../types.js";
import type { Tag, File as WorkspaceFile } from "../../services/store.js";
import { tagDate, newestTagsFirst } from "../../utils/tag-utils.js";

import "../ui/TagModal.js";
import { styles } from "./InputWithTagPills.styles.js";

@customElement("diamyn-input-with-tag-pills")
export class InputWithTagPills extends LitElement {
  @property({ type: String }) inputValue = "";
  @property({ type: Boolean }) isLoading = false;
  @property({ type: Array }) attachedTags: AttachedTag[] = [];
  @property({ type: Array }) availableTags: Tag[] = [];
  @property({ type: Array }) allFiles: WorkspaceFile[] = [];
  @property({ type: String }) userWorkspaceId: string | null = null;

  @state() private selectedTag: Tag | null = null;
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

  private _attachTag(tag: Tag) {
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

  private _openFileDialog() {
    this.dispatchEvent(
      new CustomEvent("open-file-dialog", {
        bubbles: true,
        composed: true,
      }),
    );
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
    const attached = new Set(this.attachedTags.map((tag) => tag.id));
    const available = this.availableTags.filter((tag) => !attached.has(tag.id));
    const search = this.tagSearch.trim().toLowerCase();
    const matches = newestTagsFirst(
      available.filter((tag) => tag.name.toLowerCase().includes(search)),
    );
    const filteredTags =
      this.showAllTags || search ? matches : matches.slice(0, 6);
    const canSend =
      !this.isLoading && this.inputValue.trim() && this.attachedTags.length > 0;
    const hasTextButNoTags =
      this.inputValue.trim() && this.attachedTags.length === 0;

    return html`
      <div class="input-card">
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
        ${available.length
          ? html` <div class="tag-search-section">
              <input
                class="tag-search-input"
                aria-label="Search tags"
                placeholder="Search tags…"
                .value=${this.tagSearch}
                @input=${this._handleTagSearch}
              />
              ${filteredTags.length
                ? html`
                    <div class="available-tags">
                      ${filteredTags.map(
                        (tag) =>
                          html` <button
                            class="available-tag-pill"
                            @click=${() => this._attachTag(tag)}
                            title=${[
                              tag.name,
                              `${tag.fileIds?.length ?? 0} files`,
                              tagDate(tag),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          >
                            <span class="available-tag-name">#${tag.name}</span>
                          </button>`,
                      )}
                    </div>
                    ${!search && matches.length > 6
                      ? html` <button
                          class="show-more-btn"
                          @click=${this._toggleShowAllTags}
                        >
                          ${this.showAllTags
                            ? "Show less"
                            : `Show ${matches.length - 6} more tags`}
                        </button>`
                      : ""}
                  `
                : html`<div class="empty-state">
                    No tags match your search
                  </div>`}
            </div>`
          : ""}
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
