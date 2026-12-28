import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import type { TagContent } from "../../services/api/tag-chat.js";
import type { Tag } from "../../services/store.js";
import { tagDate } from "../../utils/tag-utils.js";
import { showToast } from "./Toast.js";
import { styles } from "./TagModal.styles.js";

@customElement("diamyn-tag-modal")
export class TagModal extends LitElement {
  static styles = styles;
  @property({ attribute: false }) tag?: Tag;
  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) files: Array<{ id: string; name: string }> =
    [];
  @property() userWorkspaceId = "";
  @state() private unlinking = false;

  render() {
    const tag = this.tag;
    if (!tag || !this.open) return nothing;
    const slide = tag.slideMetadata;
    const date = tagDate(tag);
    const fileIds = tag.fileIds ?? [];
    return html` <section class="modal" role="dialog" aria-label=${tag.name}>
      <button class="close-btn" aria-label="Close" @click=${this.close}>
        ×
      </button>
      <div class="modal-header">
        <h2 class="modal-title">${tag.name}</h2>
        ${slide
          ? html`<p class="modal-subtitle">
              ${slide.title} (Slide ${slide.slideIndex})
            </p>`
          : nothing}
      </div>
      <div class="modal-body">
        ${tag.content?.map(
          (item) =>
            html` <div class="content-section">
              <div class="content-header">
                Shape ${item.shapeId}
                <span class="shape-type">${item.shapeType}</span>
              </div>
              ${this.renderShape(item)}
            </div>`,
        )}
        <div class="files-section">
          <div class="files-header">Linked files (${fileIds.length})</div>
          ${fileIds.length
            ? html` <div class="files-list">
                ${fileIds.map((id) => this.renderSource(id))}
              </div>`
            : html`<div class="no-files">No files linked to this tag</div>`}
        </div>
      </div>
      ${date ? html`<div class="modal-footer">Created ${date}</div>` : nothing}
    </section>`;
  }

  private renderShape(item: TagContent) {
    if (!item.contentRows?.length)
      return html`<div class="text-content">${item.content || "No text"}</div>`;
    const [header, ...rows] = item.contentRows;
    return html` <div class="table-container">
      <table class="content-table">
        <thead>
          <tr>
            ${header.cells.map(({ value }) => html`<th>${value}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${rows.map(
            (row) =>
              html`<tr>
                ${row.cells.map(({ value }) => html`<td>${value}</td>`)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  }

  private renderSource(id: string) {
    const file = this.files.find((item) => item.id === id);
    return html`<div class="file-item">
      <span class="file-name" title=${file?.name ?? ""}
        >${file?.name ?? "Missing file"}</span
      >
      ${file
        ? html`<button
            class="unlink"
            ?disabled=${this.unlinking}
            aria-label=${"Unlink " + file.name}
            @click=${() => this.unlink(id)}
          >
            Unlink
          </button>`
        : nothing}
    </div>`;
  }

  private async unlink(id: string) {
    if (!this.tag || !this.userWorkspaceId || this.unlinking) return;
    this.unlinking = true;
    try {
      await apiService.unlinkFilesFromTag(this.userWorkspaceId, this.tag.id, [
        id,
      ]);
    } catch {
      showToast("Could not unlink the file.", "error");
    } finally {
      this.unlinking = false;
    }
  }

  private close() {
    this.dispatchEvent(new CustomEvent("close", { bubbles: true }));
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("keydown", this.onKeydown);
  }

  disconnectedCallback() {
    document.removeEventListener("keydown", this.onKeydown);
    super.disconnectedCallback();
  }

  private onKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && this.open) this.close();
  };
}
