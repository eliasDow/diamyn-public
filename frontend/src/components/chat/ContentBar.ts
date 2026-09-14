import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { appStore } from "../../services/store.js";
import "../ui/TagModal";
import { styles } from "./ContentBar.styles.js";

interface FileItem {
  id: string;
  name: string;
  extension: string;
}
interface TagItem {
  id: string;
  name: string;
  fileIds: string[];
  files?: FileItem[];
  content?: any[];
  created?: string;
  createdAt?: string;
}

@customElement("diamyn-content-bar")
export class ContentBar extends LitElement {
  @property({ type: Array }) attachedFiles: any[] = [];
  @property({ type: Array }) attachedTags: any[] = [];
  @property({ type: Array }) availableFiles: FileItem[] = [];
  @property({ type: Array }) availableTags: TagItem[] = [];

  @state() private files: FileItem[] = [];
  @state() private tags: TagItem[] = [];
  @state() private expanded = false;
  @state() private fileSearch = "";
  @state() private tagSearch = "";
  @state() private tab: "files" | "tags" = "files";
  @state() private selectedTag: TagItem | null = null;
  @state() private showTagModal = false;

  // Store subscription
  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      // Use availableFiles/availableTags props if provided, otherwise fall back to store
      if (this.availableFiles.length === 0 && this.availableTags.length === 0) {
        this.files = state.files || [];
        this.tags = state.tags || [];
      } else {
        this.files = this.availableFiles;
        this.tags = this.availableTags;
      }
      this.requestUpdate();
    });
  }

  updated(changedProps: Map<string, any>) {
    super.updated(changedProps);
    if (
      changedProps.has("availableFiles") ||
      changedProps.has("availableTags")
    ) {
      this.files = this.availableFiles;
      this.tags = this.availableTags;
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  static styles = styles;

  private _toggleExpand = () => {
    this.expanded = !this.expanded;
  };

  private _setTab(tab: "files" | "tags") {
    this.tab = tab;
  }

  private _onFileSearch(e: Event) {
    this.fileSearch = (e.target as HTMLInputElement).value;
  }
  private _onTagSearch(e: Event) {
    this.tagSearch = (e.target as HTMLInputElement).value;
  }

  private _handleFileClick(file: FileItem) {
    this.dispatchEvent(
      new CustomEvent("attach-file", {
        detail: file,
        bubbles: true,
        composed: true,
      }),
    );
  }
  private _handleTagClick(tag: TagItem) {
    this.dispatchEvent(
      new CustomEvent("attach-tag", {
        detail: tag,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _getSummaryText() {
    const attachedCount = this.attachedFiles.length + this.attachedTags.length;
    const totalCount = this.files.length + this.tags.length;

    if (attachedCount > 0) {
      return `Content • ${attachedCount} attached`;
    }

    if (totalCount > 0) {
      return `Content • ${totalCount} available`;
    }

    return "Content";
  }

  render() {
    const filteredFiles = this.files.filter((f) =>
      f.name.toLowerCase().includes(this.fileSearch.toLowerCase()),
    );
    const sortedTags = this._sortTagsByDate(this.tags);
    const filteredTags = sortedTags.filter((t) =>
      t.name.toLowerCase().includes(this.tagSearch.toLowerCase()),
    );

    return html`
      <div class="bar" @click=${this._toggleExpand}>
        <div class="bar-content">
          <svg
            class="chevron ${this.expanded ? "expanded" : ""}"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
              clip-rule="evenodd"
            />
          </svg>
          <div class="summary">${this._getSummaryText()}</div>
          <div class="counts">
            ${this.files.length > 0
              ? html`
                  <div class="count-item files">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fill-rule="evenodd"
                        d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                        clip-rule="evenodd"
                      />
                    </svg>
                    ${this.files.length}
                  </div>
                `
              : ""}
            ${this.tags.length > 0
              ? html`
                  <div class="count-item tags">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fill-rule="evenodd"
                        d="M17.707 9.293a1 1 0 010 1.414l-7 7a1 1 0 01-1.414 0l-7-7A.997.997 0 012 10V5a3 3 0 013-3h5c.256 0 .512.098.707.293l7 7zM5 6a1 1 0 100-2 1 1 0 000 2z"
                        clip-rule="evenodd"
                      />
                    </svg>
                    ${this.tags.length}
                  </div>
                `
              : ""}
          </div>
        </div>
      </div>

      <div class="expand ${this.expanded ? "expanded" : ""}">
        <div class="tabs">
          <div
            class="tab ${this.tab === "files" ? "active" : ""}"
            @click=${() => this._setTab("files")}
          >
            Files ${this.files.length > 0 ? `(${this.files.length})` : ""}
          </div>
          <div
            class="tab ${this.tab === "tags" ? "active" : ""}"
            @click=${() => this._setTab("tags")}
          >
            Tags ${this.tags.length > 0 ? `(${this.tags.length})` : ""}
          </div>
        </div>

        ${this.tab === "files"
          ? html`
              <div class="search-container">
                <input
                  class="search-input"
                  type="text"
                  placeholder="Search files..."
                  .value=${this.fileSearch}
                  @input=${this._onFileSearch}
                />
              </div>
              <div class="list">
                ${filteredFiles.length > 0
                  ? filteredFiles.map(
                      (file) => html`
                        <div
                          class="item"
                          @click=${() => this._handleFileClick(file)}
                        >
                          <div class="item-icon file">
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                            >
                              <path
                                fill-rule="evenodd"
                                d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
                                clip-rule="evenodd"
                              />
                            </svg>
                          </div>
                          <span class="item-label">${file.name}</span>
                        </div>
                      `,
                    )
                  : html`
                      <div class="empty-state">
                        ${this.fileSearch
                          ? "No files match your search"
                          : "No files available"}
                      </div>
                    `}
              </div>
            `
          : html`
              <div class="search-container">
                <input
                  class="search-input"
                  type="text"
                  placeholder="Search tags..."
                  .value=${this.tagSearch}
                  @input=${this._onTagSearch}
                />
              </div>
              <div class="list">
                ${filteredTags.length > 0
                  ? filteredTags.map(
                      (tag) => html`
                        <div
                          class="item"
                          @click=${() => this._handleTagClick(tag)}
                        >
                          <div class="item-icon tag">
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                            >
                              <path
                                fill-rule="evenodd"
                                d="M17.707 9.293a1 1 0 010 1.414l-7 7a1 1 0 01-1.414 0l-7-7A.997.997 0 012 10V5a3 3 0 013-3h5c.256 0 .512.098.707.293l7 7zM5 6a1 1 0 100-2 1 1 0 000 2z"
                                clip-rule="evenodd"
                              />
                            </svg>
                          </div>
                          <div class="item-info">
                            <span class="item-label">#${tag.name}</span>
                            <div class="item-counts">
                              ${this._getTagCountPills(tag)}
                            </div>
                          </div>
                        </div>
                      `,
                    )
                  : html`
                      <div class="empty-state">
                        ${this.tagSearch
                          ? "No tags match your search"
                          : "No tags available"}
                      </div>
                    `}
              </div>
            `}
      </div>

      <diamyn-tag-modal
        .tag=${this.selectedTag}
        .files=${this.files}
        .userWorkspaceId=${appStore.get().userWorkspaceId || ""}
        ?open=${this.showTagModal}
        @close=${this._closeTagModal}
      ></diamyn-tag-modal>
    `;
  }

  private _sortTagsByDate(tags: TagItem[]) {
    return [...tags].sort((a, b) => {
      const dateA = new Date(a.created || a.createdAt || 0).getTime();
      const dateB = new Date(b.created || b.createdAt || 0).getTime();
      return dateB - dateA; // Newest first
    });
  }

  private _getTagCountPills(tag: TagItem) {
    const pills = [];

    const fileCount = tag.fileIds?.length || 0;
    if (fileCount > 0) {
      pills.push(
        html`<span class="count-pill files"
          >${fileCount} file${fileCount === 1 ? "" : "s"}</span
        >`,
      );
    }

    const contentCount = tag.content?.length || 0;
    if (contentCount > 0) {
      pills.push(
        html`<span class="count-pill content"
          >${contentCount} item${contentCount === 1 ? "" : "s"}</span
        >`,
      );
    }

    return pills;
  }

  private _closeTagModal = () => {
    this.showTagModal = false;
    this.selectedTag = null;
  };
}
