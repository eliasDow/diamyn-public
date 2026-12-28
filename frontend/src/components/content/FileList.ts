import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { apiService } from "../../services/api-service.js";
import { SOURCE_EXTENSIONS } from "../../services/api/upload.js";
import {
  appStore,
  setSelectedFiles,
  type File as WorkspaceFile,
} from "../../services/store.js";
import { formatFileSize, fileTypeLabel } from "../../utils/file-utils.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./FileList.styles.js";

@customElement("diamyn-file-list")
export class FileList extends LitElement {
  static styles = styles;

  @property({ attribute: false }) files: WorkspaceFile[] = [];
  @property({ attribute: false }) selectedFiles: string[] = [];
  @property() userWorkspaceId = "";
  @query("#upload") private uploadInput!: HTMLInputElement;
  @query("#replace") private replaceInput!: HTMLInputElement;
  @state() private pendingDelete?: string[];
  @state() private busy = false;
  private replacingId?: string;

  render() {
    const count = this.selectedFiles.length;
    return html`
      <div class="actions">
        <button ?disabled=${this.busy} @click=${() => this.uploadInput.click()}>
          Upload file
        </button>
        ${count
          ? html`
              <label>
                <input
                  type="checkbox"
                  .checked=${count === this.files.length}
                  @change=${() =>
                    this.select(
                      count === this.files.length
                        ? []
                        : this.files.map((file) => file.id),
                    )}
                />
                Select all
              </label>
              <button
                ?disabled=${this.busy}
                @click=${() => (this.pendingDelete = this.selectedFiles)}
              >
                Delete selected (${count})
              </button>
            `
          : nothing}
      </div>
      ${this.pendingDelete
        ? html`
            <div class="confirm" role="alert">
              <span
                >Delete
                ${this.pendingDelete.length === 1
                  ? this.files.find(
                      (file) => file.id === this.pendingDelete?.[0],
                    )?.name
                  : `${this.pendingDelete.length} files`}
                and remove their tag links?</span
              >
              <button @click=${() => (this.pendingDelete = undefined)}>
                Cancel
              </button>
              <button @click=${this.deleteFiles}>Confirm delete</button>
            </div>
          `
        : nothing}
      <ul>
        ${this.files.map((file) => this.renderFile(file))}
      </ul>
      <input
        type="file"
        hidden
        multiple
        accept=${SOURCE_EXTENSIONS}
        id="upload"
        @change=${this.upload}
      />
      <input
        type="file"
        hidden
        accept=${SOURCE_EXTENSIONS}
        id="replace"
        @change=${this.replace}
      />
    `;
  }

  private renderFile(file: WorkspaceFile) {
    const selected = this.selectedFiles.includes(file.id);
    return html`
      <li
        class=${selected ? "selected" : ""}
        draggable="true"
        @dragstart=${(event: DragEvent) => this.startDrag(event, file.id)}
      >
        <label>
          <input
            type="checkbox"
            .checked=${selected}
            @change=${() =>
              this.select(
                selected
                  ? this.selectedFiles.filter((id) => id !== file.id)
                  : [...this.selectedFiles, file.id],
              )}
          />
          <span class="name" title=${file.name}>${file.name}</span>
        </label>
        <div class="actions">
          <span
            >${fileTypeLabel(file.name)} ·
            ${formatFileSize(file.size)}${file.replaced
              ? " (replaced)"
              : ""}</span
          >
          <button
            ?disabled=${this.busy}
            @click=${() => {
              this.replacingId = file.id;
              this.replaceInput.click();
            }}
          >
            Replace
          </button>
          <button
            ?disabled=${this.busy}
            @click=${() => (this.pendingDelete = [file.id])}
          >
            Delete
          </button>
        </div>
      </li>
    `;
  }

  private select(ids: string[]) {
    this.pendingDelete = undefined;
    setSelectedFiles(ids);
  }

  private startDrag(event: DragEvent, id: string) {
    if (!event.dataTransfer) return;
    const ids = this.selectedFiles.includes(id) ? this.selectedFiles : [id];
    event.dataTransfer.setData("application/x-file-ids", ids.join(","));
    event.dataTransfer.effectAllowed = "link";
  }

  private async deleteFiles() {
    const ids = this.pendingDelete;
    if (!ids || this.busy) return;
    this.pendingDelete = undefined;
    this.busy = true;
    try {
      await apiService.deleteMultipleFiles(this.userWorkspaceId, ids);
      showToast(ids.length === 1 ? "File deleted" : "Files deleted", "success");
    } catch {
      showToast("Could not delete all selected files.", "error");
    } finally {
      this.busy = false;
    }
  }

  private async upload() {
    const files = Array.from(this.uploadInput.files ?? []);
    this.uploadInput.value = "";
    const workspace = this.userWorkspaceId;
    if (!workspace || !files.length) return;
    this.busy = true;
    this.pendingDelete = undefined;
    let uploaded = 0;
    try {
      for (const file of files) {
        if (!this.isConnected || this.userWorkspaceId !== workspace) return;
        try {
          await apiService.uploadFile(workspace, file);
          uploaded++;
        } catch (error) {
          showToast(
            error instanceof Error ? error.message : "Upload failed",
            "error",
          );
        }
      }
      if (uploaded === files.length) {
        showToast(
          uploaded === 1 ? "File uploaded" : `${uploaded} files uploaded`,
          "success",
        );
      }
    } finally {
      this.busy = false;
    }
  }

  private async replace() {
    const file = this.replaceInput.files?.[0];
    const id = this.replacingId;
    this.replaceInput.value = "";
    this.replacingId = undefined;
    if (!id || !file || !this.userWorkspaceId) return;
    this.pendingDelete = undefined;
    this.busy = true;
    try {
      await apiService.replaceFile(this.userWorkspaceId, id, file);
      const names = appStore
        .get()
        .tags.filter((tag) => tag.fileIds?.includes(id))
        .map((tag) => tag.name);
      showToast(
        names.length
          ? `Replaced file linked to ${names.join(", ")}`
          : "File replaced",
        "success",
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not replace file.",
        "error",
      );
    } finally {
      this.busy = false;
    }
  }
}
