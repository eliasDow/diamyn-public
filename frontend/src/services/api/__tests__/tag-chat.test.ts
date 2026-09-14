// ABOUTME: Unit tests for TagChatApi with new response structure
// ABOUTME: Tests tag-chat API endpoints, request/response handling, and type safety

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCore } from "../core.js";
import {
  LinkedFile,
  Tag,
  TagChatApi,
  TagChatRequest,
  TagChatResponse,
} from "../tag-chat.js";

// Mock ApiCore
vi.mock("../core.js", () => ({
  ApiCore: {
    authenticatedFetch: vi.fn(),
  },
}));

describe("TagChatApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockTag: Tag = {
    id: "tag-123",
    name: "Portfolio Overview",
    content: [
      {
        shapeId: 1529,
        slideId: 362,
        slideIndex: 7,
        shapeType: "table",
        contentRows: [
          {
            rowIndex: 0,
            cells: [
              { columnIndex: 0, value: "State" },
              { columnIndex: 1, value: "ABR ($000s)" },
              { columnIndex: 2, value: "% of ABR" },
            ],
          },
          {
            rowIndex: 1,
            cells: [
              { columnIndex: 0, value: "Illinois" },
              { columnIndex: 1, value: "$43,312" },
              { columnIndex: 2, value: "14.4%" },
            ],
          },
        ],
      },
    ],
    slideMetadata: {
      slideId: 362,
      slideIndex: 7,
      title: "PORTFOLIO OVERVIEW",
    },
  };

  const mockLinkedFile: LinkedFile = {
    id: "file-456",
    name: "latest_report.pdf",
    gcsUrl: "https://storage.googleapis.com/fin-llm/user123/report.pdf",
  };

  const mockResponse: TagChatResponse = {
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
                { value: "% of ABR", citation: null, oldValue: "% of ABR" },
              ],
              [
                { value: "Illinois", citation: null, oldValue: "Illinois" },
                {
                  value: "$45,500",
                  citation: "Page 5, Line 10",
                  oldValue: "$43,312",
                },
                {
                  value: "15.2%",
                  citation: "Page 5, Line 12",
                  oldValue: "14.4%",
                },
              ],
            ],
          },
        ],
      },
    ],
    text_refinements: [
      {
        shapeId: 1530,
        slideId: 362,
        slideIndex: 7,
        originalText: "Q3 Results",
        suggestedText: "Q4 2024 Financial Results",
        reasoning: "More specific and current based on reference file data",
      },
    ],
  };

  describe("fetchTagChat", () => {
    it("should make JSON request when no file is provided", async () => {
      const request: TagChatRequest = {
        user_text: "Analyze this table data",
        tags: [mockTag],
        linked_files: [mockLinkedFile],
      };

      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(mockResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await TagChatApi.fetchTagChat(request);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        expect.any(String), // ENDPOINTS.TAG_CHAT
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_text: request.user_text,
            tags: request.tags,
            linked_files: request.linked_files,
          }),
        },
      );

      expect(result).toEqual(mockResponse);
    });

    it("should make FormData request when file is provided", async () => {
      const mockFile = new File(["test content"], "test.txt", {
        type: "text/plain",
      });
      const request: TagChatRequest = {
        user_text: "Analyze this data with file",
        tags: [mockTag],
        linked_files: [mockLinkedFile],
        file: mockFile,
      };

      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(mockResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await TagChatApi.fetchTagChat(request);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        expect.any(String), // ENDPOINTS.TAG_CHAT
        {
          method: "POST",
          body: expect.any(FormData),
        },
      );

      expect(result).toEqual(mockResponse);
    });

    it("should return error response when API returns error", async () => {
      const errorResponse: TagChatResponse = {
        error: "Invalid request parameters",
        updated_tags: [],
        text_refinements: [],
      };

      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(errorResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const request: TagChatRequest = {
        user_text: "Test request",
        tags: [],
        linked_files: [],
      };

      const result = await TagChatApi.fetchTagChat(request);

      expect(result).toEqual(errorResponse);
      expect(result.error).toBe("Invalid request parameters");
    });
  });

  describe("chatWithTags", () => {
    it("should call fetchTagChat with tags only", async () => {
      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(mockResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await TagChatApi.chatWithTags("Test message", [mockTag]);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({
            user_text: "Test message",
            tags: [mockTag],
            linked_files: [],
          }),
        }),
      );

      expect(result).toEqual(mockResponse);
    });
  });

  describe("chatWithFiles", () => {
    it("should call fetchTagChat with files only", async () => {
      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(mockResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await TagChatApi.chatWithFiles("Test message", [
        mockLinkedFile,
      ]);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({
            user_text: "Test message",
            tags: [],
            linked_files: [mockLinkedFile],
          }),
        }),
      );

      expect(result).toEqual(mockResponse);
    });
  });

  describe("chatWithFilesAndTags", () => {
    it("should call fetchTagChat with both files and tags", async () => {
      const mockFetchResponse = {
        json: vi.fn().mockResolvedValue(mockResponse),
      };

      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await TagChatApi.chatWithFilesAndTags(
        "Test message",
        [mockLinkedFile],
        [mockTag],
      );

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({
            user_text: "Test message",
            tags: [mockTag],
            linked_files: [mockLinkedFile],
          }),
        }),
      );

      expect(result).toEqual(mockResponse);
    });
  });

  describe("Response Structure Validation", () => {
    it("should handle response with updated tags containing suggestions", () => {
      const response = mockResponse;

      // Verify the structure matches the new API specification
      expect(response.updated_tags).toBeDefined();
      expect(response.text_refinements).toBeDefined();

      const updatedTag = response.updated_tags[0];
      expect(updatedTag.id).toBe("tag-123");
      expect(updatedTag.content).toBeDefined();

      const contentItem = updatedTag.content[0];
      expect(contentItem.suggestions).toBeDefined();
      expect(Array.isArray(contentItem.suggestions)).toBe(true);

      // Verify 2D array structure
      const firstRow = contentItem.suggestions[0];
      expect(Array.isArray(firstRow)).toBe(true);

      const firstCell = firstRow[0];
      expect(firstCell).toHaveProperty("value");
      expect(firstCell).toHaveProperty("citation");
      expect(firstCell).toHaveProperty("oldValue");
    });

    it("should handle response with text refinements", () => {
      const response = mockResponse;

      const refinement = response.text_refinements[0];
      expect(refinement).toHaveProperty("shapeId");
      expect(refinement).toHaveProperty("slideId");
      expect(refinement).toHaveProperty("slideIndex");
      expect(refinement).toHaveProperty("originalText");
      expect(refinement).toHaveProperty("suggestedText");
      expect(refinement).toHaveProperty("reasoning");

      expect(refinement.originalText).toBe("Q3 Results");
      expect(refinement.suggestedText).toBe("Q4 2024 Financial Results");
    });

    it("should handle empty response", () => {
      const emptyResponse: TagChatResponse = {
        updated_tags: [],
        text_refinements: [],
      };

      expect(emptyResponse.updated_tags).toHaveLength(0);
      expect(emptyResponse.text_refinements).toHaveLength(0);
      expect(emptyResponse.error).toBeUndefined();
    });
  });
});
