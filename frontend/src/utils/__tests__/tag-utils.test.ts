import { describe, expect, it } from "vitest";
import { generateSmartTagTitle } from "../tag-utils.js";

describe("PowerPoint tag titles", () => {
  it.each([
    [[], "Slide 4"],
    [[{ shapeType: "table" }], "Slide 4 Table"],
    [[{ shapeType: "table" }, { shapeType: "table" }], "Slide 4 2 Tables"],
    [[{ shapeType: "chart" }, { shapeType: "text" }], "Slide 4 Chart and Text"],
    [
      [{ shapeType: "chart" }, { shapeType: "text" }, { shapeType: "image" }],
      "Slide 4 Chart, Text, and Image",
    ],
    [[{ shapeType: "Chart" }, { shapeType: "chart" }], "Slide 4 2 Charts"],
    [[{ type: "table" }], "Slide 4 Table"],
    [[{ isTable: true }], "Slide 4 Table"],
    [[{}], "Slide 4"],
  ])("summarizes %j", (shapes, expected) => {
    expect(
      generateSmartTagTitle({ slideMetadata: { slideIndex: 4 }, shapes }),
    ).toBe(expected);
  });
});
