import { styles } from "./EarlyAccessModal.styles.js";
// ABOUTME: Early access code validation modal for controlling app access during beta phase.
// ABOUTME: Prompts users to enter access codes and handles validation with backend API.

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { showToast } from "../ui/Toast.js";

@customElement("diamyn-early-access-modal")
export class EarlyAccessModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @state() private accessCode = "";
  @state() private loading = false;
  @state() private error = "";

  static styles = styles;

  render() {
    if (!this.open) return html``;

    return html`
      <div class="overlay" @click="${this._handleOverlayClick}">
        <div class="modal" @click="${this._stopPropagation}">
          <div class="modal-header">
            <div class="icon">🔑</div>
            <h2 class="title">Early Access Required</h2>
            <p class="subtitle">
              Welcome! This application is currently in early access. Please
              enter your access code to continue.
            </p>
          </div>

          <form class="form" @submit="${this._handleSubmit}">
            <div class="field">
              <label class="label" for="accessCode">Access Code</label>
              <input
                id="accessCode"
                type="text"
                class="input"
                .value="${this.accessCode}"
                @input="${this._handleAccessCodeInput}"
                placeholder="Enter your access code"
                maxlength="20"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                required
              />
            </div>

            ${this.error ? html` <div class="error">${this.error}</div> ` : ""}

            <div class="actions">
              <button
                type="submit"
                class="validate-btn"
                .disabled="${this.loading || !this.accessCode.trim()}"
              >
                ${this.loading
                  ? html`
                      <div class="loading-spinner"></div>
                      Validating...
                    `
                  : "Validate Access Code"}
              </button>
            </div>
          </form>

          <div class="info-section">
            <h3 class="info-title">Need an access code?</h3>
            <p class="info-text">
              Access codes are provided to early beta testers and partners. If
              you believe you should have access, please contact our support
              team.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  show(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.open = true;
      this.accessCode = "";
      this.error = "";
      this.loading = false;

      this._resolve = resolve;
      this._reject = reject;
    });
  }

  hide() {
    this.open = false;
    if (this._reject) {
      this._reject(new Error("Early access validation cancelled"));
    }
  }

  private _resolve?: () => void;
  private _reject?: (error: Error) => void;

  private _handleOverlayClick(e: Event) {
    // Prevent closing the modal - early access is required
    e.stopPropagation();
  }

  private _stopPropagation(e: Event) {
    e.stopPropagation();
  }

  private _handleAccessCodeInput(e: Event) {
    const input = e.target as HTMLInputElement;
    // Convert to uppercase and remove non-alphanumeric characters
    const value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    this.accessCode = value;
    input.value = value;

    // Clear error when user starts typing
    if (this.error) {
      this.error = "";
    }
  }

  private async _handleSubmit(e: Event) {
    e.preventDefault();

    if (!this.accessCode.trim()) {
      this.error = "Please enter an access code";
      return;
    }

    this.loading = true;
    this.error = "";

    try {
      // Import API service dynamically to avoid circular dependencies
      const { apiService } = await import("../../services/api-service.js");

      const result = await apiService.validateAccessCode(this.accessCode);

      if (result.success) {
        showToast("Early access granted! Welcome to the beta.", "success");

        // Dispatch event to notify parent component
        this.dispatchEvent(
          new CustomEvent("early-access-granted", {
            bubbles: true,
            composed: true,
          }),
        );

        if (this._resolve) {
          this._resolve();
        }
        this.open = false;
      } else {
        this.error = result.error || "Invalid access code";
      }
    } catch (error: any) {
      console.error("Access code validation error:", error);

      if (error.message && error.message.includes("429")) {
        this.error = "Too many attempts. Please wait before trying again.";
      } else if (error.message && error.message.includes("403")) {
        this.error =
          "Early access required. Please check your code and try again.";
      } else {
        this.error =
          "Unable to validate access code. Please check your connection and try again.";
      }
    } finally {
      this.loading = false;
    }
  }
}
