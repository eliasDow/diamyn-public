import { styles } from "./InlineDiff.styles.js";
// ABOUTME: Inline diff viewer component for showing text changes with highlighting
// ABOUTME: Displays additions, deletions, and modifications with smooth animations

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export interface DiffChange {
  type: "equal" | "insert" | "delete" | "replace";
  oldText?: string;
  newText?: string;
  index: number;
}

export interface TextDiff {
  id: string;
  original: string;
  modified: string;
  changes: DiffChange[];
  confidence?: number;
  source?: string;
}

@customElement("diamyn-inline-diff")
export class InlineDiff extends LitElement {
  @state() private highlightedChange: number | null = null;

  @property({ type: Object }) diff: TextDiff | null = null;
  @property({ type: String }) mode: "inline" | "side-by-side" | "unified" =
    "inline";
  @property({ type: Boolean }) showLineNumbers = false;
  @property({ type: Boolean }) animated = true;
  @property({ type: Boolean }) collapsible = false;
  @property({ type: Boolean }) collapsed = false;

  static styles = styles;

  private computeStats(): { added: number; removed: number; modified: number } {
    if (!this.diff) return { added: 0, removed: 0, modified: 0 };

    const stats = { added: 0, removed: 0, modified: 0 };

    this.diff.changes.forEach((change) => {
      switch (change.type) {
        case "insert":
          stats.added++;
          break;
        case "delete":
          stats.removed++;
          break;
        case "replace":
          stats.modified++;
          break;
      }
    });

    return stats;
  }

  private toggleCollapsed() {
    this.collapsed = !this.collapsed;
  }

  private highlightChange(index: number) {
    this.highlightedChange = index;
  }

  private clearHighlight() {
    this.highlightedChange = null;
  }

  private renderInlineDiff() {
    if (!this.diff) return html``;

    return html`
      <div class="inline-diff ${this.animated ? "animated" : ""}">
        ${this.diff.changes.map((change, index) => {
          const isHighlighted = this.highlightedChange === index;

          switch (change.type) {
            case "equal":
              return html`<span class="diff-text diff-equal"
                >${change.newText || change.oldText}</span
              >`;

            case "insert":
              return html`
                <span
                  class="diff-change diff-insert ${isHighlighted
                    ? "highlight"
                    : ""}"
                  @mouseenter=${() => this.highlightChange(index)}
                  @mouseleave=${this.clearHighlight}
                >
                  ${change.newText}
                </span>
              `;

            case "delete":
              return html`
                <span
                  class="diff-change diff-delete ${isHighlighted
                    ? "highlight"
                    : ""}"
                  @mouseenter=${() => this.highlightChange(index)}
                  @mouseleave=${this.clearHighlight}
                >
                  ${change.oldText}
                </span>
              `;

            case "replace":
              return html`
                <span
                  class="diff-change diff-replace ${isHighlighted
                    ? "highlight"
                    : ""}"
                  @mouseenter=${() => this.highlightChange(index)}
                  @mouseleave=${this.clearHighlight}
                >
                  <span class="old-text">${change.oldText}</span>
                  <span class="new-text">${change.newText}</span>
                </span>
              `;

            default:
              return html``;
          }
        })}
      </div>
    `;
  }

  private renderSideBySideDiff() {
    if (!this.diff) return html``;

    return html`
      <div class="side-by-side-diff">
        <div class="diff-column original">
          <div class="column-header">Original</div>
          ${this.diff.original}
        </div>
        <div class="diff-column modified">
          <div class="column-header">Modified</div>
          ${this.diff.modified}
        </div>
      </div>
    `;
  }

  private renderUnifiedDiff() {
    if (!this.diff) return html``;

    const lines = this.diff.modified.split("\n");

    return html`
      <div class="unified-diff">
        ${lines.map(
          (line, index) => html`
            <div class="diff-line context">
              ${this.showLineNumbers
                ? html` <span class="line-number">${index + 1}</span> `
                : ""}
              <span class="line-prefix"> </span>
              <span class="line-content">${line}</span>
            </div>
          `,
        )}
      </div>
    `;
  }

  render() {
    if (!this.diff) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">📝</div>
          <p>No changes to display</p>
        </div>
      `;
    }

    const stats = this.computeStats();
    const hasChanges =
      stats.added > 0 || stats.removed > 0 || stats.modified > 0;

    return html`
      <div class="diff-container">
        <div class="diff-header">
          <h3 class="diff-title">Text Changes</h3>
          <div class="diff-stats">
            ${hasChanges
              ? html`
                  ${stats.added > 0
                    ? html`
                        <div class="stat-item">
                          <div class="stat-indicator added"></div>
                          <span>+${stats.added}</span>
                        </div>
                      `
                    : ""}
                  ${stats.removed > 0
                    ? html`
                        <div class="stat-item">
                          <div class="stat-indicator removed"></div>
                          <span>-${stats.removed}</span>
                        </div>
                      `
                    : ""}
                  ${stats.modified > 0
                    ? html`
                        <div class="stat-item">
                          <div class="stat-indicator modified"></div>
                          <span>~${stats.modified}</span>
                        </div>
                      `
                    : ""}
                `
              : html`<span>No changes</span>`}
            ${this.diff.confidence !== undefined
              ? html`
                  <div class="confidence-meter">
                    <div class="confidence-bar">
                      <div
                        class="confidence-fill"
                        style="width: ${this.diff.confidence * 100}%"
                      ></div>
                    </div>
                    <span class="confidence-text"
                      >${Math.round(this.diff.confidence * 100)}%</span
                    >
                  </div>
                `
              : ""}
            ${this.collapsible
              ? html`
                  <button
                    class="collapse-button"
                    @click=${this.toggleCollapsed}
                  >
                    ${this.collapsed ? "▼" : "▲"}
                  </button>
                `
              : ""}
          </div>
        </div>

        <div class="diff-content ${this.collapsed ? "collapsed" : "expanded"}">
          ${this.mode === "inline" ? this.renderInlineDiff() : ""}
          ${this.mode === "side-by-side" ? this.renderSideBySideDiff() : ""}
          ${this.mode === "unified" ? this.renderUnifiedDiff() : ""}
          ${this.diff.source
            ? html` <div class="source-info">Source: ${this.diff.source}</div> `
            : ""}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-inline-diff": InlineDiff;
  }
}
