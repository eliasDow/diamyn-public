// ABOUTME: Table data normalization utilities for different COM response formats
// ABOUTME: Handles different table data structures from COM operations and new API formats

import { TableCell } from "../types/office.js";

export class TableDataNormalizer {
  static normalizeTableData(response: any): {
    storedData: { data: string[][]; formatting: any[][] };
    llmData: [string, any][][];
    tableInfo?: any;
  } | null {
    // Handle new SELECTED_CONTENT response format
    if (
      response.type === "SELECTED_CONTENT" &&
      response.data &&
      "shapes" in response.data
    ) {
      const tableShapes = response.data.shapes.filter(
        (shape: any) => shape.shapeType === "table",
      );

      if (tableShapes.length > 0) {
        const tableShape = tableShapes[0];
        const content = tableShape.content as TableCell[][];

        const storedData = {
          data: content.map((row: TableCell[]) =>
            row.map((cell: TableCell) => {
              if (cell.hasImage && cell.text === "") {
                return "IMAGE - DO NOT UPDATE";
              }
              return cell.text;
            }),
          ),
          formatting: content.map((row: TableCell[]) =>
            row.map((cell: TableCell) => ({
              hasImage: cell.hasImage,
            })),
          ),
        };

        const llmData = this.convertToInlineFormatting(storedData);

        return {
          storedData,
          llmData,
          tableInfo: {
            shapeId: tableShape.shapeId,
            slideId: tableShape.slideId,
            slideIndex: tableShape.slideIndex,
          },
        };
      }
    }

    // Handle DETECT_TABLES response format: {data: [{shapeId, tableIndex, data: [[cell], [cell]]}]}
    if (Array.isArray(response) && response[0]?.data) {
      const table = response[0].data;

      const storedData = {
        data: table.map((row: any[]) =>
          row.map((cell: any) => {
            if (cell.hasImage && cell.text === "") {
              return "IMAGE - DO NOT UPDATE";
            } else {
              return cell.text;
            }
          }),
        ),
        formatting: table.map((row: any[]) =>
          row.map((cell: any) => ({
            ...cell.formatting,
            height: cell.height,
            width: cell.width,
          })),
        ),
      };

      const llmData = this.convertToInlineFormatting(storedData);

      return {
        storedData,
        llmData,
        tableInfo: {
          shapeId: table.shapeId,
          tableIndex: table.tableIndex,
          position: table.position,
          size: table.size,
          rows: table.rows,
          columns: table.columns,
        },
      };
    }

    // Handle GET_SELECTED_CONTENT response format: {data: {data: [[]], formatting: [[]]}
    if (
      response.data &&
      Array.isArray(response.data.data) &&
      response.data.formatting
    ) {
      const storedData = {
        data: response.data.data,
        formatting: response.data.formatting,
      };

      const llmData = this.convertToInlineFormatting(storedData);

      return {
        storedData,
        llmData,
        tableInfo: {
          shapeId: response.data.shapeId,
          tableIndex: response.data.tableIndex,
          selectionType: response.data.selectionType,
        },
      };
    }

    // Handle array of table objects (multiple tables): [{data: {...}}, {data: {...}}]
    if (Array.isArray(response) && response[0]?.data) {
      return this.normalizeTableData([response[0]]);
    }

    return null;
  }

  static convertToInlineFormatting(tableData: {
    data: string[][];
    formatting: any[][];
  }): [string, any][][] {
    const { data, formatting } = tableData;

    return data.map((row, rowIndex) =>
      row.map((cell, colIndex) => {
        const cellFormatting = formatting?.[rowIndex]?.[colIndex] || {};
        // [cell value, cell formatting object]
        return [cell, cellFormatting];
      }),
    );
  }

  static validateTableSize(data: string[][], maxSize: number = 1000): boolean {
    if (!data || !Array.isArray(data)) return false;

    const totalCells = data.length * (data[0]?.length || 0);
    return totalCells <= maxSize;
  }

  static sanitizeTableData(data: string[][]): string[][] {
    if (!data || !Array.isArray(data)) return [];

    return data.map((row) => {
      if (!Array.isArray(row)) return [];
      return row.map((cell) => {
        if (typeof cell !== "string") return String(cell || "");
        return cell.slice(0, 10000); // Limit cell length
      });
    });
  }

  static dataToHTMLTable(data: string[][]): string {
    if (!this.validateTableSize(data)) {
      throw new Error("Table too large to convert to HTML");
    }

    const rows = data
      .map(
        (row) =>
          `<tr>${row.map((cell) => `<td>${this.escapeHtml(cell)}</td>`).join("")}</tr>`,
      )
      .join("");
    return `<table border="1">${rows}</table>`;
  }

  static dataToTSV(data: string[][]): string {
    return data.map((row) => row.join("\t")).join("\n");
  }

  private static escapeHtml(text: string): string {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }
}
