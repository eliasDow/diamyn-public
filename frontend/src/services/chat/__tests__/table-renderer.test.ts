import { describe, expect, it } from "vitest";
import { renderTable } from "../table-renderer.js";

describe("untrusted table rendering", () => {
  it("renders model output as text, including values and citation attributes", () => {
    const citations = new Map<string, number>();
    const attack = '"><img src=x onerror=alert(1)>';
    const html = renderTable(
      [{ rowIndex: 0, colIndex: 0, value: attack, citation: attack }],
      1,
      1,
      citations,
    );
    const document = new DOMParser().parseFromString(html, "text/html");
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("td")?.textContent).toContain(attack);
    expect(document.querySelector("sup")?.getAttribute("data-citation")).toBe(
      attack,
    );
    expect(citations.get(attack)).toBe(1);
  });

  it("preserves zero values and highlights only actual changes", () => {
    const html = renderTable(
      [
        { rowIndex: 0, colIndex: 0, value: 0, oldValue: 0 },
        { rowIndex: 0, colIndex: 1, value: 1, oldValue: 0 },
      ],
      1,
      2,
      new Map(),
    );
    const cells = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelectorAll("td");
    expect(cells[0].textContent).toBe("0");
    expect(cells[0].classList.contains("updated-cell")).toBe(false);
    expect(cells[1].classList.contains("updated-cell")).toBe(true);
  });

  it("keeps citation numbering stable across tables and fills missing cells", () => {
    const citations = new Map([["First source", 1]]);
    const html = renderTable(
      [{ rowIndex: 1, colIndex: 1, value: "100", citation: "Second source" }],
      2,
      2,
      citations,
    );
    expect(citations.get("Second source")).toBe(2);
    expect(
      new DOMParser().parseFromString(html, "text/html").querySelectorAll("td"),
    ).toHaveLength(4);
  });

  it.each([
    [1, 10001],
    [-1, 2],
    [Infinity, 1],
    [1.5, 2],
  ])("rejects invalid dimensions %i × %i", (rows, cols) => {
    expect(() => renderTable([], rows, cols, new Map())).toThrow(
      "Invalid table",
    );
  });
});
