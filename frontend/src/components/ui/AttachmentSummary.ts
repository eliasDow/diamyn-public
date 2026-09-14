import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./AttachmentSummary.styles.js";

interface AttachedTag {
  id: string;
  name: string;
  associatedFileIds: string[];
  filesExpanded: boolean;
}

interface AttachedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  extension: string;
  gcsUrl?: string;
}

interface AttachmentSummaryData {
  totalCount: number;
  tagCount: number;
  fileCount: number;
  summaryText: string;
}

@customElement("diamyn-attachment-summary")
export class AttachmentSummary extends LitElement {
  @property({ type: Number }) tagCount = 0;
  @property({ type: Number }) fileCount = 0;
  @property({ type: Boolean }) readonly = false;
  @property({ type: Boolean }) showClearAll = true;
  @property({ type: Array }) attachedTags: AttachedTag[] = [];
  @property({ type: Array }) attachedFiles: AttachedFile[] = [];

  static styles = styles;

  private _generateSummary(): AttachmentSummaryData {
    const totalCount = this.tagCount + this.fileCount;
    const parts = [];

    if (this.tagCount > 0)
      parts.push(`${this.tagCount} tag${this.tagCount > 1 ? "s" : ""}`);
    if (this.fileCount > 0)
      parts.push(`${this.fileCount} file${this.fileCount > 1 ? "s" : ""}`);

    return {
      totalCount,
      tagCount: this.tagCount,
      fileCount: this.fileCount,
      summaryText: `📎 ${parts.join(", ")}`,
    };
  }

  private _handleSummaryClick = () => {
    if (!this.readonly) {
      this.dispatchEvent(
        new CustomEvent("attachment-summary-click", {
          bubbles: true,
          composed: true,
        }),
      );
    }
  };

  private _handleTagClick = (e: Event, tag: AttachedTag) => {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent("attached-tag-click", {
        detail: { tag },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleFileClick = (e: Event, file: AttachedFile) => {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent("attached-file-click", {
        detail: { file },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleClearAll = (e: Event) => {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent("attachment-clear-all", {
        bubbles: true,
        composed: true,
      }),
    );
  };

  render() {
    const summary = this._generateSummary();

    if (summary.totalCount === 0) {
      return "";
    }

    return html`
      <div class="attachment-summary ${this.readonly ? "readonly" : ""}">
        <div
          style="display: flex; align-items: center; gap: 8px;"
          @click=${this._handleSummaryClick}
        >
          <svg class="summary-icon" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M15.621 4.379a3 3 0 00-4.242 0l-7 7a3 3 0 004.241 4.243h.001l.497-.5a.75.75 0 011.064 1.057l-.498.501-.002.002a4.5 4.5 0 01-6.364-6.364l7-7a4.5 4.5 0 016.368 6.36l-3.455 3.553A2.625 2.625 0 119.52 9.52l3.45-3.451a.75.75 0 111.061 1.06l-3.45 3.451a1.125 1.125 0 001.587 1.595l3.454-3.553a3 3 0 000-4.242z"
              clip-rule="evenodd"
            />
          </svg>
          <span class="summary-text">${summary.summaryText}</span>
          <div
            class="summary-actions ${this.readonly || !this.showClearAll
              ? "hidden"
              : ""}"
          >
            <button
              class="summary-btn"
              @click=${this._handleClearAll}
              title="Clear all attachments"
            >
              <svg viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
          </div>
        </div>
        <div class="attached-items">
          ${this.attachedTags.map(
            (tag) => html`
              <span
                class="attached-tag"
                @click=${(e: Event) => this._handleTagClick(e, tag)}
                title="Click to view tag details"
              >
                #${tag.name}
              </span>
            `,
          )}
          ${this.attachedFiles.map(
            (file) => html`
              <span
                class="attached-file"
                @click=${(e: Event) => this._handleFileClick(e, file)}
                title="${file.name}"
              >
                ${file.name}
              </span>
            `,
          )}
        </div>
      </div>
    `;
  }
}
