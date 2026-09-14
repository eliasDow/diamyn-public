import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
import { styles } from "./FeatureIndicator.styles.js";

@customElement("feature-indicator")
export class FeatureIndicator extends LitElement {
  @state() private platform = "browser";
  @state() private showDetails = false;

  static styles = styles;

  async connectedCallback() {
    super.connectedCallback();
    await this._initializePlatform();
  }

  private async _initializePlatform() {
    try {
      await UnifiedOfficeService.initialize();
      this.platform = UnifiedOfficeService.getPlatform();
    } catch (error) {
      console.error("Error initializing platform status:", error);
      this.platform = "browser";
    }
  }

  private _getPlatformInfo() {
    const platformInfo: Record<
      string,
      {
        icon: string;
        text: string;
        title: string;
        subtitle: string;
        features: Array<{ name: string; available: boolean }>;
      }
    > = {
      "windows-com": {
        icon: "🖥️",
        text: "Windows PowerPoint",
        title: "Windows PowerPoint - Full Features",
        subtitle:
          "You have access to all advanced features including formatting preservation and enhanced table support.",
        features: [
          { name: "Formatting Preservation", available: true },
          { name: "Advanced Table Support", available: true },
          { name: "Slide Analysis", available: true },
          { name: "Selection Context", available: true },
          { name: "Text & Table Extraction", available: true },
        ],
      },
      "office-js": {
        icon: "🍎",
        text: "Mac/Web PowerPoint",
        title: "Mac/Web PowerPoint - Standard Features",
        subtitle:
          "You have access to core features. Some advanced formatting options are only available on Windows.",
        features: [
          { name: "Text Extraction", available: true },
          { name: "Text Insertion", available: true },
          { name: "Table Extraction", available: true },
          { name: "Auto Titles", available: true },
          { name: "Advanced Formatting", available: false },
        ],
      },
      browser: {
        icon: "🌐",
        text: "Web Browser",
        title: "Web Browser - Basic Features",
        subtitle:
          "For full PowerPoint integration, please open this add-in within PowerPoint.",
        features: [
          { name: "AI Chat", available: true },
          { name: "File Upload", available: true },
          { name: "Conversation History", available: true },
          { name: "PowerPoint Integration", available: false },
          { name: "Content Extraction", available: false },
        ],
      },
    };

    return platformInfo[this.platform] || platformInfo.browser;
  }

  private _toggleDetails(e: Event) {
    e.stopPropagation();
    this.showDetails = !this.showDetails;

    if (this.showDetails) {
      // Close when clicking outside
      setTimeout(() => {
        document.addEventListener("click", this._closeDetails.bind(this), {
          once: true,
        });
      }, 0);
    }
  }

  private _closeDetails() {
    this.showDetails = false;
  }

  render() {
    const info = this._getPlatformInfo();

    return html`
      <div class="indicator" @click="${this._toggleDetails}">
        <span class="platform-icon">${info.icon}</span>
        <span class="platform-text">${info.text}</span>
        <span class="expand-icon">${this.showDetails ? "▲" : "▼"}</span>
      </div>

      <div class="details-panel ${this.showDetails ? "show" : ""}">
        <div class="panel-header">${info.title}</div>
        <div class="panel-subtitle">${info.subtitle}</div>

        <div class="feature-list">
          ${info.features.map(
            (feature: { name: string; available: boolean }) => html`
              <div class="feature-item">
                <span
                  class="feature-status ${feature.available
                    ? "available"
                    : "unavailable"}"
                >
                  ${feature.available ? "✓" : "✗"}
                </span>
                <span class="feature-name">${feature.name}</span>
              </div>
            `,
          )}
        </div>

        ${this.platform !== "windows-com"
          ? html`
              <div class="upgrade-hint">
                <strong>Want more features?</strong><br />
                Open this add-in in PowerPoint desktop (Windows) for advanced
                formatting and enhanced integration.
              </div>
            `
          : ""}
      </div>
    `;
  }
}
