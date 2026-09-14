import { sanitizeHtml } from "../../utils/safe-html.js";
import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { ENDPOINTS } from "../../constants.js";
import type { ChatMessage as ChatMessageType } from "../../types.js";
import { formatFileSize, getFileIcon } from "../../utils/file-utils.js";
import { styles } from "./ChatMessage.styles.js";

@customElement("diamyn-chat-message")
export class ChatMessage extends LitElement {
  @property({ type: Object }) message!: ChatMessageType;
  @property({ type: Array }) availableTags: any[] = [];

  static styles = styles;

  render() {
    const contentText = this.message.content.text;
    const isFileMessage = this.message.type === "file";
    const hasStreamingDisplay =
      this.message.content &&
      typeof this.message.content === "object" &&
      "streamingDisplay" in this.message.content;

    if (isFileMessage && this.message.fileInfo) {
      return this._renderFileMessage();
    }

    return html`
      <div class="message ${this.message.role}">
        <div class="avatar">${this.message.role === "user" ? "U" : "AI"}</div>
        <div class="content">
          ${this._renderAttachedTags()}
          ${hasStreamingDisplay
            ? html`
                <div class="streaming-display-container">
                  <diamyn-streaming-display
                    .autoScroll=${true}
                    .events=${(this.message.content as any).streamingEvents ||
                    []}
                    .isActive=${(this.message.content as any).streamingActive ||
                    false}
                  ></diamyn-streaming-display>
                </div>
              `
            : ""}
          ${contentText
            ? html`
                <div class="message-content">
                  ${unsafeHTML(sanitizeHtml(contentText))}
                </div>
              `
            : ""}
          ${this.message.timestamp
            ? html`
                <div class="message-timestamp">
                  ${this._formatTimestamp(this.message.timestamp)}
                </div>
              `
            : ""}
        </div>
      </div>
    `;
  }

  private _renderAttachedTags() {
    if (!this.message.attachedTags || this.message.attachedTags.length === 0) {
      return "";
    }

    return html`
      <div class="attached-tags">
        ${this.message.attachedTags.map((tag) => {
          const tagInfo = this._getTagDisplayInfo(tag);
          return html`
            <div
              class="attached-tag-pill"
              title="${tagInfo.tooltip}"
              @click=${() => this._handleTagClick(tag)}
            >
              <div class="tag-icon">${tagInfo.icon}</div>
              <div class="tag-metadata">
                <span class="tag-name">${tag.name}</span>
                <div class="tag-count">${tagInfo.itemCount}</div>
                <div class="tag-date">${tagInfo.dateFormatted}</div>
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }

  private _renderFileMessage() {
    const fileInfo = this.message.fileInfo!;
    const fileIcon = getFileIcon(fileInfo.extension);
    const fileSize = formatFileSize(fileInfo.size);
    const fileDescription = this._getFileDescription(
      fileInfo.extension,
      fileInfo.type,
    );
    const timestamp = this._formatTimestamp(this.message.timestamp);

    return html`
      <div class="message ${this.message.role}">
        <div class="avatar">${this.message.role === "user" ? "U" : "AI"}</div>
        <div class="content">
          ${this._renderAttachedTags()}
          <div class="file-message">
            <div class="file-icon">${fileIcon}</div>
            <div class="file-details">
              ${fileInfo.gcsUrl
                ? html`
                    <a
                      href="${this._getDownloadUrl(fileInfo.gcsUrl)}"
                      class="file-name"
                      target="_blank"
                      download="${fileInfo.name}"
                      title="Click to download ${fileInfo.name}"
                    >
                      ${fileInfo.name}
                    </a>
                  `
                : html` <div class="file-name no-link">${fileInfo.name}</div> `}
              <div class="file-meta">
                <span class="file-size">${fileSize}</span>
                <span class="file-type">${fileInfo.extension.slice(1)}</span>
                <div class="upload-status">
                  <div class="upload-icon">✓</div>
                  <span>Ready for analysis</span>
                </div>
              </div>
              ${fileDescription
                ? html` <div class="file-preview">${fileDescription}</div> `
                : ""}
            </div>
          </div>
          ${timestamp
            ? html` <div class="message-timestamp">${timestamp}</div> `
            : ""}
        </div>
      </div>
    `;
  }

  private _getFileDescription(extension: string, _mimeType: string): string {
    switch (extension.toLowerCase()) {
      case ".pdf":
        return "PDF document ready for text extraction and analysis";
      case ".doc":
      case ".docx":
        return "Word document ready for content analysis";
      case ".xls":
      case ".xlsx":
        return "Excel spreadsheet ready for data analysis";
      case ".ppt":
      case ".pptx":
        return "PowerPoint presentation ready for content extraction";
      case ".csv":
        return "CSV data file ready for table analysis";
      case ".tsv":
        return "Tab-separated values file ready for processing";
      case ".txt":
        return "Text file ready for content analysis";
      case ".json":
        return "JSON data structure ready for parsing";
      case ".xml":
        return "XML document ready for structure analysis";
      case ".md":
        return "Markdown document ready for formatting and analysis";
      default:
        return "File uploaded and ready for processing";
    }
  }

  private _formatTimestamp(timestamp?: Date): string {
    if (!timestamp) return "";

    const now = new Date();
    const isToday = timestamp.toDateString() === now.toDateString();

    if (isToday) {
      // Format as time only for today: 9:15am
      return timestamp
        .toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .toLowerCase();
    } else {
      // Format as date and time for other days: Dec 29, 9:15am
      return timestamp
        .toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .toLowerCase();
    }
  }

  private _getTagDisplayInfo(tag: any) {
    // Try to find the full tag data from availableTags
    const fullTag = this.availableTags.find((t) => t.id === tag.id);

    if (fullTag) {
      // Use the full tag data
      const fileCount = fullTag.fileIds?.length || 0;
      const contentCount = fullTag.content?.length || 0;
      const createdDate = fullTag.created || fullTag.createdAt || new Date();

      const itemCount =
        fileCount > 0
          ? `${fileCount} file${fileCount === 1 ? "" : "s"}`
          : contentCount > 0
            ? `${contentCount} item${contentCount === 1 ? "" : "s"}`
            : "No items";

      const dateFormatted = this._formatTagDate(createdDate);
      const tagIcon = this._getTagIcon(fullTag);

      const tooltip = `#${tag.name} • ${itemCount} • ${dateFormatted}`;

      return {
        itemCount,
        dateFormatted,
        tooltip,
        icon: tagIcon,
      };
    } else {
      // Fallback to basic tag data
      const fileCount = tag.associatedFileIds?.length || 0;
      const createdDate = new Date();

      const itemCount =
        fileCount > 0
          ? `${fileCount} file${fileCount === 1 ? "" : "s"}`
          : "No items";

      const dateFormatted = this._formatTagDate(createdDate);
      const tagIcon = this._getTagIcon(tag);

      const tooltip = `#${tag.name} • ${itemCount} • ${dateFormatted}`;

      return {
        itemCount,
        dateFormatted,
        tooltip,
        icon: tagIcon,
      };
    }
  }

  private _getTagIcon(tag: any): string {
    // Determine tag type and return appropriate icon
    const fileCount = tag.fileCount || 0;
    const contentCount = tag.contentCount || tag.content?.length || 0;

    if (fileCount > 0) {
      return "📁"; // File folder icon
    } else if (contentCount > 0) {
      return "📊"; // Chart/data icon
    } else {
      return "#"; // Default hashtag
    }
  }

  private _formatTagDate(dateInput: string | Date): string {
    try {
      const date = new Date(dateInput);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) {
        return "Today";
      } else if (diffDays === 1) {
        return "Yesterday";
      } else if (diffDays < 7) {
        return `${diffDays}d ago`;
      } else if (diffDays < 30) {
        const weeks = Math.floor(diffDays / 7);
        return `${weeks}w ago`;
      } else {
        return date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
      }
    } catch (error) {
      return "Unknown";
    }
  }

  private _handleTagClick(tag: any) {
    // Dispatch event for tag interaction
    this.dispatchEvent(
      new CustomEvent("tag-click", {
        detail: tag,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _getDownloadUrl(gcsUrl: string): string {
    // Extract file path from GCS URL
    // GCS URL format: https://storage.googleapis.com/fin-llm/user_id/filename
    try {
      const url = new URL(gcsUrl);
      const path = url.pathname.slice(1); // Remove leading slash
      const bucketName = path.split("/")[0]; // Should be 'fin-llm'
      const filePath = path.substring(bucketName.length + 1); // Everything after bucket name

      // Return authenticated download endpoint using constants
      return `${ENDPOINTS.DOWNLOAD}/${filePath}`;
    } catch (error) {
      console.error("Failed to parse GCS URL:", error);
      return gcsUrl; // Fallback to original URL
    }
  }
}
