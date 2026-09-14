import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { FileUpload as FileUploadType } from "../../types.js";
import { formatFileSize } from "../../utils/file-utils.js";
import { styles } from "./FileUpload.styles.js";

@customElement("diamyn-file-upload")
export class FileUpload extends LitElement {
  @property({ type: Array }) files: FileUploadType[] = [];
  @state() private collapsed = false;

  private readonly allowedTypes = [
    "text/plain",
    "text/csv",
    "text/tab-separated-values",
    "application/json",
    "application/xml",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ];

  private readonly allowedExts = [
    ".txt",
    ".md",
    ".csv",
    ".tsv",
    ".json",
    ".xml",
    ".pdf",
    ".docx",
    ".pptx",
    ".xls",
    ".xlsx",
    ".xlsm",
    ".xlsb",
  ];

  static styles = styles;

  render() {
    if (this.files.length === 0) return html``;

    return html`
      <div class="container">
        <div class="header" @click="${this._toggleCollapsed}">
          <div class="header-left">
            <div class="file-icon">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <path
                  d="M4 2.5A1.5 1.5 0 0 1 5.5 1h5.672a1.5 1.5 0 0 1 1.06.44l3.328 3.328a1.5 1.5 0 0 1 .44 1.06V17.5A1.5 1.5 0 0 1 14.5 19h-9A1.5 1.5 0 0 1 4 17.5v-15ZM11 2v3a1 1 0 0 0 1 1h3M6 9h8M6 13h8M6 17h5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <span>Attached Files (${this.files.length})</span>
          </div>
          <svg
            class="chevron ${this.collapsed ? "collapsed" : ""}"
            viewBox="0 0 16 16"
            fill="currentColor"
          >
            <path
              d="M4.22 6.22a.75.75 0 011.06 0L8 8.94l2.72-2.72a.75.75 0 111.06 1.06l-3.25 3.25a.75.75 0 01-1.06 0L4.22 7.28a.75.75 0 010-1.06z"
            />
          </svg>
        </div>

        ${!this.collapsed
          ? html`
              <ul class="file-list">
                ${this.files.map(
                  (file, index) => html`
                    <li class="file-item">
                      <div class="file-info">
                        <div class="file-type-icon">
                          ${this._getFileIcon(file.name)}
                        </div>
                        <div class="file-details">
                          <div class="file-name">${file.name}</div>
                          <div class="file-size">
                            ${formatFileSize(file.size)}
                          </div>
                        </div>
                      </div>
                      <button
                        class="remove-btn"
                        @click="${() => this._removeFile(index)}"
                        title="Remove file"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                        >
                          <line x1="18" y1="6" x2="6" y2="18"></line>
                          <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                      </button>
                    </li>
                  `,
                )}
              </ul>
            `
          : ""}
      </div>
    `;
  }

  private _toggleCollapsed() {
    this.collapsed = !this.collapsed;
  }

  private _removeFile(index: number) {
    const newFiles = [...this.files];
    newFiles.splice(index, 1);

    this.dispatchEvent(
      new CustomEvent("files-changed", {
        detail: { files: newFiles },
        bubbles: true,
        composed: true,
      }),
    );
  }

  addFiles(newFiles: FileList | File[]) {
    const validFiles: FileUploadType[] = [];
    const fileArray = Array.from(newFiles);

    for (const file of fileArray) {
      if (this._isValidFile(file)) {
        // Check for duplicates
        const isDuplicate = this.files.some(
          (f) => f.name === file.name && f.size === file.size,
        );

        if (!isDuplicate) {
          validFiles.push({
            file,
            name: file.name,
            size: file.size,
          });
        }
      } else {
        this.dispatchEvent(
          new CustomEvent("file-error", {
            detail: { message: `File type not allowed: ${file.name}` },
            bubbles: true,
            composed: true,
          }),
        );
      }
    }

    if (validFiles.length > 0) {
      const allFiles = [...this.files, ...validFiles];
      this.dispatchEvent(
        new CustomEvent("files-changed", {
          detail: { files: allFiles },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private _isValidFile(file: File): boolean {
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    return (
      this.allowedTypes.includes(file.type) || this.allowedExts.includes(ext)
    );
  }

  private _getFileIcon(fileName: string): string {
    const ext = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
    switch (ext) {
      case ".pdf":
        return "PDF";
      case ".doc":
      case ".docx":
        return "DOC";
      case ".xls":
      case ".xlsx":
        return "XLS";
      case ".ppt":
      case ".pptx":
        return "PPT";
      case ".txt":
        return "TXT";
      case ".csv":
        return "CSV";
      case ".json":
        return "JSON";
      case ".xml":
        return "XML";
      default:
        return "📄";
    }
  }
}
