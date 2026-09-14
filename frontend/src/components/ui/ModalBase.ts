import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./ModalBase.styles.js";

export type ModalSize = "sm" | "md" | "lg" | "xl";

@customElement("diamyn-modal-base")
export class ModalBase extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: String }) title = "";
  @property({ type: Boolean }) closable = true;
  @property({ type: String }) size: ModalSize = "md";

  static styles = styles;

  private _handleOverlayClick = (e: Event) => {
    if (e.target === e.currentTarget) {
      this._close();
    }
  };

  private _handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.open && this.closable) {
      this._close();
    }
  };

  private _close = () => {
    if (this.closable) {
      this.dispatchEvent(
        new CustomEvent("modal-close", { bubbles: true, composed: true }),
      );
    }
  };

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("keydown", this._handleKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("keydown", this._handleKeyDown);
  }

  render() {
    if (!this.open) return "";

    return html`
      <div class="modal-overlay open" @click=${this._handleOverlayClick}>
        <div class="modal ${this.size}">
          ${this.title || this.closable
            ? html`
                <div class="modal-header">
                  <h3 class="modal-title">${this.title}</h3>
                  ${this.closable
                    ? html`
                        <button
                          class="modal-close"
                          @click=${this._close}
                          aria-label="Close modal"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                          >
                            <path
                              fill-rule="evenodd"
                              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        </button>
                      `
                    : ""}
                </div>
              `
            : ""}
          <div class="modal-body">
            <slot name="body"></slot>
          </div>
          <div class="modal-actions">
            <slot name="actions"></slot>
          </div>
        </div>
      </div>
    `;
  }
}
