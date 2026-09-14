import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "../safe-html.js";

describe("stored and model HTML", () => {
  it("removes scripts, active attributes, embeds, and unsafe URLs", () => {
    const result = sanitizeHtml(
      '<script>alert(1)</script><img src=x onerror=alert(1)><iframe src="https://example.com"></iframe><a href="javascript:alert(1)" onclick="bad()">source</a>',
    );
    const parsed = new DOMParser().parseFromString(result, "text/html");
    expect(
      parsed.querySelector("script,img,iframe,[onclick],[onerror]"),
    ).toBeNull();
    expect(parsed.querySelector("a")?.hasAttribute("href")).toBe(false);
  });

  it("preserves review tables and citation metadata", () => {
    const result = sanitizeHtml(
      '<table><tr><td class="updated-cell">120 <sup data-citation="report:3">[1]</sup></td></tr></table>',
    );
    const parsed = new DOMParser().parseFromString(result, "text/html");
    expect(parsed.querySelector("td")?.className).toBe("updated-cell");
    expect(parsed.querySelector("sup")?.getAttribute("data-citation")).toBe(
      "report:3",
    );
  });
});
