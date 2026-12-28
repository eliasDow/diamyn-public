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
import { showToast } from "../ui/Toast.js";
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
  @state() private selectedTagId?: string;
  @state() private deletingTagId: string | null = null;
  @state() private editingTagId: string | null = null;

  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.tags = state.tags;
      this.files = state.files;
      this.userWorkspaceId = state.userWorkspaceId || "";
      this.selectedFiles = state.selectedFiles;
      this.isLoading = state.isLoading;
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
      } catch {
        showToast("Failed to load content data", "error");
      }
    }
  }

  static styles = styles;

  render() {
    const selectedTag = this.tags.find(
      (item) => item.id === this.selectedTagId,
    );
    return html`
      <div class="content-manager">
        ${this.isLoading
          ? html`
              <div class="loading">
                <diamyn-spinner></diamyn-spinner>
                <div class="loading-text">Loading content…</div>
              </div>
            `
          : html`
              <div class="content-body">
                <div class="tags-section">
                  <div class="section-header">
                    <div class="section-title">Tags (${this.tags.length})</div>
                    <div class="section-actions">
                      <button
                        class="create-tag-btn"
                        @click=${this.tagSelection}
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
                      ${newestTagsFirst(this.tags).map((tag) =>
                        this.renderTag(tag),
                      )}
                    </div>
                  </div>
                </div>

                <div class="files-section">
                  <div class="section-header">
                    <div class="section-title">
                      Files (${this.files.length})
                    </div>
                  </div>
                  <div class="section-content">
                    <p class="link-hint">
                      Select files to link them to a tag, or drag them onto the
                      tag.
                    </p>
                    <diamyn-file-list
                      .files=${this.files}
                      .selectedFiles=${this.selectedFiles}
                      .userWorkspaceId=${this.userWorkspaceId}
                    ></diamyn-file-list>
                  </div>
                </div>
              </div>
            `}

        <diamyn-tag-modal
          .tag=${selectedTag}
          .userWorkspaceId=${this.userWorkspaceId}
          .files=${this.files}
          ?open=${!!selectedTag}
          @close=${() => (this.selectedTagId = undefined)}
        ></diamyn-tag-modal>
      </div>
    `;
  }

  private handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    if (e.dataTransfer) e.dataTransfer.dropEffect = "link";
    target.classList.add("drag-over");
  };

  private handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.classList.remove("drag-over");
  };

  private handleDrop = (e: DragEvent, tag: Tag) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.classList.remove("drag-over");

    const ids = e.dataTransfer?.getData("application/x-file-ids");
    if (!ids) {
      showToast("Drag a file from the Files list.", "info");
      return;
    }
    this.linkFiles(ids.split(","), tag);
  };

  private async linkFiles(fileIds: string[], tag: Tag) {
    try {
      await apiService.linkFilesToTag(this.userWorkspaceId, tag.id, fileIds);
      const count = fileIds.length;
      showToast(
        `Linked ${count} ${count === 1 ? "file" : "files"} to ${tag.name}`,
        "success",
      );
    } catch {
      showToast("Could not link files to the tag.", "error");
    }
  }

  private renderTag(tag: Tag) {
    const count = tag.fileIds?.length ?? 0;
    const date = tagDate(tag);
    return html` <article
      class="tag-card"
      @dragover=${this.handleDragOver}
      @drop=${(event: DragEvent) => this.handleDrop(event, tag)}
      @dragleave=${this.handleDragLeave}
    >
      ${this.editingTagId === tag.id
        ? html`<input
            class="tag-edit-input"
            aria-label="Tag name"
            .value=${tag.name}
            @blur=${(event: Event) =>
              this.rename(tag, event.target as HTMLInputElement)}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key === "Escape") this.editingTagId = null;
              if (event.key === "Enter")
                (event.target as HTMLInputElement).blur();
            }}
          />`
        : html`<button
            class="tag-title"
            title=${tag.name}
            @click=${() => (this.selectedTagId = tag.id)}
          >
            ${tag.name || "Untitled tag"}
          </button>`}
      <div class="tag-actions">
        <span
          >${count}
          ${count === 1 ? "file" : "files"}${date ? " · " + date : ""}</span
        >
        ${this.deletingTagId === tag.id
          ? html`<button @click=${() => (this.deletingTagId = null)}>
                Cancel
              </button>
              <button class="confirm" @click=${() => this.deleteTag(tag.id)}>
                Confirm delete
              </button>`
          : html` ${this.selectedFiles.length
                ? html`<button
                    @click=${() => this.linkFiles(this.selectedFiles, tag)}
                  >
                    Link selected
                  </button>`
                : ""}
              <button @click=${() => this.edit(tag.id)}>Edit</button>
              <button @click=${() => (this.deletingTagId = tag.id)}>
                Delete
              </button>`}
      </div>
    </article>`;
  }

  private async edit(id: string) {
    this.editingTagId = id;
    await this.updateComplete;
    this.shadowRoot
      ?.querySelector<HTMLInputElement>(".tag-edit-input")
      ?.select();
  }

  private async rename(tag: Tag, input: HTMLInputElement) {
    if (this.editingTagId !== tag.id) return;
    this.editingTagId = null;
    const name = input.value.trim();
    if (!name || name === tag.name) return;
    try {
      await apiService.updateTag(this.userWorkspaceId, tag.id, {
        name,
        label: name,
      });
      showToast("Tag renamed", "success");
    } catch {
      showToast("Could not rename tag.", "error");
    }
  }

  private async deleteTag(id: string) {
    this.deletingTagId = null;
    try {
      await apiService.deleteTag(this.userWorkspaceId, id);
      showToast("Tag deleted", "success");
    } catch {
      showToast("Could not delete tag.", "error");
    }
  }

  private async tagSelection() {
    const userWorkspaceId = appStore.get().userWorkspaceId;
    if (!userWorkspaceId) {
      showToast("No workspace available for tagging", "error");
      return;
    }

    try {
      if (!powerPoint.available()) {
        showToast(
          "Open Diamyn in PowerPoint for Windows to tag a selection.",
          "info",
        );
        return;
      }
      const selection = await powerPoint.selection();
      const { shapes, slideMetadata } = selection;
      if (!shapes.length) {
        showToast("Select a table, chart, or text box.", "info");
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

      showToast(`Created tag "${tagData.name}"`, "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not tag the selection.",
        "error",
      );
    }
  }
}
