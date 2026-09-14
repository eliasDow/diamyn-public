import { styles } from "./ProgressIndicator.styles.js";
// ABOUTME: Flexible progress indicator component for displaying real-time processing updates
// ABOUTME: Shows dynamic status messages from backend without hardcoded stages

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { ProgressUpdate } from "../../services/api/tag-chat.js";

@customElement("progress-indicator")
export class ProgressIndicator extends LitElement {
  static styles = styles;

  @property({ type: Boolean })
  visible = false;

  @state()
  private currentStage: string = "starting";

  @state()
  private message = "Initializing...";

  @state()
  private details: any = null;

  @state()
  private error: string | null = null;

  @state()
  updateProgress(update: ProgressUpdate) {
    this.currentStage = update.stage;
    this.message = this.formatMessage(update.message || update.stage);
    this.details = update.details;

    if (update.stage === "error") {
      this.error = update.error || "An error occurred";

      this.visible = true;
    } else if (update.stage === "complete") {
      this.message = "Processing complete!";

      setTimeout(() => {
        this.visible = false;
        this.reset();
      }, 2000);
    } else if (update.stage === "heartbeat") {
      // Keep current message for heartbeat, just maintain connection
      return;
    } else {
      this.error = null;

      this.visible = true;
    }
  }

  private formatMessage(message: string): string {
    if (!message) return "Processing...";

    // Format custom messages nicely - convert any technical format to readable
    return this.capitalizeAndFormat(message);
  }

  private capitalizeAndFormat(text: string): string {
    // Handle various formatting cases
    return text
      .replace(/([a-z])([A-Z])/g, "$1 $2") // Add space before capital letters
      .replace(/[-_]/g, " ") // Replace hyphens and underscores with spaces
      .toLowerCase() // Convert to lowercase
      .replace(/^./, (char) => char.toUpperCase()) // Capitalize first letter
      .replace(/\b\w/g, (char) => char.toUpperCase()) // Capitalize first letter of each word
      .replace(/\s+/g, " ") // Replace multiple spaces with single space
      .trim(); // Remove leading/trailing whitespace
  }

  private formatDetails(details: any): string[] {
    if (!details || typeof details !== "object") {
      return [];
    }

    const formatted: string[] = [];

    for (const [key, value] of Object.entries(details)) {
      // Skip timestamp and other non-user-friendly fields
      if (key === "timestamp") continue;

      // Format the key name
      const formattedKey = this.capitalizeAndFormat(key);

      // Format the value
      let formattedValue = String(value);

      // Add formatted key-value pair
      formatted.push(`${formattedKey}: ${formattedValue}`);
    }

    return formatted;
  }

  private reset() {
    this.currentStage = "starting";
    this.message = "Initializing...";
    this.details = null;
    this.error = null;
  }

  render() {
    if (!this.visible) {
      return html``;
    }

    const formattedDetails = this.formatDetails(this.details);

    return html`
      <div class="progress-container">
        <div class="status-indicator">
          <div class="status-icon">
            ${this.error
              ? "⚠️"
              : this.currentStage === "complete"
                ? "✅"
                : html`<div class="spinner"></div>`}
          </div>
          <div class="status-text">${this.message}</div>
        </div>

        ${formattedDetails.length > 0
          ? html`
              <div class="progress-details">
                ${formattedDetails.map((detail) => html`<div>${detail}</div>`)}
              </div>
            `
          : ""}
        ${this.error
          ? html` <div class="error-message">${this.error}</div> `
          : ""}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "progress-indicator": ProgressIndicator;
  }
}
