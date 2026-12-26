import * as Diff from "diff";
import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
import type { TextRefinement } from "../../types.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./TextDiff.styles.js";

// Generic interface for text diff items
interface TextDiffItem {
  originalText?: string;
  suggestedText?: string;
  oldValue?: string;
  newValue?: string;
  shapeName?: string;
  shapeId?: number;
  slideId?: number;
  slideIndex?: number;
  confidence?: number;
  reasoning?: string;
}

@customElement("diamyn-text-diff")
export class TextDiff extends LitElement {
  @property({ type: Array }) refinements: TextRefinement[] = [];
  @property({ type: Array }) items: TextDiffItem[] = [];
  @property({ type: Boolean }) expanded = false;
  @property({ type: String }) title = "Text Refinements";
  @property({ type: Boolean }) showActions = true;
  @property({ type: Boolean }) externalToggle = false;

  static styles = styles;

  render() {
    const dataItems = this._getDataItems();

    if (!dataItems || dataItems.length === 0) {
      return html`
        <div class="text-refinements-section">
          <div
            class="refinements-header"
            @click="${this.externalToggle
              ? this._handleHeaderClick
              : this._toggleExpanded}"
          >
            <span class="refinements-title">${this.title} (0)</span>
            <span class="refinements-toggle">▼</span>
          </div>
          <div class="refinements-content">
            <div class="no-refinements">
              <p>No ${this.title.toLowerCase()} available</p>
            </div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="text-refinements-section ${this.expanded ? "expanded" : ""}">
        <div
          class="refinements-header"
          @click="${this.externalToggle
            ? this._handleHeaderClick
            : this._toggleExpanded}"
        >
          <span class="refinements-title"
            >${this.title} (${dataItems.length})</span
          >
          <span class="refinements-toggle">${this.expanded ? "▲" : "▼"}</span>
        </div>
        <div class="refinements-content">
          <div class="refinements-list">
            ${dataItems.map((item) => this._renderItem(item))}
          </div>
        </div>
      </div>
    `;
  }

  private _getDataItems(): (TextRefinement | TextDiffItem)[] {
    // Prefer items prop if provided, otherwise fall back to refinements
    return this.items.length > 0 ? this.items : this.refinements;
  }

  private _renderItem(item: TextRefinement | TextDiffItem) {
    // Normalize the item to work with both TextRefinement and TextDiffItem
    const normalizedItem = this._normalizeItem(item);
    return this._renderDiffItem(normalizedItem);
  }

  private _normalizeItem(item: TextRefinement | TextDiffItem): TextDiffItem {
    // Handle TextRefinement objects
    if ("originalText" in item && "suggestedText" in item) {
      return item as TextRefinement;
    }

    // Handle generic TextDiffItem objects (like from tagChatData.textDiffs)
    return {
      originalText: item.oldValue || item.originalText || "",
      suggestedText: item.newValue || item.suggestedText || "",
      shapeName: item.shapeName || "Unknown Shape",
      shapeId: item.shapeId,
      slideId: item.slideId,
      slideIndex: item.slideIndex,
      confidence: item.confidence,
      reasoning: item.reasoning,
    };
  }

  private _renderDiffItem(item: TextDiffItem) {
    // Generate diff using the diff library
    let diffHtml;
    try {
      const oldText = item.originalText || "";
      const newText = item.suggestedText || "";
      const diff = Diff.diffWords(oldText, newText);
      diffHtml = diff.map((part) => {
        if (part.added) {
          return html`<span class="diff-added">${part.value}</span>`;
        } else if (part.removed) {
          return html`<span class="diff-removed">${part.value}</span>`;
        } else {
          return html`<span class="diff-unchanged">${part.value}</span>`;
        }
      });
    } catch (error) {
      console.warn(
        "Diff generation failed, falling back to simple text:",
        error,
      );
      // Fallback to simple text comparison
      diffHtml = html`
        <span class="diff-removed">${item.originalText || ""}</span>
        <span class="diff-added">${item.suggestedText || ""}</span>
      `;
    }

    return html`
      <div class="refinement-item">
        ${item.shapeName || item.shapeId
          ? html`
              <div class="refinement-header">
                <div class="shape-info">
                  ${item.shapeName
                    ? html`<div class="shape-name">${item.shapeName}</div>`
                    : ""}
                  ${item.shapeId
                    ? html`<div class="shape-id">
                        Shape ID: ${item.shapeId}
                      </div>`
                    : ""}
                </div>
                ${item.confidence
                  ? html`
                      <div class="confidence-badge">
                        ${Math.round(item.confidence * 100)}% confidence
                      </div>
                    `
                  : ""}
              </div>
            `
          : ""}

        <div class="diff-label">Changes</div>
        <div class="diff-text">${diffHtml}</div>

        ${item.reasoning
          ? html`
              <div class="reasoning">
                <strong>Source</strong> ${item.reasoning}
              </div>
            `
          : ""}
        ${this.showActions &&
        item.shapeId &&
        item.slideId &&
        item.suggestedText &&
        UnifiedOfficeService.getPlatform() === "windows-com"
          ? html`
              <div class="actions">
                <button
                  class="insert-btn"
                  @click="${() => this._insertText(item)}"
                  title="Replace text in this shape"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Update
                </button>
              </div>
            `
          : ""}
      </div>
    `;
  }

  private _toggleExpanded() {
    this.expanded = !this.expanded;
  }

  private _handleHeaderClick() {
    // Dispatch event for external toggle handling
    this.dispatchEvent(
      new CustomEvent("header-click", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async _insertText(item: TextDiffItem) {
    try {
      if (!item.shapeId || !item.suggestedText) {
        showToast("Missing shape ID or suggested text", "error");
        return;
      }

      const result = await UnifiedOfficeService.updateTextShape(
        item.shapeId,
        item.suggestedText,
        true, // preserveFormatting
        "replace",
        item.slideId,
        item.slideIndex,
      );

      if (result.success) {
        showToast(`Text updated in ${item.shapeName || "shape"}`, "success");
      } else {
        showToast(result.message || "Failed to update text", "error");
      }
    } catch (error) {
      console.error("Error inserting text:", error);
      showToast("Failed to update text. Please try again.", "error");
    }
  }
}
