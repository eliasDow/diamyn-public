import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { formatFileSize } from "../../utils/file-utils.js";
import { styles } from "./AttachmentModal.styles.js";
import "./ModalBase.js";

// Shared interfaces (should ideally be in a separate types file)
interface AttachedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  extension: string;
  gcsUrl?: string;
}

interface AttachedTag {
  id: string;
  name: string;
  associatedFileIds: string[];
  filesExpanded: boolean;
}

@customElement("diamyn-attachment-modal")
export class AttachmentModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: Object }) item: AttachedFile | AttachedTag | null = null;
  @property({ type: String }) type: "file" | "tag" | null = null;
  @property({ type: Array }) attachedFiles: AttachedFile[] = [];
  @property({ type: Array }) attachedTags: AttachedTag[] = [];
  @property({ type: Array }) allFiles: any[] = [];

  static styles = styles;

  private _handleClose = () => {
    this.dispatchEvent(
      new CustomEvent("attachment-modal-close", {
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleRemove = () => {
    this.dispatchEvent(
      new CustomEvent("attachment-modal-remove", {
        detail: { item: this.item, type: this.type },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleClearAll = () => {
    this.dispatchEvent(
      new CustomEvent("attachment-modal-clear-all", {
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleItemClick = (
    item: AttachedFile | AttachedTag,
    isTag: boolean,
  ) => {
    this.dispatchEvent(
      new CustomEvent("attachment-modal-item-click", {
        detail: { item, isTag },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _getModalTitle(): string {
    if (this.item) {
      return this.type === "file" ? "File Details" : "Tag Details";
    }
    return "Attached Content";
  }

  private _renderModalContent() {
    // Show all attachments if no specific item selected
    if (!this.item) {
      return html`
        <div class="modal-item-details">
          ${this.attachedTags.length > 0
            ? html`
                <div class="modal-detail-row">
                  <span class="modal-detail-label">Tags:</span>
                  <div class="modal-detail-value">
                    ${this.attachedTags.map(
                      (tag) => html`
                        <div
                          class="attachment-item"
                          @click=${() => this._handleItemClick(tag, true)}
                        >
                          #${tag.name}
                          ${tag.associatedFileIds.length > 0
                            ? html`<span class="item-count"
                                >(${tag.associatedFileIds.length})</span
                              >`
                            : ""}
                        </div>
                      `,
                    )}
                  </div>
                </div>
              `
            : ""}
          ${this.attachedFiles.length > 0
            ? html`
                <div class="modal-detail-row">
                  <span class="modal-detail-label">Files:</span>
                  <div class="modal-detail-value">
                    ${this.attachedFiles.map(
                      (file) => html`
                        <div
                          class="attachment-item"
                          @click=${() => this._handleItemClick(file, false)}
                        >
                          ${file.name}
                        </div>
                      `,
                    )}
                  </div>
                </div>
              `
            : ""}
          ${this.attachedTags.length === 0 && this.attachedFiles.length === 0
            ? html` <div class="empty-state">No attachments</div> `
            : ""}
        </div>
      `;
    }

    // Show specific item details
    if (this.type === "file") {
      const file = this.item as AttachedFile;
      return html`
        <div class="modal-item-details">
          <div class="modal-detail-row">
            <span class="modal-detail-label">Name:</span>
            <span class="modal-detail-value">${file.name}</span>
          </div>
          <div class="modal-detail-row">
            <span class="modal-detail-label">Type:</span>
            <span class="modal-detail-value">${file.type}</span>
          </div>
          <div class="modal-detail-row">
            <span class="modal-detail-label">Size:</span>
            <span class="modal-detail-value">${formatFileSize(file.size)}</span>
          </div>
          ${file.extension
            ? html`
                <div class="modal-detail-row">
                  <span class="modal-detail-label">Extension:</span>
                  <span class="modal-detail-value">${file.extension}</span>
                </div>
              `
            : ""}
          <div class="modal-detail-row">
            <span class="modal-detail-label">ID:</span>
            <span class="modal-detail-value">${file.id}</span>
          </div>
        </div>
      `;
    } else {
      const tag = this.item as AttachedTag;
      const associatedFiles = this.allFiles.filter((f) =>
        tag.associatedFileIds.includes(f.id),
      );

      return html`
        <div class="modal-item-details">
          <div class="modal-detail-row">
            <span class="modal-detail-label">Name:</span>
            <span class="modal-detail-value">#${tag.name}</span>
          </div>
          <div class="modal-detail-row">
            <span class="modal-detail-label">Files:</span>
            <span class="modal-detail-value"
              >${tag.associatedFileIds.length} associated</span
            >
          </div>
          <div class="modal-detail-row">
            <span class="modal-detail-label">ID:</span>
            <span class="modal-detail-value">${tag.id}</span>
          </div>
          ${associatedFiles.length > 0
            ? html`
                <div class="modal-detail-row">
                  <span class="modal-detail-label">Associated files:</span>
                  <div class="modal-detail-value">
                    ${associatedFiles.map(
                      (file) => html`
                        <div style="margin-bottom: 4px;">${file.name}</div>
                      `,
                    )}
                  </div>
                </div>
              `
            : ""}
        </div>
      `;
    }
  }

  render() {
    return html`
      <diamyn-modal-base
        .open=${this.open}
        .title=${this._getModalTitle()}
        @modal-close=${this._handleClose}
      >
        <div slot="body">${this._renderModalContent()}</div>
        <div slot="actions">
          <button class="modal-button secondary" @click=${this._handleClose}>
            ${this.item ? "Cancel" : "Close"}
          </button>
          ${this.item
            ? html`
                <button
                  class="modal-button danger"
                  @click=${this._handleRemove}
                >
                  Remove
                </button>
              `
            : html`
                <button
                  class="modal-button danger"
                  @click=${this._handleClearAll}
                >
                  Clear All
                </button>
              `}
        </div>
      </diamyn-modal-base>
    `;
  }
}
