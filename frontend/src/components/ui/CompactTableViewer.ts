import { styles } from "./CompactTableViewer.styles.js";
// ABOUTME: Compact table viewer component for displaying live table updates in sidebar
// ABOUTME: Shows before/after comparison with cell-by-cell animations and highlighting

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";

export interface TableCell {
  value: string;
  row: number;
  column: number;
  isChanged?: boolean;
  oldValue?: string;
  newValue?: string;
  citation?: string;
  isProcessing?: boolean;
}

export interface TableData {
  id: string;
  name: string;
  rows: TableCell[][];
  slide?: number;
  shapeId?: number;
}

export interface TableUpdate {
  tableName?: string;
  tableId: string;
  row: number;
  column: number;
  oldValue: string;
  newValue: string;
  citation?: string;
}

@customElement("diamyn-compact-table-viewer")
export class CompactTableViewer extends LitElement {
  @state() private tables: TableData[] = [];
  @state() private activeTableId: string | null = null;
  @state() private viewMode: "original" | "updated" | "diff" = "diff";
  @state() private processingCells = new Set<string>();

  @property({ type: Boolean }) showHeaders = true;
  @property({ type: Boolean }) compactMode = true;
  @property({ type: Number }) maxVisibleRows = 8;

  static styles = styles;

  addTable(table: TableData) {
    const existingIndex = this.tables.findIndex((t) => t.id === table.id);
    if (existingIndex >= 0) {
      this.tables[existingIndex] = table;
    } else {
      this.tables = [...this.tables, table];
    }

    // Auto-select first table if none selected
    if (!this.activeTableId && this.tables.length > 0) {
      this.activeTableId = this.tables[0].id;
    }

    this.requestUpdate();
  }

  updateTable(update: TableUpdate) {
    let table = this.tables.find((t) => t.id === update.tableId);

    // Auto-create table if it doesn't exist
    if (!table) {
      table = this.createTableForUpdate(update);
      this.addTable(table);
    }

    // Ensure table dimensions can accommodate this cell
    this.expandTableIfNeeded(table, update.row, update.column);

    // Mark cell as processing
    const cellKey = `${update.tableId}-${update.row}-${update.column}`;
    this.processingCells.add(cellKey);

    // Update the cell
    if (table.rows[update.row] && table.rows[update.row][update.column]) {
      const cell = table.rows[update.row][update.column];
      cell.oldValue = update.oldValue;
      cell.newValue = update.newValue;
      cell.value = update.newValue;
      cell.isChanged = true;
      cell.citation = update.citation;
    } else {
      console.warn("🔄 CompactTableViewer: Cell coordinates out of bounds:", {
        tableId: update.tableId,
        row: update.row,
        column: update.column,
        tableRows: table.rows.length,
        tableCols: table.rows[0]?.length || 0,
      });
    }

    this.requestUpdate();

    // Remove processing state after animation
    setTimeout(() => {
      this.processingCells.delete(cellKey);
      this.requestUpdate();
    }, 600);
  }

  clearTables() {
    this.tables = [];
    this.activeTableId = null;
    this.processingCells.clear();
  }

  private createTableForUpdate(update: TableUpdate): TableData {
    // Create a table with sufficient dimensions to hold this cell
    const minRows = Math.max(update.row + 1, 5); // At least 5 rows
    const minCols = Math.max(update.column + 1, 5); // At least 5 columns

    const rows: TableCell[][] = [];
    for (let row = 0; row < minRows; row++) {
      const rowData: TableCell[] = [];
      for (let col = 0; col < minCols; col++) {
        rowData.push({
          value: "",
          row,
          column: col,
          isChanged: false,
        });
      }
      rows.push(rowData);
    }

    return {
      id: update.tableId,
      name: update.tableName || `Table ${update.tableId}`,
      rows,
      slide: 1, // Default slide
      shapeId: parseInt(update.tableId) || 0,
    };
  }

  private expandTableIfNeeded(
    table: TableData,
    targetRow: number,
    targetColumn: number,
  ) {
    const currentRows = table.rows.length;
    const currentCols = table.rows[0]?.length || 0;

    let needsUpdate = false;

    // Expand rows if needed
    if (targetRow >= currentRows) {
      const rowsToAdd = targetRow - currentRows + 1;
      for (let i = 0; i < rowsToAdd; i++) {
        const newRow: TableCell[] = [];
        for (let col = 0; col < currentCols; col++) {
          newRow.push({
            value: "",
            row: currentRows + i,
            column: col,
            isChanged: false,
          });
        }
        table.rows.push(newRow);
      }
      needsUpdate = true;
    }

    // Expand columns if needed
    if (targetColumn >= currentCols) {
      const colsToAdd = targetColumn - currentCols + 1;
      for (let row = 0; row < table.rows.length; row++) {
        for (let i = 0; i < colsToAdd; i++) {
          table.rows[row].push({
            value: "",
            row,
            column: currentCols + i,
            isChanged: false,
          });
        }
      }
      needsUpdate = true;
    }

    if (needsUpdate) {
    }
  }

  private getActiveTable(): TableData | null {
    return this.tables.find((t) => t.id === this.activeTableId) || null;
  }

  private getCellDisplayValue(cell: TableCell): string {
    if (this.viewMode === "original") {
      return cell.oldValue || cell.value;
    } else if (this.viewMode === "updated") {
      return cell.newValue || cell.value;
    } else {
      // diff mode
      return cell.newValue || cell.value;
    }
  }

  private shouldShowDiffIndicator(cell: TableCell): boolean {
    return this.viewMode === "diff" && cell.isChanged === true;
  }

  private getCellClasses(cell: TableCell, cellKey: string): string {
    const classes = ["table-cell"];

    if (cell.row === 0 && this.showHeaders) {
      classes.push("header");
    }

    if (cell.isChanged) {
      classes.push("changed");
    }

    if (this.processingCells.has(cellKey)) {
      classes.push("processing");
    }

    return classes.join(" ");
  }

  render() {
    const activeTable = this.getActiveTable();

    if (this.tables.length === 0) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">📊</div>
          <p>Tables will appear here during processing...</p>
        </div>
      `;
    }

    return html`
      <div class="viewer-header">
        <div class="table-selector">
          <select
            class="table-select"
            .value=${this.activeTableId || ""}
            @change=${this.handleTableSelect}
          >
            ${this.tables.map(
              (table) => html`
                <option value=${table.id}>
                  ${table.name} ${table.slide ? `(Slide ${table.slide})` : ""}
                </option>
              `,
            )}
          </select>
        </div>

        <div class="view-mode-toggle">
          <button
            class="view-mode-btn ${this.viewMode === "original"
              ? "active"
              : ""}"
            @click=${() => (this.viewMode = "original")}
          >
            Original
          </button>
          <button
            class="view-mode-btn ${this.viewMode === "diff" ? "active" : ""}"
            @click=${() => (this.viewMode = "diff")}
          >
            Changes
          </button>
          <button
            class="view-mode-btn ${this.viewMode === "updated" ? "active" : ""}"
            @click=${() => (this.viewMode = "updated")}
          >
            Updated
          </button>
        </div>
      </div>

      ${activeTable
        ? html`
            <div class="table-container ${this.compactMode ? "compact" : ""}">
              <table class="table">
                ${repeat(
                  activeTable.rows.slice(0, this.maxVisibleRows),
                  (_row, rowIndex) => `row-${rowIndex}`,
                  (row, rowIndex) => html`
                    <tr>
                      ${repeat(
                        row,
                        (_cell, colIndex) => `cell-${rowIndex}-${colIndex}`,
                        (cell, colIndex) => {
                          const cellKey = `${activeTable.id}-${rowIndex}-${colIndex}`;
                          return html`
                            <td class=${this.getCellClasses(cell, cellKey)}>
                              <div class="cell-content">
                                ${this.shouldShowDiffIndicator(cell)
                                  ? html`
                                      <span
                                        class="diff-indicator modified"
                                      ></span>
                                    `
                                  : ""}
                                ${this.viewMode === "diff" &&
                                cell.isChanged === true &&
                                cell.oldValue
                                  ? html`
                                      <div class="original-value">
                                        ${cell.oldValue}
                                      </div>
                                    `
                                  : ""}

                                <div class="new-value">
                                  ${this.getCellDisplayValue(cell)}
                                </div>
                              </div>

                              ${cell.citation
                                ? html`
                                    <div class="citation-indicator">📎</div>
                                    <div class="citation-tooltip">
                                      ${cell.citation}
                                    </div>
                                  `
                                : ""}
                            </td>
                          `;
                        },
                      )}
                    </tr>
                  `,
                )}
              </table>

              ${activeTable.rows.length > this.maxVisibleRows
                ? html`
                    <div class="scroll-indicator">
                      Showing ${this.maxVisibleRows} of
                      ${activeTable.rows.length} rows
                    </div>
                  `
                : ""}
            </div>

            <div class="table-meta">
              <div class="legend">
                <div class="legend-item">
                  <div class="legend-color changed"></div>
                  <span>Updated</span>
                </div>
                <div class="legend-item">
                  <div class="legend-color processing"></div>
                  <span>Processing</span>
                </div>
              </div>
              <div>
                ${activeTable.rows.length} rows ×
                ${activeTable.rows[0]?.length || 0} cols
              </div>
            </div>
          `
        : ""}
    `;
  }

  private handleTableSelect(e: Event) {
    const target = e.target as HTMLSelectElement;
    this.activeTableId = target.value;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-compact-table-viewer": CompactTableViewer;
  }
}
