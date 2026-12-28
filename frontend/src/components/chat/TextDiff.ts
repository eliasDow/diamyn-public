import { diffWords } from "diff";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { powerPoint } from "../../services/powerpoint.js";
import type { TextRefinement } from "../../types.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./TextDiff.styles.js";

@customElement("diamyn-text-diff")
export class TextDiff extends LitElement {
  static styles = styles;
  @property({ attribute: false }) refinements: TextRefinement[] = [];
  @state() private applying = false;

  render() {
    return html`<details open>
      <summary class="refinements-header">
        <span class="refinements-title"
          >Text changes (${this.refinements.length})</span
        >
      </summary>
      <div class="refinements-content">
        ${this.refinements.map(
          (edit) =>
            html`<div class="refinement-item">
              <div class="shape-info">
                Slide ${edit.slideIndex ?? edit.slideId}, shape ${edit.shapeId}
              </div>
              <div class="diff-text">
                ${diffWords(edit.originalText, edit.suggestedText).map(
                  (part) =>
                    html`<span
                      class=${part.added
                        ? "diff-added"
                        : part.removed
                          ? "diff-removed"
                          : "diff-unchanged"}
                      >${part.value}</span
                    >`,
                )}
              </div>
              <div class="reasoning">
                <strong>Source</strong> ${edit.reasoning}
              </div>
              ${powerPoint.available() ? this.action(edit) : nothing}
            </div>`,
        )}
      </div>
    </details>`;
  }

  private action(edit: TextRefinement) {
    const { hostRevision, shapeId, slideId, suggestedText } = edit;
    if (!hostRevision || !shapeId || !slideId)
      return html`<p>Tag the shape again to update it.</p>`;
    return html`<div class="actions">
      <button
        class="insert-btn"
        ?disabled=${this.applying}
        @click=${async () => {
          this.applying = true;
          try {
            await powerPoint.apply({
              kind: "text",
              shapeId,
              slideId,
              hostRevision,
              text: suggestedText,
            });
            showToast("Updated in PowerPoint", "success");
          } catch (error) {
            showToast(
              error instanceof Error
                ? error.message
                : "Could not update PowerPoint.",
              "error",
            );
          } finally {
            this.applying = false;
          }
        }}
      >
        Update in PowerPoint
      </button>
    </div>`;
  }
}
