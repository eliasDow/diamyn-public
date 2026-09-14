/** Model and document content is always text; only this module emits table markup. */
export interface DisplayCell {
  rowIndex: number;
  colIndex: number;
  value: string | number;
  oldValue?: string | number;
  citation?: string | null;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!,
  );
}

export function renderTable(
  cells: readonly DisplayCell[],
  rows: number,
  columns: number,
  citations: Map<string, number>,
): string {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 0 ||
    columns < 0 ||
    rows * columns > 10000
  ) {
    throw new Error("Invalid table dimensions");
  }
  const byPosition = new Map(
    cells.map((cell) => [`${cell.rowIndex}:${cell.colIndex}`, cell]),
  );
  const body = Array.from({ length: rows }, (_, row) => {
    const renderedCells = Array.from({ length: columns }, (_, column) => {
      const cell = byPosition.get(`${row}:${column}`);
      let content = escapeHtml(cell?.value);
      if (cell?.citation) {
        if (!citations.has(cell.citation))
          citations.set(cell.citation, citations.size + 1);
        content += ` <sup data-citation="${escapeHtml(cell.citation)}">[${citations.get(cell.citation)}]</sup>`;
      }
      const changed =
        cell?.oldValue !== undefined &&
        String(cell.oldValue) !== String(cell.value);
      return `<td${changed ? ' class="updated-cell"' : ""}>${content}</td>`;
    }).join("");
    return `<tr>${renderedCells}</tr>`;
  }).join("");
  return `<table class="suggestion-table">${body}</table>`;
}
