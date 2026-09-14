import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { isFeatureEnabled } from "../../config/feature-flags.js";
import { apiService } from "../../services/api-service.js";
import { FileUploadManager } from "../../services/file-upload-manager.service.js";
import { appStore, setSelectedFiles } from "../../services/store.js";
import { formatFileSize } from "../../utils/file-utils.js";
import { styles } from "./FileList.styles.js";

interface FileItem {
  id: string;
  name: string;
  url: string;
  extension: string;
  size: number;
  created: string;
  updated: string;
  replaced?: boolean;
}

@customElement("diamyn-file-list")
export class FileList extends LitElement {
  @property({ type: Array }) files: FileItem[] = [];
  @property({ type: Array }) selectedFiles: string[] = [];
  @property({ type: Boolean }) loading = false;
  @property({ type: String }) search = "";
  @property({ type: String }) userWorkspaceId = "";
  @property({ type: Boolean }) dragging = false;
  @state() private menuOpenId: string | null = null;
  @state() private deletingFileId: string | null = null;

  private fileUploadManager = FileUploadManager.getInstance();

  // Store subscription
  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = appStore.subscribe((state) => {
      this.files = state.files;
      this.selectedFiles = state.selectedFiles;
      this.userWorkspaceId = state.userWorkspaceId || "";
      this.loading = state.isLoading;
      this.requestUpdate();
    });

    // Add click outside handler to close dropdown
    document.addEventListener("click", this._handleClickOutside);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) {
      this.unsubscribe();
    }

    // Remove click outside handler
    document.removeEventListener("click", this._handleClickOutside);
  }

  static styles = styles;

  render() {
    const filteredFiles = this.files;

    return html`
      ${this.selectedFiles.length > 0
        ? html`
            <div class="bulk-bar">
              <input
                type="checkbox"
                class="select-all"
                .checked=${this.selectedFiles.length === this.files.length}
                @change=${this._toggleSelectAll}
              />
              <span>${this.selectedFiles.length} selected</span>
              <button @click=${this._bulkDelete}>Delete</button>
              <button @click=${this._bulkReplace}>Replace</button>
            </div>
          `
        : ""}
      <ul class="file-list">
        ${filteredFiles.map(
          (file) => html`
            <li
              class="file-item ${this.selectedFiles.includes(file.id)
                ? "selected"
                : ""} ${this.dragging ? "dragging" : ""}"
              @click=${(e: Event) => this._handleFileClick(e, file.id)}
              draggable="true"
              @dragstart=${(e: DragEvent) => this._onDragStart(e, file)}
              @dragend=${this._onDragEnd}
            >
              <button
                class="file-delete-btn ${this.deletingFileId === file.id
                  ? "confirming"
                  : ""}"
                @click=${(e: Event) => this._handleDeleteFile(e, file.id)}
                title=${this.deletingFileId === file.id
                  ? "Click again to confirm delete"
                  : "Delete file"}
              >
                ${this.deletingFileId === file.id ? "!" : "×"}
              </button>
              <div class="file-header">
                <span class="file-icon"
                  >${this._getFileIcon(file.extension)}</span
                >
                <div class="file-info">
                  <div class="file-name" title="${file.name}">${file.name}</div>
                </div>
                <div class="file-actions">
                  <button
                    class="file-menu-btn ${this.menuOpenId === file.id
                      ? "active"
                      : ""}"
                    @click=${(e: Event) => this._toggleMenu(e, file.id)}
                    @mousedown=${() => {}}
                    title="File actions"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <circle
                        cx="12"
                        cy="12"
                        r="1"
                        stroke="currentColor"
                        stroke-width="2"
                      />
                      <circle
                        cx="12"
                        cy="5"
                        r="1"
                        stroke="currentColor"
                        stroke-width="2"
                      />
                      <circle
                        cx="12"
                        cy="19"
                        r="1"
                        stroke="currentColor"
                        stroke-width="2"
                      />
                    </svg>
                  </button>
                </div>
              </div>
              ${this.menuOpenId === file.id
                ? html`
                    <div class="file-menu-dropdown">
                      <button
                        @click=${(e: Event) =>
                          this._handleReplaceClick(e, file.id)}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          style="flex-shrink: 0;"
                        >
                          <path
                            d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                          <path
                            d="M21 3v5h-5"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                          <path
                            d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                          <path
                            d="M3 21v-5h5"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                        Replace
                      </button>
                      <button
                        @click=${(e: Event) =>
                          this._handleDeleteClick(e, file.id)}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          style="flex-shrink: 0;"
                        >
                          <path
                            d="M3 6h18"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                          <path
                            d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                          <path
                            d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                        Delete
                      </button>
                    </div>
                  `
                : ""}
              <div class="file-meta">
                ${formatFileSize(file.size)}${file.replaced
                  ? " (replaced)"
                  : ""}
              </div>
            </li>
          `,
        )}
      </ul>
      <div class="upload-link" @click=${this._triggerUpload}>+ Upload File</div>
      <input
        type="file"
        id="file-upload-input"
        style="display:none"
        @change=${this._handleFileInput}
      />
      <input
        type="file"
        id="replace-file-input"
        style="display:none"
        @change=${this._handleReplaceFileInput}
      />
    `;
  }

  _handleFileClick = (e: Event, fileId: string) => {
    // Don't select if clicking delete button, menu button, or dropdown
    const target = e.target as HTMLElement;
    if (
      target.closest(".file-delete-btn") ||
      target.closest(".file-menu-btn") ||
      target.closest(".file-menu-dropdown")
    ) {
      return;
    }
    this._toggleSelect(fileId);
  };

  _toggleSelect(fileId: string) {
    const idx = this.selectedFiles.indexOf(fileId);
    if (idx === -1) {
      setSelectedFiles([...this.selectedFiles, fileId]);
    } else {
      setSelectedFiles(this.selectedFiles.filter((id) => id !== fileId));
    }
  }

  _toggleSelectAll() {
    if (this.selectedFiles.length === this.files.length) {
      setSelectedFiles([]);
    } else {
      setSelectedFiles(this.files.map((f) => f.id));
    }
  }

  async _bulkDelete() {
    try {
      await apiService.deleteMultipleFiles(
        this.userWorkspaceId,
        this.selectedFiles,
      );
      // Clean up cached hashes for deleted files
      this.selectedFiles.forEach((fileId) => {
        this.fileUploadManager.removeByFileId(fileId);
      });
      setSelectedFiles([]);
      this._showToast("Files deleted successfully", "success");
    } catch (error) {
      console.error("Failed to delete files:", error);
      this._showToast("Failed to delete files. Please try again.", "error");
    }
  }

  async _bulkReplace() {
    // Implement bulk replace logic (could open a modal for file selection)
    // Placeholder for now
    alert("Bulk replace not implemented yet");
  }

  _getFileIcon(extension: string) {
    // Use inline SVGs for professional icons
    switch ((extension || "").toLowerCase()) {
      case ".pdf":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#e74c3c" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            PDF
          </text>
        </svg>`;
      case ".xls":
      case ".xlsx":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#198155" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            XLS
          </text>
        </svg>`;
      case ".doc":
      case ".docx":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#234075" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            DOC
          </text>
        </svg>`;
      case ".ppt":
      case ".pptx":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#b8860b" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            PPT
          </text>
        </svg>`;
      case ".csv":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#3b4756" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            CSV
          </text>
        </svg>`;
      case ".txt":
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#6b7280" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#fff"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            TXT
          </text>
        </svg>`;
      default:
        return html`<svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="20" height="20" rx="4" fill="#d1d5db" />
          <text
            x="50%"
            y="60%"
            text-anchor="middle"
            fill="#374151"
            font-size="10"
            font-family="Work Sans, Segoe UI, Arial, sans-serif"
            font-weight="bold"
          >
            FILE
          </text>
        </svg>`;
    }
  }

  _triggerUpload() {
    const input = this.shadowRoot?.getElementById(
      "file-upload-input",
    ) as HTMLInputElement;
    if (input) input.click();
  }

  async _handleFileInput(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length && this.userWorkspaceId) {
      try {
        const results = await this.fileUploadManager.processMultipleFiles(
          input.files,
          async (file: File) => {
            return await apiService.uploadFile(this.userWorkspaceId, file);
          },
          (_processed, _total, results) => {
            // Only show duplicate messages if feature is enabled
            if (isFeatureEnabled("enableDuplicateFileDetection")) {
              const duplicates = results.filter((r) => r.isDuplicate).length;
              if (duplicates > 0) {
                this._showToast(
                  `${duplicates} duplicate file(s) skipped`,
                  "info",
                );
              }
            }
          },
        );

        // Update file IDs for successful uploads to enable proper cleanup on deletion
        results.forEach((result) => {
          if (result.success && result.hash && result.file?.id) {
            this.fileUploadManager.updateFileId(result.hash, result.file.id);
          }
        });

        const successful = results.filter((r) => r.success).length;
        const duplicates = results.filter((r) => r.isDuplicate).length;
        const errors = results.filter(
          (r) => !r.success && !r.isDuplicate,
        ).length;

        if (successful > 0) {
          this._showToast(
            `${successful} file(s) uploaded successfully`,
            "success",
          );
        }
        // Only show duplicate messages if feature is enabled
        if (
          isFeatureEnabled("enableDuplicateFileDetection") &&
          duplicates > 0
        ) {
          this._showToast(`${duplicates} duplicate file(s) skipped`, "info");
        }
        if (errors > 0) {
          this._showToast(`${errors} file(s) failed to upload`, "error");
        }

        input.value = "";
      } catch (error) {
        console.error("Failed to process files:", error);
        this._showToast("Failed to process files. Please try again.", "error");
      }
    }
  }

  _toggleMenu(e: Event, fileId: string) {
    e.stopPropagation();
    e.preventDefault();

    if (this.menuOpenId === fileId) {
      // Close the dropdown if it's already open for this file
      this.menuOpenId = null;
    } else {
      // Open the dropdown for this file (closes any other open dropdowns)
      this.menuOpenId = fileId;
    }

    // Force update to ensure the UI reflects the state change
    this.requestUpdate();
  }

  _handleReplaceClick(e: Event, fileId: string) {
    e.stopPropagation();

    // Close the dropdown
    this.menuOpenId = null;

    // Trigger file replacement (you can implement this based on your needs)
    const input = this.shadowRoot?.getElementById(
      "replace-file-input",
    ) as HTMLInputElement;
    if (input) {
      // Store the file ID to replace
      (input as any).dataset.replaceFileId = fileId;
      input.click();
    }
  }

  _handleDeleteClick(e: Event, fileId: string) {
    e.stopPropagation();

    // Close the dropdown
    this.menuOpenId = null;

    // Delete the file
    this._deleteFile(fileId);
  }

  async _handleReplaceFileInput(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length && this.userWorkspaceId) {
      const file = input.files[0];
      const replaceFileId = (input as any).dataset.replaceFileId;

      if (!replaceFileId) {
        this._showToast("No file selected for replacement", "error");
        input.value = "";
        return;
      }

      try {
        this._showToast("Replacing file...", "info");

        // Replace the file - the backend should handle updating any linked tags automatically
        await apiService.replaceFile(this.userWorkspaceId, replaceFileId, file);

        // Find all tags that were linked to this file to show user what was affected
        const linkedTags = this._findTagsLinkedToFile(replaceFileId);

        if (linkedTags.length > 0) {
          // Show user which tags were affected, but don't modify them
          const tagNames = linkedTags
            .map((tag) => tag.name || "Untitled Tag")
            .join(", ");
          this._showToast(
            `File replaced successfully. ${linkedTags.length} linked tag(s) may be affected: ${tagNames}`,
            "success",
          );
        } else {
          this._showToast("File replaced successfully", "success");
        }

        // Reload content data to ensure UI reflects the file replacement
        await this._reloadContentData();
      } catch (err) {
        console.error("Failed to replace file:", err);
        this._showToast("Failed to replace file. Please try again.", "error");
      }

      input.value = "";
      (input as any).dataset.replaceFileId = "";
    }
  }

  private _findTagsLinkedToFile(fileId: string): any[] {
    // Get tags from the store that have this file ID in their fileIds array
    const store = appStore.get();
    return store.tags.filter(
      (tag) => tag.fileIds && tag.fileIds.includes(fileId),
    );
  }

  private async _reloadContentData(): Promise<void> {
    try {
      // Reload content data to ensure UI reflects all changes
      await apiService.loadContentData(this.userWorkspaceId);
    } catch (error) {
      console.error("Failed to reload content data:", error);
      // Don't show error to user as file replacement was successful
    }
  }

  private async _deleteFile(fileId: string) {
    try {
      await apiService.deleteFile(this.userWorkspaceId, fileId);
      // Clean up cached hash for this file
      this.fileUploadManager.removeByFileId(fileId);
      this._showToast("File deleted successfully", "success");
    } catch (err) {
      console.error("Failed to delete file:", err);
      this._showToast("Failed to delete file. Please try again.", "error");
    }
  }

  _showToast(message: string, type: string) {
    this.dispatchEvent(
      new CustomEvent("show-toast", {
        detail: { message, type },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onDragStart(e: DragEvent, file: FileItem) {
    this.dragging = true;
    if (e.dataTransfer) {
      let fileIds: string[];
      if (
        this.selectedFiles.length > 1 &&
        this.selectedFiles.includes(file.id)
      ) {
        fileIds = this.selectedFiles;
      } else {
        fileIds = [file.id];
      }
      e.dataTransfer.setData("application/x-file-ids", fileIds.join(","));
      e.dataTransfer.effectAllowed = "move";
    }
  }

  _handleDeleteFile = async (e: Event, fileId: string) => {
    e.stopPropagation();

    // First click: show confirmation
    if (this.deletingFileId !== fileId) {
      this.deletingFileId = fileId;
      // Reset confirmation after 3 seconds
      setTimeout(() => {
        if (this.deletingFileId === fileId) {
          this.deletingFileId = null;
        }
      }, 3000);
      return;
    }

    // Second click: actually delete
    try {
      await apiService.deleteFile(this.userWorkspaceId, fileId);
      // Clean up cached hash for this file
      this.fileUploadManager.removeByFileId(fileId);
      this.deletingFileId = null;
      this._showToast("File deleted successfully", "success");
      // Remove from selected files if it was selected
      if (this.selectedFiles.includes(fileId)) {
        setSelectedFiles(this.selectedFiles.filter((id) => id !== fileId));
      }
    } catch (error) {
      console.error("Failed to delete file:", error);
      this.deletingFileId = null;
      this._showToast("Failed to delete file. Please try again.", "error");
    }
  };

  private _onDragEnd = () => {
    this.dragging = false;
  };

  private _handleClickOutside = (e: MouseEvent) => {
    // Check if click is outside the dropdown and not on the menu button
    const target = e.target as Node;
    const dropdown = this.shadowRoot?.querySelector(".file-menu-dropdown");
    const menuButton = this.shadowRoot?.querySelector(".file-menu-btn");

    // Only close if we have an open dropdown and click is outside both dropdown and menu button
    if (
      this.menuOpenId &&
      dropdown &&
      !dropdown.contains(target) &&
      !menuButton?.contains(target)
    ) {
      this.menuOpenId = null;
    }
  };
}
