import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./LoadingIndicator.styles.js";

export type LoadingType = "dots" | "spinner" | "pulse";

@customElement("diamyn-loading-indicator")
export class LoadingIndicator extends LitElement {
  @property({ type: String }) message = "Loading...";
  @property({ type: String }) type: LoadingType = "dots";
  @property({ type: String }) size = "md"; // sm, md, lg

  static styles = styles;

  private _renderLoadingAnimation() {
    switch (this.type) {
      case "spinner":
        return html`<div class="loading-spinner"></div>`;
      case "pulse":
        return html`<div class="loading-pulse"></div>`;
      case "dots":
      default:
        return html`
          <div class="loading-dots">
            <div class="loading-dot"></div>
            <div class="loading-dot"></div>
            <div class="loading-dot"></div>
          </div>
        `;
    }
  }

  render() {
    return html`
      <div class="loading-indicator ${this.size}">
        ${this._renderLoadingAnimation()}
        <span class="loading-message">${this.message}</span>
      </div>
    `;
  }
}
