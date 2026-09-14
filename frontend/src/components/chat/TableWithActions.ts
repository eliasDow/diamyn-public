import { sanitizeHtml } from "../../utils/safe-html.js";
import { escapeHtml } from "../../services/chat/table-renderer.js";
import type { TagChatChart, TagChatTable } from "../../types.js";
import { styles } from "./TableWithActions.styles.js";
// ABOUTME: Collapsible table component with integrated copy and insert functionality
// ABOUTME: Consolidates table interactions for both AutoComplete and TagChat table rendering

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import type {
  ChartFormattingRule,
  ChartSeries,
} from "../../services/api/tag-chat.js";
import { UnifiedOfficeService } from "../../services/unified-office-service.js";

@customElement("diamyn-table-with-actions")
export class TableWithActions extends LitElement {
  @property({ type: String }) tableHtml = "";
  @property({ type: String }) title = "Table Updates";
  @property({ type: Number }) changeCount = 0;
  @property({ type: Boolean }) expanded = false;
  @property({ type: Boolean }) externalToggle = false;
  @property({ type: Number }) shapeId: number | undefined;
  @property({ type: Number }) slideId: number | undefined;
  @property({ type: Number }) slideIndex: number | undefined;
  @property({ type: Boolean }) isChart = false;
  @property({ type: Array }) chartSeries = [];
  @property({ type: Object }) tableData: TagChatTable | TagChatChart | null =
    null; // Raw table/chart data with changes
  @property({ type: Boolean }) showPreviousValues = true;

  @state() private copyButtonText = "Copy";
  @state() private isCopying = false;
  @state() private isInserting = false;

  firstUpdated() {
    // Notify parent that table has been rendered
    requestAnimationFrame(() => {
      this.dispatchEvent(
        new CustomEvent("table-rendered", {
          bubbles: true,
          composed: true,
          detail: {
            component: "table-with-actions",
            timestamp: Date.now(),
          },
        }),
      );
    });
  }

  static styles = styles;

  render() {
    return html`
      <div class="table-section ${this.expanded ? "expanded" : ""}">
        <div
          class="table-header"
          @click="${this.externalToggle
            ? this._handleHeaderClick
            : this._toggleExpanded}"
        >
          <span class="table-title"
            >${this.title}
            ${this.changeCount > 0 ? `(${this.changeCount} Changes)` : ""}</span
          >
          <span class="table-toggle">${this.expanded ? "▲" : "▼"}</span>
        </div>
        <div class="table-content">
          <div class="table-container">
            <div class="table-actions">
              <button
                class="copy-button ${this.isCopying ? "copied" : ""}"
                @click="${this._copyTable}"
                title="Copy table to clipboard"
              >
                ${this.copyButtonText}
              </button>
              ${this._shouldShowInsertButton()
                ? html`
                    <button
                      class="insert-button ${this.isInserting
                        ? "inserting"
                        : ""}"
                      @click="${this._insertTable}"
                      title="${this._getInsertButtonTitle()}"
                    >
                      ${this._getInsertButtonText()}
                    </button>
                  `
                : ""}
            </div>
            <div class="table-scroll">
              ${unsafeHTML(
                sanitizeHtml(this._enhanceTableHtml(this.tableHtml)),
              )}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private _toggleExpanded() {
    this.expanded = !this.expanded;
  }

  private _handleHeaderClick() {
    this.dispatchEvent(
      new CustomEvent("header-click", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async _copyTable() {
    if (this.isCopying) return;

    try {
      this.isCopying = true;
      this.copyButtonText = "Copying...";

      const tableElement = this.shadowRoot?.querySelector("table");
      if (!tableElement) {
        throw new Error("Table not found");
      }

      // Create clean copy and remove citations
      const tableClone = tableElement.cloneNode(true) as HTMLTableElement;
      const citationElements = tableClone.querySelectorAll(
        ".citation-number, sup[data-citation]",
      );
      citationElements.forEach((element) => element.remove());

      // Clean styling for PowerPoint compatibility
      tableClone.removeAttribute("style");
      tableClone.style.borderCollapse = "collapse";
      tableClone.style.width = "auto";

      const allCells = tableClone.querySelectorAll("td, th");
      allCells.forEach((cell) => {
        cell.removeAttribute("style");
        const htmlCell = cell as HTMLElement;
        htmlCell.style.border = "1px solid #000";
        htmlCell.style.padding = "8px";
        htmlCell.style.textAlign = "left";
      });

      // Create both HTML and TSV formats
      const htmlData = tableClone.outerHTML;
      const rows = Array.from(tableClone.querySelectorAll("tr"));
      const tsvData = rows
        .map((row) => {
          const cells = Array.from(row.querySelectorAll("td, th"));
          return cells
            .map((cell) => {
              const text = cell.textContent || "";
              return text.replace(/\t/g, " ").trim();
            })
            .join("\t");
        })
        .join("\n");

      // Use modern clipboard API
      const clipboardItem = new ClipboardItem({
        "text/html": new Blob([htmlData], { type: "text/html" }),
        "text/plain": new Blob([tsvData], { type: "text/plain" }),
      });

      await navigator.clipboard.write([clipboardItem]);
      this.copyButtonText = "Copied!";

      setTimeout(() => {
        this.isCopying = false;
        this.copyButtonText = "Copy";
      }, 2000);
    } catch (error) {
      console.error("Failed to copy table:", error);
      this.copyButtonText = "Failed";

      setTimeout(() => {
        this.isCopying = false;
        this.copyButtonText = "Copy";
      }, 2000);
    }
  }

  private async _insertTable() {
    if (this.isInserting) return;

    try {
      this.isInserting = true;

      const tableElement = this.shadowRoot?.querySelector("table");
      if (!tableElement) {
        throw new Error("Table not found");
      }

      // Extract table data
      const data: string[][] = [];
      const rows = Array.from(tableElement.querySelectorAll("tr"));

      for (const row of rows) {
        const rowData: string[] = [];
        const cells = Array.from(row.querySelectorAll("td, th"));

        for (const cell of cells) {
          const cellClone = cell.cloneNode(true) as HTMLElement;
          const citationElements = cellClone.querySelectorAll(
            ".citation-number, sup[data-citation]",
          );
          citationElements.forEach((element) => element.remove());

          // For changed cells, extract only the current value (not the "Previous:" text)
          let cellText = "";
          if (cellClone.classList.contains("changed-cell")) {
            const currentValueEl = cellClone.querySelector(".current-value");
            cellText = currentValueEl?.textContent?.trim() || "";
          } else {
            cellText = cellClone.textContent?.trim() || "";
          }

          rowData.push(cellText);
        }

        data.push(rowData);
      }

      // Handle chart vs table insertion differently
      if (this.isChart) {
        const result = await this._insertChartData(data);

        if (!result.success) {
          throw new Error(result.message || "Chart update failed");
        }
      } else {
        const result = await UnifiedOfficeService.insertTable(
          data,
          true,
          this.shapeId,
          this.slideId,
          this.slideIndex,
        );

        if (!result.success) {
          throw new Error(result.message || "Table insert failed");
        }
      }

      setTimeout(() => {
        this.isInserting = false;
      }, 2000);
    } catch (error) {
      console.error("Failed to insert data:", error);

      setTimeout(() => {
        this.isInserting = false;
      }, 2000);
    }
  }

  private _shouldShowInsertButton(): boolean {
    return (
      UnifiedOfficeService.isAvailable() &&
      UnifiedOfficeService.getPlatform() === "windows-com"
    );
  }

  private _getInsertButtonText(): string {
    const hasTableInfo = this.shapeId !== undefined;
    return hasTableInfo ? "Update" : "Insert";
  }

  private _getInsertButtonTitle(): string {
    if (this.isChart) {
      return "Update chart data in PowerPoint";
    }
    const hasTableInfo = this.shapeId !== undefined;
    return hasTableInfo
      ? "Update table in PowerPoint"
      : "Insert table into PowerPoint";
  }

  private async _insertChartData(
    worksheetData: string[][],
  ): Promise<{ success: boolean; message?: string }> {
    if (!this.shapeId) {
      throw new Error("No shape ID provided for chart update");
    }

    // Use chartSeries directly (from UpdatedTagContent) in the format expected by COM
    let series = this._formatSeriesForCOM(this.chartSeries as any[]);

    // If no series provided, generate from worksheet data
    if (series.length === 0 && worksheetData.length > 1) {
      series = this._generateSeriesFromWorksheetData(worksheetData);
    }

    // Send INSERT_CHART_DATA message via UnifiedOfficeService
    const message = {
      type: "INSERT_CHART_DATA",
      data: {
        shapeId: this.shapeId,
        slideId: this.slideId,
        slideIndex: this.slideIndex,
        worksheetData: worksheetData,
        series: series,
      },
    };

    try {
      const response = await UnifiedOfficeService.updateChart(message.data);
      return {
        success: response.success || false,
        message: response.message || "Chart data updated",
      };
    } catch (error) {
      console.error("Failed to send INSERT_CHART_DATA:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private _formatSeriesForCOM(chartSeries: ChartSeries[]): Array<{
    name: string;
    values: any[];
    newFormatting?: ChartFormattingRule[];
  }> {
    if (!chartSeries || chartSeries.length === 0) {
      return [];
    }

    // Format series to match the new COM payload structure
    return chartSeries.map((apiSeries) => ({
      name: apiSeries.name,
      values: apiSeries.values || [],
      ...(apiSeries.newFormatting &&
        apiSeries.newFormatting.length > 0 && {
          newFormatting: apiSeries.newFormatting,
        }),
    }));
  }

  private _enhanceTableHtml(tableHtml: string): string {
    if (!tableHtml) return tableHtml;

    try {
      // Create a temporary container to parse the HTML
      const tempContainer = document.createElement("div");
      tempContainer.innerHTML = sanitizeHtml(tableHtml);

      const table = tempContainer.querySelector("table");
      if (!table) return sanitizeHtml(tableHtml);

      // Add modern table structure with thead/tbody
      this._modernizeTableStructure(table);

      // Process each cell for enhancements
      const cells = table.querySelectorAll("td, th");
      cells.forEach((cell, index) => {
        this._enhanceTableCell(cell as HTMLElement, index);
      });

      return tempContainer.innerHTML;
    } catch (error) {
      console.error("Error enhancing table HTML:", error);
      return tableHtml;
    }
  }

  private _modernizeTableStructure(table: HTMLTableElement): void {
    // Ensure table has proper thead/tbody structure
    let thead = table.querySelector("thead");
    let tbody = table.querySelector("tbody");

    if (!thead && !tbody) {
      // If no thead/tbody, create them and move rows appropriately
      const rows = Array.from(table.querySelectorAll("tr"));

      // First 4 rows are typically headers in financial tables
      const headerRows = rows.slice(0, 4);
      const bodyRows = rows.slice(4);

      if (headerRows.length > 0) {
        thead = document.createElement("thead");
        headerRows.forEach((row) => {
          thead!.appendChild(row);
          // Convert td to th for header cells
          const cells = row.querySelectorAll("td");
          cells.forEach((cell) => {
            const th = document.createElement("th");
            th.innerHTML = cell.innerHTML;
            Array.from(cell.attributes).forEach((attr) => {
              th.setAttribute(attr.name, attr.value);
            });
            cell.parentNode!.replaceChild(th, cell);
          });
        });
        table.appendChild(thead);
      }

      if (bodyRows.length > 0) {
        tbody = document.createElement("tbody");
        bodyRows.forEach((row) => tbody!.appendChild(row));
        table.appendChild(tbody);
      }
    }
  }

  private _enhanceTableCell(cell: HTMLElement, _cellIndex: number): void {
    const content = cell.textContent?.trim() || "";
    const isHeader = cell.tagName.toLowerCase() === "th";

    if (isHeader) {
      this._enhanceHeaderCell(cell, content);
      return;
    }

    // Calculate row and column indices from the table structure
    const row = cell.closest("tr");
    const table = cell.closest("table");
    if (!row || !table) return;

    const rows = Array.from(table.querySelectorAll("tr"));
    const rowIndex = rows.indexOf(row);
    const cells = Array.from(row.querySelectorAll("td, th"));
    const colIndex = cells.indexOf(cell);

    // Check if this cell has changes using real coordinates
    const changeInfo = this._detectCellChanges(content, rowIndex, colIndex);
    if (changeInfo) {
      this._applyCellChanges(cell, changeInfo);
    } else {
      // Apply modern styling to regular cells
      this._applyModernCellStyling(cell, content);
    }
  }

  private _enhanceHeaderCell(cell: HTMLElement, content: string): void {
    // Add section header styling for category headers
    if (content.includes("CASH FLOWS") || content.includes("ACTIVITIES")) {
      cell.classList.add("section-header");
    }
  }

  private _applyModernCellStyling(cell: HTMLElement, content: string): void {
    // Detect and style financial values without additional coloring
    const financialPatterns = [
      /\$[\d,]+/, // Dollar amounts
      /[\d,]+%/, // Percentages
      /\([\d,]+\)/, // Negative values in parentheses
    ];

    const hasFinancialValue = financialPatterns.some((pattern) =>
      pattern.test(content),
    );

    if (hasFinancialValue) {
      // Wrap financial values for clean styling
      const styledContent = escapeHtml(content).replace(
        /(\$[\d,]+|\([\d,]+\)|[\d,]+%)/g,
        '<span class="financial-value">$1</span>',
      );
      cell.innerHTML = styledContent;
    }
  }

  private _detectCellChanges(
    _content: string,
    rowIndex: number,
    colIndex: number,
  ): any {
    if (!this.tableData) return null;

    let changedCell = null;

    // Handle table data (TagChatTable)
    if ("cells" in this.tableData) {
      changedCell = this.tableData.cells.find(
        (cell: any) =>
          cell.rowIndex === rowIndex &&
          cell.colIndex === colIndex &&
          cell.oldValue !== undefined &&
          cell.oldValue !== cell.value,
      );
    }
    // Handle chart data (TagChatChart)
    else if ("excelCells" in this.tableData) {
      changedCell = this.tableData.excelCells.find(
        (cell: any) =>
          cell.rowIndex === rowIndex &&
          cell.colIndex === colIndex &&
          cell.oldValue !== undefined &&
          cell.oldValue !== cell.value,
      );
    }

    if (!changedCell || changedCell.oldValue === undefined) return null;

    return {
      currentValue: changedCell.value.toString(),
      previousValue: changedCell.oldValue.toString(),
    };
  }

  private _applyCellChanges(cell: HTMLElement, changeInfo: any): void {
    cell.classList.add("changed-cell");

    const currentValueEl = document.createElement("div");
    currentValueEl.className = "current-value";

    // Apply financial value styling to current value
    const currentValue = changeInfo.currentValue;
    if (this._isFinancialValue(currentValue)) {
      currentValueEl.innerHTML = this._styleFinancialValue(currentValue);
    } else {
      currentValueEl.textContent = currentValue;
    }

    const previousValueEl = document.createElement("div");
    previousValueEl.className = "previous-value";
    previousValueEl.textContent = `Previous: ${changeInfo.previousValue}`;

    cell.innerHTML = "";
    cell.appendChild(currentValueEl);
    cell.appendChild(previousValueEl);
  }

  private _isFinancialValue(value: string): boolean {
    const financialPatterns = [/\$[\d,]+/, /[\d,]+%/, /\([\d,]+\)/];
    return financialPatterns.some((pattern) => pattern.test(value));
  }

  private _styleFinancialValue(value: string): string {
    return `<span class="financial-value">${escapeHtml(value)}</span>`;
  }

  private _generateSeriesFromWorksheetData(
    worksheetData: string[][],
  ): Array<{ name: string; values: any[] }> {
    if (worksheetData.length < 2) {
      return [];
    }

    const headers = worksheetData[0];
    const series: Array<{ name: string; values: any[] }> = [];

    // Skip the first column (categories) and create series from remaining columns
    for (let colIndex = 1; colIndex < headers.length; colIndex++) {
      const seriesName = headers[colIndex] || `Series ${colIndex}`;
      const values: any[] = [];

      // Collect values from all data rows for this column
      for (let rowIndex = 1; rowIndex < worksheetData.length; rowIndex++) {
        const cellValue = worksheetData[rowIndex][colIndex] || "";
        // Convert to number if possible, otherwise keep as string
        const numericValue = parseFloat(cellValue);
        values.push(isNaN(numericValue) ? cellValue : numericValue);
      }

      series.push({
        name: seriesName,
        values: values,
      });
    }

    return series;
  }
}
