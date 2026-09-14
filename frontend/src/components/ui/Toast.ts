import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./Toast.styles.js";

@customElement("diamyn-toast")
export class Toast extends LitElement {
  @property({ type: String }) message = "";
  @property({ type: String }) type: "info" | "success" | "error" = "info";
  @property({ type: Boolean, reflect: true }) visible = false;
  @property({ type: Number }) duration = 3000;

  private hideTimeout?: number;

  static styles = styles;

  render() {
    return html` <div class="toast ${this.type}">${this.message}</div> `;
  }

  show(
    message: string,
    type: "info" | "success" | "error" = "info",
    duration = 3000,
  ) {
    this.message = message;
    this.type = type;
    this.duration = duration;
    this.visible = true;

    // Force update to ensure the visible attribute is set
    this.requestUpdate();

    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
    }

    this.hideTimeout = window.setTimeout(() => {
      this.hide();
    }, this.duration);
  }

  hide() {
    this.visible = false;
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
    }
  }
}

// Global toast instance
let globalToast: Toast | null = null;

export function showToast(
  message: string,
  type: "info" | "success" | "error" = "info",
  duration = 3000,
) {
  if (!globalToast) {
    globalToast = new Toast();
    document.body.appendChild(globalToast);
  }

  globalToast.show(message, type, duration);
}
