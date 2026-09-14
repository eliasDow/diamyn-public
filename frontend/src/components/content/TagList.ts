import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import { appStore } from "../../services/store.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
import { generateSmartTagTitle } from "../../utils/tag-utils.js";
import { styles } from "./TagList.styles.js";

interface TagItem {
  id: string;
  name: string;
  label: string;
  color?: string;
  fileIds: string[];
  created: string;
  updated: string;
  content?: any[];
  source?: string;
  slideMetadata?: {
    slideId: number;
    slideIndex: number;
    title: string;
  };
}

@customElement("diamyn-tag-list")
export class TagList extends LitElement {
  @property({ type: Array }) tags: TagItem[] = [];
  @property({ type: Array }) files: { id: string; name: string }[] = [];
  @property({ type: String }) userWorkspaceId = "";

  @state() private newTagName = "";
  @state() private expandedTagId: string | null = null;
  @state() private dragOverTagId: string | null = null;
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
      this.requestUpdate();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  static styles = styles;

  render() {
    return html`
      <div class="add-tag-row">
        <input
          class="add-tag-input"
          placeholder="New tag name"
          .value=${this.newTagName}
          @input=${this._onTagNameInput}
          @keydown=${this._onTagInputKeydown}
        />
        <button class="add-tag-btn" @click=${this._addTag}>Add</button>
        <button
          class="tag-selection-btn"
          @click=${this._tagSelection}
          title="Tag selected PowerPoint content"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M9 12l2 2 4-4" />
            <path d="M21 12c-1 0-2-1-2-2s1-2 2-2 2 1 2 2-1 2-2 2z" />
            <path d="M3 12c1 0 2-1 2-2s-1-2-2-2-2 1-2 2 1 2 2 2z" />
          </svg>
        </button>
      </div>
      <ul class="tag-list">
        ${this.tags.map(
          (tag) => html`
            <li
              class="tag-item ${this.expandedTagId === tag.id
                ? "expanded"
                : ""} ${this.dragOverTagId === tag.id ? "drag-over" : ""}"
              @click=${(e: Event) => this._handleTagClick(e, tag.id)}
              @dragover=${(e: DragEvent) => this._onDragOver(e, tag.id)}
              @dragleave=${(e: DragEvent) => this._onDragLeave(e, tag.id)}
              @drop=${(e: DragEvent) => this._onDrop(e, tag.id)}
            >
              <div class="tag-header">
                ${this.editingTagId === tag.id
                  ? html`
                      <input
                        class="edit-tag-input"
                        .value=${this.editTagName}
                        @input=${this._onEditTagNameInput}
                        @keydown=${(e: KeyboardEvent) =>
                          e.key === "Enter" && this._saveEditTag(tag.id)}
                      />
                      <button
                        class="tag-action-btn"
                        @click=${() => this._saveEditTag(tag.id)}
                      >
                        ✓
                      </button>
                      <button
                        class="tag-action-btn"
                        @click=${this._cancelEditTag}
                      >
                        ✕
                      </button>
                    `
                  : html`
                      <span class="tag-name">${tag.name}</span>
                      <div class="tag-actions">
                        <button
                          class="tag-action-btn"
                          @click=${(_e: Event) => this._startEditTag(tag)}
                          title="Edit tag"
                        >
                          ✏️
                        </button>
                        <button
                          class="tag-action-btn"
                          @click=${(e: Event) => this._deleteTag(e, tag.id)}
                          title="Delete tag"
                        >
                          🗑️
                        </button>
                      </div>
                    `}
              </div>
              ${this.expandedTagId === tag.id
                ? html`
                    <div class="tag-content">
                      ${tag.content && tag.content.length > 0
                        ? html`
                            <div class="tag-content-section">
                              <div class="content-header">
                                Tagged Content
                                ${tag.source
                                  ? html`<span class="content-source"
                                      >${tag.source}</span
                                    >`
                                  : ""}
                              </div>
                              ${tag.slideMetadata
                                ? html`
                                    <div class="slide-info">
                                      📄 ${tag.slideMetadata.title} (Slide
                                      ${tag.slideMetadata.slideIndex})
                                    </div>
                                  `
                                : ""}
                              <div class="content-items">
                                ${tag.content.map(
                                  (item) => html`
                                    <div class="content-item">
                                      ${item.name ||
                                      item.label ||
                                      "Content Item"}
                                    </div>
                                  `,
                                )}
                              </div>
                            </div>
                          `
                        : ""}
                      ${tag.fileIds && tag.fileIds.length > 0
                        ? html`
                            <div class="linked-files">
                              ${tag.fileIds.map((fileId) => {
                                const file = this.files.find(
                                  (f) => f.id === fileId,
                                );
                                return file
                                  ? html`
                                      <div class="linked-file">
                                        <span>${file.name}</span>
                                        <button
                                          class="unlink-btn"
                                          @click=${(e: Event) => {
                                            e.stopPropagation();
                                            this._unlinkFile(tag.id, fileId);
                                          }}
                                        >
                                          <svg
                                            class="icon-btn"
                                            viewBox="0 0 16 16"
                                            fill="currentColor"
                                          >
                                            <path
                                              d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z"
                                            />
                                          </svg>
                                        </button>
                                      </div>
                                    `
                                  : "";
                              })}
                            </div>
                          `
                        : ""}
                    </div>
                  `
                : ""}
            </li>
          `,
        )}
      </ul>
    `;
  }

  _onTagNameInput(e: Event) {
    this.newTagName = (e.target as HTMLInputElement).value;
  }

  _onTagInputKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") this._addTag();
  }

  async _addTag() {
    if (!this.newTagName.trim() || !this.userWorkspaceId) return;

    try {
      await apiService.createTag(this.userWorkspaceId, {
        name: this.newTagName,
        label: this.newTagName,
      });

      this.newTagName = "";
      this.dispatchEvent(
        new CustomEvent("tag-success", {
          detail: { message: "Tag created successfully" },
        }),
      );
    } catch (error) {
      console.error("Failed to add tag:", error);
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "Failed to create tag. Please try again." },
        }),
      );
    }
  }

  async _tagSelection() {
    if (!this.userWorkspaceId) {
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "No workspace available for tagging" },
        }),
      );
      return;
    }

    try {
      // Get selected content from PowerPoint using UnifiedOfficeService
      const selectedContent = await UnifiedOfficeService.getSelectedContent();

      if (!selectedContent || !("shapes" in selectedContent.data)) {
        this.dispatchEvent(
          new CustomEvent("tag-error", {
            detail: {
              message:
                "No content selected in PowerPoint. Please select some text, tables, or shapes first.",
            },
          }),
        );
        return;
      }

      // Generate smart tag title if we have the right data structure
      let smartTitle = `Tagged Selection ${new Date().toLocaleTimeString()}`;
      if (
        selectedContent.data &&
        selectedContent.data.slideMetadata &&
        selectedContent.data.shapes
      ) {
        smartTitle = generateSmartTagTitle({
          slideMetadata: selectedContent.data.slideMetadata,
          shapes: selectedContent.data.shapes,
        });
      }

      const shapes =
        selectedContent.data && Array.isArray(selectedContent.data.shapes)
          ? selectedContent.data.shapes
          : [];
      const hasMeaningfulContent = shapes.some((shape) =>
        this._shapeHasContent(shape),
      );

      if (!hasMeaningfulContent) {
        this.dispatchEvent(
          new CustomEvent("tag-error", {
            detail: {
              message:
                "Selected content is empty or unsupported. Please choose text, tables, or charts with data.",
            },
          }),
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
        slideMetadata: selectedContent.data?.slideMetadata,
      };

      await apiService.createTag(this.userWorkspaceId, tagData);

      this.dispatchEvent(
        new CustomEvent("tag-success", {
          detail: {
            message: `Successfully tagged ${"content"} from PowerPoint`,
          },
        }),
      );
    } catch (error) {
      console.error("Error tagging selection:", error);
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "Failed to tag selection. Please try again." },
        }),
      );
    }
  }

  _shapeHasContent(shape: any): boolean {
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

  async _deleteTag(e: Event, tagId: string) {
    e.stopPropagation();
    if (!this.userWorkspaceId) return;

    const tag = this.tags.find((t) => t.id === tagId);
    if (tag) {
      this.dispatchEvent(
        new CustomEvent("tag-delete", {
          detail: { tag },
          bubbles: true,
          composed: true,
        }),
      );
    }

    try {
      await apiService.deleteTag(this.userWorkspaceId, tagId);
      this.dispatchEvent(
        new CustomEvent("tag-success", {
          detail: { message: "Tag deleted successfully" },
        }),
      );
    } catch (error) {
      console.error("Failed to delete tag:", error);
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "Failed to delete tag. Please try again." },
        }),
      );
    }
  }

  _toggleExpand(tagId: string) {
    this.expandedTagId = this.expandedTagId === tagId ? null : tagId;
  }

  _startEditTag(tag: any) {
    this.editingTagId = tag.id;
    this.editTagName = tag.name;
  }

  _onEditTagNameInput(e: Event) {
    this.editTagName = (e.target as HTMLInputElement).value;
  }

  async _saveEditTag(tagId: string) {
    if (!this.userWorkspaceId) return;
    const tag = this.tags.find((t) => t.id === tagId);
    if (!tag) return;

    try {
      await apiService.updateTag(this.userWorkspaceId, tagId, {
        ...tag,
        name: this.editTagName,
      });
      this.editingTagId = null;
      this.editTagName = "";
      this.dispatchEvent(
        new CustomEvent("tag-success", {
          detail: { message: "Tag updated successfully" },
        }),
      );
    } catch (error) {
      console.error("Failed to update tag:", error);
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "Failed to update tag. Please try again." },
        }),
      );
    }
  }

  _cancelEditTag() {
    this.editingTagId = null;
    this.editTagName = "";
  }

  async _unlinkFile(tagId: string, fileId: string) {
    if (!this.userWorkspaceId) return;
    const tag = this.tags.find((t) => t.id === tagId);
    if (!tag) return;
    const newFileIds = tag.fileIds.filter((id) => id !== fileId);

    this.dispatchEvent(
      new CustomEvent("file-unlink", {
        detail: { tagId, fileId, prevFileIds: tag.fileIds },
        bubbles: true,
        composed: true,
      }),
    );

    try {
      await apiService.updateTag(this.userWorkspaceId, tagId, {
        ...tag,
        fileIds: newFileIds,
      });
      this.dispatchEvent(
        new CustomEvent("tag-success", {
          detail: { message: "File unlinked successfully" },
        }),
      );
    } catch (error) {
      console.error("Failed to unlink file:", error);
      this.dispatchEvent(
        new CustomEvent("tag-error", {
          detail: { message: "Failed to unlink file. Please try again." },
        }),
      );
    }
  }

  private _onDragOver(e: DragEvent, tagId: string) {
    e.preventDefault();
    if (this.dragOverTagId !== tagId) {
      this.dragOverTagId = tagId;
    }
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "move";
    }
  }

  private _onDragLeave(_e: DragEvent, tagId: string) {
    if (this.dragOverTagId === tagId) {
      this.dragOverTagId = null;
    }
  }

  private _onDrop(e: DragEvent, tagId: string) {
    e.preventDefault();
    this.dragOverTagId = null;
    if (e.dataTransfer) {
      let fileIds: string[] = [];
      const multi = e.dataTransfer.getData("application/x-file-ids");
      if (multi) {
        fileIds = multi.split(",").filter(Boolean);
      } else {
        const single = e.dataTransfer.getData("application/x-file-id");
        if (single) fileIds = [single];
      }
      if (fileIds.length) {
        this.dispatchEvent(
          new CustomEvent("file-link-drop", {
            detail: { tagId, fileIds },
            bubbles: true,
            composed: true,
          }),
        );
      }
    }
  }

  _handleTagClick(e: Event, tagId: string) {
    // Prevent expand/collapse if clicking the delete button
    const target = e.target as HTMLElement;
    if (target.closest(".tag-action-btn")) return;
    this._toggleExpand(tagId);
  }
}
