// ABOUTME: Unit tests for MessageService renderTable method with TagChatResponse
// ABOUTME: Tests table rendering functionality for tag-chat API responses

import { beforeEach, describe, expect, it } from "vitest";
import type { TagChatResponse } from "../../api/tag-chat.js";
import { MessageService } from "../MessageService.js";

describe("MessageService renderTable with TagChatResponse", () => {
  let messageService: MessageService;

  beforeEach(() => {
    messageService = MessageService.getInstance();
  });

  it("should render TagChatResponse with table suggestions", () => {
    const tagChatResponse: TagChatResponse = {
      updated_tags: [
        {
          id: "tag-123",
          content: [
            {
              shapeId: 1529,
              slideId: 362,
              slideIndex: 7,
              shapeType: "table",
              suggestions: [
                [
                  { value: "State", citation: null, oldValue: "State" },
                  {
                    value: "ABR ($000s)",
                    citation: null,
                    oldValue: "ABR ($000s)",
                  },
                ],
                [
                  { value: "Illinois", citation: null, oldValue: "Illinois" },
                  {
                    value: "$45,500",
                    citation: "Page 5, Line 10",
                    oldValue: "$43,312",
                  },
                ],
              ],
            },
          ],
        },
      ],
      text_refinements: [],
    };

    const result = messageService.renderTagChatContent(tagChatResponse);

    // The new implementation renders tables directly without slide metadata
    expect(result.html).toContain('<table class="suggestion-table">');
    expect(result.html).toContain("State");
    expect(result.html).toContain("Illinois");
    expect(result.html).toContain("$45,500");
    expect(result.html).toContain("[1]");
    expect(result.citations).toBeTruthy();
    expect(result.citations?.get("Page 5, Line 10")).toBe(1);
  });

  it("should handle TagChatResponse with no table suggestions", () => {
    const tagChatResponse: TagChatResponse = {
      updated_tags: [],
      text_refinements: [],
    };

    const result = messageService.renderTagChatContent(tagChatResponse);

    expect(result.html).toBe("<p>No updates available</p>");
    expect(result.citations).toBeNull();
  });

  it("should render multiple tables with proper headers", () => {
    const tagChatResponse: TagChatResponse = {
      updated_tags: [
        {
          id: "tag-123",
          content: [
            {
              shapeId: 1529,
              slideId: 362,
              slideIndex: 7,
              shapeType: "table",
              suggestions: [
                [
                  {
                    value: "Table 1 Data",
                    citation: null,
                    oldValue: "Table 1 Data",
                  },
                ],
              ],
            },
            {
              shapeId: 1530,
              slideId: 363,
              slideIndex: 8,
              shapeType: "chart",
              suggestions: [
                [
                  {
                    value: "Chart Data",
                    citation: "Source A",
                    oldValue: "Chart Data",
                  },
                ],
              ],
            },
          ],
        },
      ],
      text_refinements: [],
    };

    const result = messageService.renderTagChatContent(tagChatResponse);

    // The new implementation renders both table and chart content using unified table structure
    expect(result.html).toContain('<table class="suggestion-table">');
    // Charts now render as tables, not as separate chart containers
    expect(result.html).toContain("Chart Data");
    expect(result.citations?.get("Source A")).toBe(1);
  });

  it("should highlight updated cells", () => {
    const tagChatResponse: TagChatResponse = {
      updated_tags: [
        {
          id: "tag-123",
          content: [
            {
              shapeId: 1529,
              slideId: 362,
              slideIndex: 7,
              shapeType: "table",
              suggestions: [
                [
                  {
                    value: "Updated Value",
                    citation: "Source",
                    oldValue: "Old Value",
                  },
                  {
                    value: "Same Value",
                    citation: null,
                    oldValue: "Same Value",
                  },
                ],
              ],
            },
          ],
        },
      ],
      text_refinements: [],
    };

    const result = messageService.renderTagChatContent(tagChatResponse);

    expect(result.html).toContain('class="updated-cell"');
    expect(result.html).toContain("Updated Value");
  });
});
