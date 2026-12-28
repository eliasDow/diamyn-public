import { describe, expect, it } from "vitest";
import type { Tag, File as WorkspaceFile } from "../../store.js";
import { buildRequest, citationNumbers, reviewData } from "../proposal.js";

const shape = { slideId: 256, slideIndex: 1, shapeId: 7, shapeType: "table" };
function tag(id: string, fileIds: string[], shapeId: number): Tag {
  return {
    id,
    name: id,
    label: id,
    created: "",
    updated: "",
    fileIds,
    content: [{ ...shape, shapeId }],
  };
}
const tags = [tag("sales", ["income"], 7), tag("costs", [], 8)];
const requestTags = tags.map((tag) => ({ ...tag, content: tag.content! }));
const selected = tags.map(({ id, name, fileIds }) => ({
  id,
  name,
  associatedFileIds: fileIds,
  filesExpanded: false,
}));
const source: WorkspaceFile = {
  id: "income",
  name: "income.csv",
  url: "/ref/1",
  created: "",
  updated: "",
  extension: ".csv",
  size: 12,
};

describe("proposal requests", () => {
  it("shares direct uploads while keeping linked sources scoped to their tag", () => {
    const upload = {
      file: new File(["120"], "q1.csv"),
      name: "q1.csv",
      size: 3,
      gcsUrl: "/ref/2",
    };
    const request = buildRequest("deck", "Refresh", selected, [upload], tags, [
      source,
    ]);
    expect(request.presentation_id).toBe("deck");
    expect(request.tags.map((tag) => tag.fileIds)).toEqual([
      ["income", "upload-0"],
      ["upload-0"],
    ]);
    expect(request.linked_files).toHaveLength(2);
  });
  it("stops when a linked document is unavailable", () => {
    expect(() =>
      buildRequest("deck", "Refresh", selected, [], tags, []),
    ).toThrow("sales");
  });
  it("requires uploads to finish before sending", () => {
    const file = new File(["120"], "q1.csv");
    expect(() =>
      buildRequest(
        "deck",
        "Refresh",
        selected,
        [{ file, name: file.name, size: file.size }],
        tags,
        [source],
      ),
    ).toThrow("q1.csv");
  });
});

describe("proposal review", () => {
  it("numbers citations once across tables and charts and counts only changes", () => {
    const changes = [
      { value: "0", oldValue: "0", citation: null },
      { value: "120", oldValue: "100", citation: "income.csv B2" },
    ];
    const data = reviewData(
      {
        updated_tags: [
          {
            id: "sales",
            content: [
              { ...shape, suggestions: [changes] },
              {
                ...shape,
                shapeId: 8,
                shapeType: "chart",
                suggestions: [
                  changes,
                  [changes[0], { ...changes[1], citation: "q1.csv C2" }],
                ],
              },
            ],
          },
        ],
        text_refinements: [],
        questions: ["Which period?"],
        warnings: ["Check units."],
      },
      requestTags,
    );
    expect(data.summary).toBe(
      "3 proposed changes.\n\nWhich period?\n\nCheck units.",
    );
    expect([...citationNumbers(data)]).toEqual([
      ["income.csv B2", 1],
      ["q1.csv C2", 2],
    ]);
  });
  it("does not offer a write for an unchanged table", () => {
    const data = reviewData(
      {
        updated_tags: [
          {
            id: "sales",
            content: [
              {
                ...shape,
                suggestions: [[{ value: "0", oldValue: "0", citation: null }]],
              },
            ],
          },
        ],
        text_refinements: [],
      },
      requestTags,
    );
    expect(data.tables).toHaveLength(0);
    expect(data.summary).toBe("No changes proposed.");
  });
});
