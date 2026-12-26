import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CacheManager } from "../cache.js";
import { appStore, clearCache, resetStore } from "../index.js";

// Mock API modules
vi.mock("../../api/files.js", () => ({
  fetchFiles: vi.fn(),
}));

vi.mock("../../api/tags.js", () => ({
  fetchTags: vi.fn(),
}));

vi.mock("../../api/conversations.js", () => ({
  ConversationsApi: {
    getConversations: vi.fn(),
  },
}));

function workspaceFile(id: string, name: string) {
  const date = "2025-01-01T00:00:00Z";
  return {
    id,
    name,
    size: 1024,
    extension: ".pdf",
    url: "/sources/references/" + id,
    created: date,
    updated: date,
  };
}
describe("CacheManager", () => {
  beforeEach(() => {
    resetStore();
    clearCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe("fetchWithCache", () => {
    it("should fetch and cache data on first call", async () => {
      const mockFetchFn = vi.fn().mockResolvedValue({ data: "test" });

      const result = await CacheManager.fetchWithCache("test-key", mockFetchFn);

      expect(result).toEqual({ data: "test" });
      expect(mockFetchFn).toHaveBeenCalledOnce();
    });

    it("should return cached data on subsequent calls", async () => {
      const mockFetchFn = vi.fn().mockResolvedValue({ data: "test" });

      // First call
      await CacheManager.fetchWithCache("test-key", mockFetchFn);

      // Second call should use cache
      const result = await CacheManager.fetchWithCache("test-key", mockFetchFn);

      expect(result).toEqual({ data: "test" });
      expect(mockFetchFn).toHaveBeenCalledOnce(); // Should not call again
    });

    it("should force refresh when requested", async () => {
      const mockFetchFn = vi
        .fn()
        .mockResolvedValueOnce({ data: "original" })
        .mockResolvedValueOnce({ data: "updated" });

      // First call
      await CacheManager.fetchWithCache("test-key", mockFetchFn);

      // Force refresh
      const result = await CacheManager.fetchWithCache(
        "test-key",
        mockFetchFn,
        true,
      );

      expect(result).toEqual({ data: "updated" });
      expect(mockFetchFn).toHaveBeenCalledTimes(2);
    });

    it("should handle fetch errors", async () => {
      const mockFetchFn = vi.fn().mockRejectedValue(new Error("API Error"));

      await expect(
        CacheManager.fetchWithCache("test-key", mockFetchFn),
      ).rejects.toThrow("API Error");
    });
  });

  describe("Data Fetching Methods", () => {
    it("should fetch files", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      const mockFiles = [workspaceFile("file-1", "test.pdf")];
      vi.mocked(fetchFiles).mockResolvedValue(mockFiles);

      const result = await CacheManager.getFiles("workspace-1");

      expect(result).toEqual(mockFiles);
      expect(fetchFiles).toHaveBeenCalledWith("workspace-1");
    });

    it("should fetch tags", async () => {
      const { fetchTags } = await import("../../api/tags.js");
      const mockTags = [{ id: "tag-1", name: "test-tag" }];
      vi.mocked(fetchTags).mockResolvedValue(mockTags);

      const result = await CacheManager.getTags("workspace-1");

      expect(result).toEqual(mockTags);
      expect(fetchTags).toHaveBeenCalledWith("workspace-1");
    });

    it("should fetch conversations", async () => {
      const { ConversationsApi } = await import("../../api/conversations.js");
      const mockResponse = {
        conversations: [
          {
            id: "conv-1",
            title: "Test",
            createdAt: "2023-01-01",
            userId: "user-1",
          },
        ],
      };
      vi.mocked(ConversationsApi.getConversations).mockResolvedValue(
        mockResponse,
      );

      const result = await CacheManager.getConversations(20);

      expect(result).toEqual(mockResponse);
      expect(ConversationsApi.getConversations).toHaveBeenCalledWith(20);
    });
  });

  describe("Cache Invalidation", () => {
    it.each([
      ["files:workspace-1", () => CacheManager.invalidateFiles("workspace-1")],
      ["tags:workspace-1", () => CacheManager.invalidateTags("workspace-1")],
      ["conversations:50", () => CacheManager.invalidateConversations()],
    ] as const)(
      "refreshes %s while retaining unrelated entries",
      async (key, invalidate) => {
        const fetch = vi
          .fn()
          .mockResolvedValueOnce("old")
          .mockResolvedValueOnce("new");
        const unrelated = vi.fn().mockResolvedValue("retained");
        await CacheManager.fetchWithCache(key, fetch);
        await CacheManager.fetchWithCache("unrelated:1", unrelated);
        invalidate();
        expect(await CacheManager.fetchWithCache(key, fetch)).toBe("new");
        expect(
          await CacheManager.fetchWithCache("unrelated:1", unrelated),
        ).toBe("retained");
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(unrelated).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe("Optimistic Updates", () => {
    it("should add tag optimistically and update state", async () => {
      const { fetchTags } = await import("../../api/tags.js");
      const mockTags = [{ id: "tag-real", name: "real-tag" }];
      vi.mocked(fetchTags).mockResolvedValue(mockTags);

      const tagData = { name: "optimistic-tag", label: "Optimistic Tag" };

      await CacheManager.addTagOptimistically("workspace-1", tagData);

      // Should update state with real data
      expect(appStore.get().tags).toEqual(mockTags);
    });

    it("should handle optimistic tag update errors", async () => {
      const { fetchTags } = await import("../../api/tags.js");
      vi.mocked(fetchTags).mockRejectedValue(new Error("API Error"));

      const tagData = { name: "failing-tag", label: "Failing Tag" };

      await expect(
        CacheManager.addTagOptimistically("workspace-1", tagData),
      ).rejects.toThrow("API Error");
    });

    it("should add file optimistically and update state", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      const mockFiles = [workspaceFile("file-real", "real-file.pdf")];
      vi.mocked(fetchFiles).mockResolvedValue(mockFiles);

      const fileData = { name: "optimistic-file.pdf", size: 1024 };

      await CacheManager.addFileOptimistically("workspace-1", fileData);

      // Should update state with real data
      expect(appStore.get().files).toEqual(mockFiles);
    });

    it("should handle optimistic file update errors", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      vi.mocked(fetchFiles).mockRejectedValue(new Error("API Error"));

      const fileData = { name: "failing-file.pdf", size: 1024 };

      await expect(
        CacheManager.addFileOptimistically("workspace-1", fileData),
      ).rejects.toThrow("API Error");
    });
  });

  describe("Data Preloading", () => {
    it("should preload content data successfully", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      const { fetchTags } = await import("../../api/tags.js");

      const mockFiles = [workspaceFile("file-1", "test.pdf")];
      const mockTags = [{ id: "tag-1", name: "test-tag" }];

      vi.mocked(fetchFiles).mockResolvedValue(mockFiles);
      vi.mocked(fetchTags).mockResolvedValue(mockTags);

      await CacheManager.preloadContentData("workspace-1");

      const state = appStore.get();
      expect(state.files).toEqual(mockFiles);
      expect(state.tags).toEqual(mockTags);
    });

    it("should handle partial failures during preloading", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      const { fetchTags } = await import("../../api/tags.js");

      const mockFiles = [workspaceFile("file-1", "test.pdf")];

      vi.mocked(fetchFiles).mockResolvedValue(mockFiles);
      vi.mocked(fetchTags).mockRejectedValue(new Error("Tags API Error"));

      // Should not throw, but handle gracefully
      await CacheManager.preloadContentData("workspace-1");

      const state = appStore.get();
      expect(state.files).toEqual(mockFiles);
      expect(state.tags).toEqual([]); // Should remain empty due to error
    });

    it("should skip preloading for empty workspace ID", async () => {
      const { fetchFiles } = await import("../../api/files.js");
      const { fetchTags } = await import("../../api/tags.js");

      await CacheManager.preloadContentData("");

      expect(fetchFiles).not.toHaveBeenCalled();
      expect(fetchTags).not.toHaveBeenCalled();
    });
  });
});
