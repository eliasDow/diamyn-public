// ABOUTME: Unit tests for AutocompleteApi service
// ABOUTME: Tests table context processing, file uploads, and suggestion generation

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENDPOINTS } from "../../../constants.js";
import { AutocompleteApi } from "../autocomplete.js";
import { ApiCore } from "../core.js";

// Mock dependencies
vi.mock("../core.js", () => ({
  ApiCore: {
    authenticatedFetch: vi.fn(),
  },
}));

vi.mock("../../../constants.js", () => ({
  ENDPOINTS: {
    AUTOCOMPLETE: "https://api.test.com/autocomplete",
  },
}));

describe("AutocompleteApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchSuggestions", () => {
    const mockTableContext: [string, unknown][][] = [
      [
        ["header1", "value1"],
        ["header2", "value2"],
      ],
      [
        ["data1", "data1_val"],
        ["data2", "data2_val"],
      ],
    ];
    const mockUserText = "complete this table";
    const mockResponse = {
      suggestions: [
        [{ value: "suggestion1", citation: "source1" }],
        [{ value: "suggestion2", citation: "source2" }],
      ],
    };

    it("should fetch suggestions with JSON payload when no file provided", async () => {
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await AutocompleteApi.fetchSuggestions(
        mockTableContext,
        mockUserText,
      );

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            table_context: mockTableContext,
            user_text: mockUserText,
            gcs_url: null,
          }),
        },
      );
      expect(result).toEqual(mockResponse);
    });

    it("should fetch suggestions with GCS URL when provided", async () => {
      const mockGcsUrl = "https://storage.googleapis.com/file123";
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await AutocompleteApi.fetchSuggestions(
        mockTableContext,
        mockUserText,
        undefined,
        mockGcsUrl,
      );

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            table_context: mockTableContext,
            user_text: mockUserText,
            gcs_url: mockGcsUrl,
          }),
        },
      );
      expect(result).toEqual(mockResponse);
    });

    it("should fetch suggestions with FormData when file provided", async () => {
      const mockFile = new File(["test content"], "test.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await AutocompleteApi.fetchSuggestions(
        mockTableContext,
        mockUserText,
        mockFile,
      );

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        {
          method: "POST",
          body: expect.any(FormData),
        },
      );

      // Verify FormData contents
      const callArgs = vi.mocked(ApiCore.authenticatedFetch).mock.calls[0];
      const formData = callArgs[1]?.body as FormData;
      expect(formData.get("file")).toBe(mockFile);
      expect(formData.get("table_context")).toBe(
        JSON.stringify(mockTableContext),
      );
      expect(formData.get("mode")).toBe("text");
      expect(formData.get("user_text")).toBe(mockUserText);

      expect(result).toEqual(mockResponse);
    });

    it("should handle null table context", async () => {
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      await AutocompleteApi.fetchSuggestions(null, mockUserText);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        expect.objectContaining({
          body: JSON.stringify({
            table_context: "",
            user_text: mockUserText,
            gcs_url: null,
          }),
        }),
      );
    });
  });

  describe("fetchTextSuggestions", () => {
    it("should call fetchSuggestions with null table context", async () => {
      const mockUserText = "generate suggestions";
      const mockResponse = { suggestions: [] };
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result = await AutocompleteApi.fetchTextSuggestions(mockUserText);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        expect.objectContaining({
          body: JSON.stringify({
            table_context: "",
            user_text: mockUserText,
            gcs_url: null,
          }),
        }),
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe("fetchTableSuggestions", () => {
    it("should call fetchSuggestions with empty user text", async () => {
      const mockTableContext: [string, unknown][][] = [
        [
          ["col1", "val1"],
          ["col2", "val2"],
        ],
      ];
      const mockResponse = { suggestions: [] };
      const mockFetchResponse = {
        json: () => Promise.resolve(mockResponse),
      };
      vi.mocked(ApiCore.authenticatedFetch).mockResolvedValue(
        mockFetchResponse as any,
      );

      const result =
        await AutocompleteApi.fetchTableSuggestions(mockTableContext);

      expect(ApiCore.authenticatedFetch).toHaveBeenCalledWith(
        ENDPOINTS.AUTOCOMPLETE,
        expect.objectContaining({
          body: JSON.stringify({
            table_context: mockTableContext,
            user_text: "",
            gcs_url: null,
          }),
        }),
      );
      expect(result).toEqual(mockResponse);
    });
  });
});
