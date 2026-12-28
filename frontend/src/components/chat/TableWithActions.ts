import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import {
  renderTable,
  type DisplayCell,
} from "../../services/chat/table-renderer.js";
import { powerPoint } from "../../services/powerpoint.js";
import type { TagChatChart, TagChatTable } from "../../types.js";
import { showToast } from "../ui/Toast.js";
import { styles } from "./TableWithActions.styles.js";

type Grid = TagChatTable | TagChatChart;

function rowsOf(grid: Grid) {
  const cells = "cells" in grid ? grid.cells : grid.excelCells;
  const rows: DisplayCell[][] = Array.from({ length: grid.rowCount }, () => []);
  for (const cell of cells) rows[cell.rowIndex][cell.colIndex] = cell;
  return rows;
}

@customElement("diamyn-table-with-actions")
export class TableWithActions extends LitElement {
  static styles = styles;

  @property({ attribute: false }) tableData!: Grid;
  @property({ attribute: false }) citations?: Map<string, number>;
  @property({ type: Boolean }) expanded = false;
  @state() private applying = false;

  render() {
    const grid = this.tableData;
    const chart = "excelCells" in grid;
    const cells = chart ? grid.excelCells : grid.cells;
    const count = cells.filter((cell) => cell.oldValue !== undefined).length;
    const { tagName, slideId, shapeId, hostRevision } = grid.metadata;
    const canApply =
      Boolean(shapeId && slideId && hostRevision) && powerPoint.available();
    return html`
      <div class="table-section ${this.expanded ? "expanded" : ""}">
        <button
          class="table-header"
          aria-expanded=${this.expanded}
          @click=${() => (this.expanded = !this.expanded)}
        >
          <span class="table-title"
            >${chart ? "Chart" : "Table"} · ${tagName} (${count}
            ${count === 1 ? "change" : "changes"})</span
          >
          <span class="table-toggle" aria-hidden="true">▼</span>
        </button>
        ${this.expanded
          ? html` <div class="table-content">
              <div class="table-container">
                <div class="table-actions">
                  <slot name="actions"
                    ><button class="copy-button" @click=${this.copy}>
                      Copy
                    </button>
                    ${canApply
                      ? html`<button
                          class="insert-button"
                          ?disabled=${this.applying}
                          @click=${this.apply}
                        >
                          ${this.applying
                            ? "Updating…"
                            : "Update in PowerPoint"}
                        </button>`
                      : powerPoint.available()
                        ? html`<span>Tag again to update</span>`
                        : nothing}
                  </slot>
                </div>
                <div class="table-scroll">
                  <table>
                    <tbody>
                      ${rowsOf(grid).map(
                        (row) =>
                          html`<tr>
                            ${row.map((cell) => this.renderCell(cell))}
                          </tr>`,
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>`
          : nothing}
      </div>
    `;
  }

  private renderCell({ value, oldValue, citation }: DisplayCell) {
    const ref = citation && this.citations?.get(citation);
    return html`<td class=${oldValue !== undefined ? "changed-cell" : ""}>
      ${oldValue !== undefined && oldValue !== ""
        ? html`<span class="previous-value">${oldValue}</span>
            <span aria-hidden="true">→</span> `
        : nothing}
      <span class="current-value">${value}</span>
      ${ref
        ? html`<sup title=${citation} aria-label=${citation}>[${ref}]</sup>`
        : nothing}
    </td>`;
  }

  // Only proposed values go to the clipboard and Office. Never parse the review markup.
  private values() {
    return rowsOf(this.tableData).map((row) =>
      row.map((cell) => String(cell.value)),
    );
  }

  private async copy() {
    try {
      const data = this.values();
      const text = data
        .map((row) =>
          row.map((value) => value.replace(/[\t\r\n]/g, " ")).join("\t"),
        )
        .join("\n");
      const cells = data.flatMap((row, rowIndex) =>
        row.map((value, colIndex) => ({ rowIndex, colIndex, value })),
      );
      const markup = renderTable(
        cells,
        data.length,
        this.tableData.colCount,
        new Map(),
      );
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([markup], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      showToast("Copied proposed values", "success");
    } catch {
      showToast("Could not copy the table.", "error");
    }
  }

  private async apply() {
    const grid = this.tableData;
    const { shapeId, slideId, hostRevision } = grid.metadata;
    if (this.applying || !shapeId || !slideId || !hostRevision) return;
    this.applying = true;
    try {
      await powerPoint.apply({
        kind: "excelCells" in grid ? "chart" : "table",
        shapeId,
        slideId,
        hostRevision,
        values: this.values(),
      });
      showToast("Updated in PowerPoint", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not update PowerPoint.",
        "error",
      );
    } finally {
      this.applying = false;
    }
  }
}
