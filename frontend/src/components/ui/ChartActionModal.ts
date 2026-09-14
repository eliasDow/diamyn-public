import { styles } from "./ChartActionModal.styles.js";
// ABOUTME: Modal for selecting chart data action preferences when sending messages with chart tags
// ABOUTME: Provides options to add, update, or add-and-update chart data with elegant styling

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export type ChartAction = "add" | "update" | "add-and-update" | "replace";

@customElement("diamyn-chart-action-modal")
export class ChartActionModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: Array }) tagNames: string[] = [];

  @state() private selectedAction: ChartAction | null = null;

  static styles = styles;

  render() {
    const tagText =
      this.tagNames.length === 1
        ? `"${this.tagNames[0]}"`
        : `${this.tagNames.length} tags`;

    return html`
      <div
        class="modal-overlay ${this.open ? "open" : ""}"
        @click=${this._handleOverlayClick}
      >
        <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
          <div class="modal-header">
            <h2 class="modal-title">Chart Data Action</h2>
            <p class="modal-subtitle">
              Choose how to handle chart data in your message
            </p>
          </div>

          <div class="chart-info">
            <svg
              class="chart-info-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
            >
              <path
                d="M3 3v18h18M8 17l4-4 4 4 4-7"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <div class="chart-info-text">
              <span class="tag-list">${tagText}</span> contain${this.tagNames
                .length === 1
                ? "s"
                : ""}
              chart data
            </div>
          </div>

          <div class="modal-content">
            <div class="action-buttons">
              <div
                class="action-button ${this.selectedAction === "add"
                  ? "selected"
                  : ""}"
                @click=${() => this._selectAction("add")}
              >
                <div class="action-icon">➕</div>
                <div class="action-details">
                  <h3 class="action-title">Add to Chart Data</h3>
                  <p class="action-description">
                    Keep existing chart data and add new information alongside
                    it
                  </p>
                </div>
              </div>

              <div
                class="action-button ${this.selectedAction === "update"
                  ? "selected"
                  : ""}"
                @click=${() => this._selectAction("update")}
              >
                <div class="action-icon">🔄</div>
                <div class="action-details">
                  <h3 class="action-title">Update Chart Data</h3>
                  <p class="action-description">
                    Replace existing chart data with new information
                  </p>
                </div>
              </div>

              <div
                class="action-button ${this.selectedAction === "add-and-update"
                  ? "selected"
                  : ""}"
                @click=${() => this._selectAction("add-and-update")}
              >
                <div class="action-icon">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path
                      d="M12 4V2l3 3-3 3V6c-3.31 0-6 2.69-6 6 0 1.01.25 1.97.7 2.8L5.24 16.26C4.46 14.97 4 13.54 4 12c0-4.42 3.58-8 8-8zm5.76 1.74C18.54 7.03 19 8.46 19 10h2c0-2.21-.9-4.21-2.34-5.66L17.76 5.74zM16.19 17.66C15.5 18.5 14.27 19 13 19v2c2.21 0 4.21-.9 5.66-2.34L16.19 17.66zM12 18V16l-3 3 3 3v-2c3.31 0 6-2.69 6-6 0-1.01-.25-1.97-.7-2.8l-1.46 1.46C16.75 14.03 17 15.99 17 16 17 19.31 14.31 22 12 22z"
                    />
                  </svg>
                </div>
                <div class="action-details">
                  <h3 class="action-title">Add and Update</h3>
                  <p class="action-description">
                    Both add new data and update existing chart information
                  </p>
                </div>
              </div>

              <div
                class="action-button ${this.selectedAction === "replace"
                  ? "selected"
                  : ""}"
                @click=${() => this._selectAction("replace")}
              >
                <div class="action-icon">🔁</div>
                <div class="action-details">
                  <h3 class="action-title">Replace Chart</h3>
                  <p class="action-description">
                    Completely replace the entire chart with new data and
                    structure
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button class="cancel-button" @click=${this._handleCancel}>
              Cancel
            </button>
            <button
              class="confirm-button"
              ?disabled=${!this.selectedAction}
              @click=${this._handleConfirm}
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private _selectAction(action: ChartAction) {
    this.selectedAction = action;
  }

  private _handleOverlayClick() {
    this._handleCancel();
  }

  private _handleCancel() {
    this.selectedAction = null;
    this.dispatchEvent(
      new CustomEvent("cancel", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _handleConfirm() {
    if (!this.selectedAction) return;

    this.dispatchEvent(
      new CustomEvent("confirm", {
        bubbles: true,
        composed: true,
        detail: { action: this.selectedAction },
      }),
    );
  }

  // Public method to show modal and return promise
  public async show(): Promise<ChartAction> {
    this.selectedAction = null;
    this.open = true;

    return new Promise((resolve, reject) => {
      const handleConfirm = (e: Event) => {
        if (!(e instanceof CustomEvent)) return;
        this.open = false;
        cleanup();
        resolve(e.detail.action);
      };

      const handleCancel = () => {
        this.open = false;
        cleanup();
        reject(new Error("User cancelled chart action selection"));
      };

      const cleanup = () => {
        this.removeEventListener("confirm", handleConfirm);
        this.removeEventListener("cancel", handleCancel);
      };

      this.addEventListener("confirm", handleConfirm);
      this.addEventListener("cancel", handleCancel);
    });
  }
}
