import { styles } from "./TagModal.styles.js";
// ABOUTME: Modal component for displaying detailed tag content
// ABOUTME: Shows tagged PowerPoint selections with tables and text content
import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";

interface TagContent {
  shapeId: number;
  shapeType: string;
  slideId: number;
  slideIndex: number;
  contentRows?: Array<{
    rowIndex: number;
    cells: Array<{
      columnIndex: number;
      value: string | { text: string; hasImage: boolean };
    }>;
  }>;
  content?: string;
}

interface TagData {
  id: string;
  name: string;
  label: string;
  content: TagContent[];
  slideMetadata: {
    slideId: number;
    slideIndex: number;
    title: string;
  };
  source: string;
  created: string;
  updated: string;
  fileIds?: string[];
}

@customElement("diamyn-tag-modal")
export class TagModal extends LitElement {
  @property({ type: Object }) tag: TagData | null = null;
  @property({ type: Boolean }) open = false;
  @property({ type: Array }) files: Array<{ id: string; name: string }> = [];

  static styles = styles;

  render() {
    if (!this.tag) return html``;

    return html`
      <div class="modal" @click=${this._stopPropagation}>
        <button class="close-btn" @click=${this._close}>×</button>

        <div class="modal-header">
          <h2 class="modal-title">${this.tag.name}</h2>
          <p class="modal-subtitle">
            📄 ${this.tag.slideMetadata.title} (Slide
            ${this.tag.slideMetadata.slideIndex})
            <!-- <span class="source-badge">${this.tag.source}</span> -->
          </p>
        </div>

        <div class="modal-body">
          ${this.tag.content.map(
            (item, index) => html`
              <div class="content-section">
                <div class="content-header">
                  Content Item ${index + 1}
                  <span class="shape-type">${item.shapeType}</span>
                </div>

                ${(item.shapeType === "table" || item.shapeType === "chart") &&
                item.contentRows
                  ? this._renderTable(item.contentRows)
                  : this._renderText(item.content || "")}
              </div>
            `,
          )}
          ${this._renderLinkedFiles()}
        </div>

        <div class="modal-footer">
          <span class="timestamp"
            >Created: ${new Date(this.tag.created).toLocaleString()}</span
          >
        </div>
      </div>
    `;
  }

  private _renderTable(
    rows: Array<{
      cells: Array<{
        value: string | number | { text: string; hasImage?: boolean };
      }>;
    }>,
  ) {
    if (!rows || rows.length === 0)
      return html`<div class="text-content empty-content">No table data</div>`;

    const headerRow = rows[0];
    const dataRows = rows.slice(1);

    return html`
      <div class="table-container">
        <table class="content-table">
          <thead>
            <tr>
              ${headerRow.cells.map((cell) => {
                const cellText =
                  typeof cell.value === "object" ? cell.value.text : cell.value;
                const hasImage =
                  typeof cell.value === "object" && cell.value.hasImage;
                return html`<th title="${cellText}">
                  ${hasImage
                    ? html`<span style="color: #f59e0b; margin-right: 4px;"
                        >🖼️</span
                      >`
                    : ""}
                  ${cellText}
                </th>`;
              })}
            </tr>
          </thead>
          <tbody>
            ${dataRows.map(
              (row) => html`
                <tr>
                  ${row.cells.map((cell) => {
                    const cellText =
                      typeof cell.value === "string" ||
                      typeof cell.value === "number"
                        ? cell.value
                        : cell.value.text;
                    const hasImage =
                      typeof cell.value === "object" && cell.value.hasImage;
                    return html`<td title="${cellText}">
                      ${hasImage
                        ? html`<span style="color: #f59e0b; margin-right: 4px;"
                            >🖼️</span
                          >`
                        : ""}
                      ${cellText}
                    </td>`;
                  })}
                </tr>
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
  }

  private _renderText(content: string) {
    return html`
      <div class="text-content ${!content ? "empty-content" : ""}">
        ${content || "No text content"}
      </div>
    `;
  }

  private _stopPropagation(e: Event) {
    e.stopPropagation();
  }

  private _close() {
    this.dispatchEvent(new CustomEvent("close", { bubbles: true }));
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("keydown", this._handleKeydown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("keydown", this._handleKeydown);
  }

  private _handleKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.open) {
      this._close();
    }
  };

  private _renderLinkedFiles() {
    const fileIds = this.tag?.fileIds || [];
    const linkedFiles = fileIds
      .map((fileId) => this.files.find((file) => file.id === fileId))
      .filter(Boolean);

    return html`
      <div class="files-section">
        <div class="files-header">
          Linked Files
          <span class="file-count">${fileIds.length}</span>
        </div>

        ${fileIds.length === 0
          ? html` <div class="no-files">No files linked to this tag</div> `
          : html`
              <div class="files-list">
                ${linkedFiles.map(
                  (file) => html`
                    <div class="file-item">
                      <span class="file-icon">📄</span>
                      <span
                        class="file-name"
                        title="${file?.name || "Unknown File"}"
                        >${file?.name || "Unknown File"}</span
                      >
                    </div>
                  `,
                )}
                ${fileIds.length > linkedFiles.length
                  ? html`
                      <div class="file-item">
                        <span class="file-icon">⚠️</span>
                        <span class="file-name" style="color: #f59e0b;">
                          ${fileIds.length - linkedFiles.length} file(s) not
                          found
                        </span>
                      </div>
                    `
                  : ""}
              </div>
            `}
      </div>
    `;
  }
}
