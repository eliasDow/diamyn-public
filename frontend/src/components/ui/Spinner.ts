import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { styles } from "./Spinner.styles.js";

@customElement("diamyn-spinner")
export class Spinner extends LitElement {
  @property({ type: String }) size: "small" | "medium" | "large" = "medium";
  @property({ type: String }) color = "#1956a6";

  static styles = styles;

  render() {
    return html` <div class="spinner"></div> `;
  }
}
