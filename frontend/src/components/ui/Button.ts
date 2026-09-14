import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./Button.styles.js";

@customElement("diamyn-button")
export class Button extends LitElement {
  @property({ type: String }) variant:
    | "primary"
    | "secondary"
    | "success"
    | "error"
    | "neutral"
    | "outline" = "primary";
  @property({ type: String }) size: "small" | "medium" | "large" = "medium";
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) loading = false;
  @property({ type: String }) type: "button" | "submit" | "reset" = "button";
  @property({ type: Boolean }) pill = false;
  @property({ type: Boolean }) circle = false;

  static styles = styles;

  render() {
    return html`
      <button
        variant="${this.variant}"
        size="${this.size}"
        ?disabled="${this.disabled}"
        ?loading="${this.loading}"
        type="${this.type}"
        ?pill="${this.pill}"
        ?circle="${this.circle}"
        @click="${this._handleClick}"
      >
        <slot></slot>
      </button>
    `;
  }

  private _handleClick(e: Event) {
    if (this.disabled || this.loading) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    this.dispatchEvent(
      new CustomEvent("click", {
        bubbles: true,
        composed: true,
      }),
    );
  }
}
