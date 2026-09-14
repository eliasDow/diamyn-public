import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./EmptyState.styles.js";

@customElement("diamyn-empty-state")
export class EmptyState extends LitElement {
  @property({ type: String }) icon = "✨";
  @property({ type: String }) title = "";
  @property({ type: String }) description = "";
  @property({ type: String }) actionText = "";
  @property({ type: String }) actionIcon = "";

  static styles = styles;

  private _handleActionClick = () => {
    this.dispatchEvent(
      new CustomEvent("empty-state-action", {
        bubbles: true,
        composed: true,
      }),
    );
  };

  render() {
    return html`
      <div class="empty-state">
        <div class="empty-icon">
          <slot name="icon">${this.icon}</slot>
        </div>
        ${this.title ? html` <h2 class="empty-title">${this.title}</h2> ` : ""}
        ${this.description
          ? html` <p class="empty-description">${this.description}</p> `
          : ""}
        ${this.actionText
          ? html`
              <button class="empty-action" @click=${this._handleActionClick}>
                ${this.actionIcon
                  ? html` <span class="action-icon">${this.actionIcon}</span> `
                  : ""}
                ${this.actionText}
              </button>
            `
          : ""}
        <slot name="action"></slot>
      </div>
    `;
  }
}
