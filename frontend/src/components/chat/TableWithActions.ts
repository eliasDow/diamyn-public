import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import {
  renderTable,
  type DisplayCell,
} from "../../services/chat/table-renderer.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";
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

function chartSeries([headers, ...rows]: string[][]) {
  return headers.slice(1).map((name, i) => ({
    name,
    values: rows.map((row) => {
      const value = row[i + 1].replace(/,/g, "").trim();
      return value ? Number(value) : "";
    }),
  }));
}

@customElement("diamyn-table-with-actions")
export class TableWithActions extends LitElement {
  static styles = styles;

  @property({ attribute: false }) tableData!: Grid;
  @property({ attribute: false }) citations?: Map<string, number>;
  @state() private expanded = false;
  @state() private applying = false;

  render() {
    const grid = this.tableData;
    const chart = "excelCells" in grid;
    const cells = chart ? grid.excelCells : grid.cells;
    const count = cells.filter((cell) => cell.oldValue !== undefined).length;
    const { tagName, slideId, shapeId } = grid.metadata;
    const canApply =
      Boolean(shapeId && slideId) &&
      UnifiedOfficeService.getPlatform() === "windows-com";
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
                  <button class="copy-button" @click=${this.copy}>Copy</button>
                  ${canApply
                    ? html`<button
                        class="insert-button"
                        ?disabled=${this.applying}
                        @click=${this.apply}
                      >
                        ${this.applying ? "Updating…" : "Update"}
                      </button>`
                    : nothing}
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
      <span class="current-value">${value}</span>
      ${ref ? html`<sup title=${citation}>[${ref}]</sup>` : nothing}
      ${oldValue !== undefined
        ? html`<div class="previous-value">
            ${oldValue === "" ? "New" : oldValue}
          </div>`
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
    const { shapeId, slideId, slideIndex } = grid.metadata;
    if (this.applying || !shapeId || !slideId) return;
    this.applying = true;
    try {
      const data = this.values();
      const result =
        "excelCells" in grid
          ? await UnifiedOfficeService.updateChart({
              shapeId,
              slideId,
              slideIndex,
              worksheetData: data,
              series: grid.updatedSeries?.length
                ? grid.updatedSeries
                : chartSeries(data),
            })
          : await UnifiedOfficeService.insertTable(
              data,
              true,
              shapeId,
              slideId,
              slideIndex,
            );
      if (!result.success)
        throw new Error(result.message || "PowerPoint rejected the update.");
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
