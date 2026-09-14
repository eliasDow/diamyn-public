// ABOUTME: Unit tests for the enhanced nanostores-based state management system
// ABOUTME: Tests core store functionality, persistence, caching, and action patterns

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addChatMessage,
  addConversation,
  addFile,
  addTag,
  appStore,
  clearCache,
  clearChatMessages,
  getApiCache,
  invalidateApiCache,
  isApiCacheValid,
  removeConversation,
  removeFile,
  removeTag,
  resetStore,
  setApiCache,
  setChatMessages,
  setConversations,
  setCurrentConversation,
  setFiles,
  setLoading,
  setSelectedFiles,
  setSelectedTab,
  setTags,
  setUserWorkspaceId,
  updateConversation,
  updateFile,
  updateTag,
  type ChatMessage,
  type Conversation,
  type File,
  type Tag,
} from "../index.js";

// Mock StorageService
vi.mock("../../storage.js", () => ({
  StorageService: {
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
  },
}));

describe("Enhanced Store", () => {
  beforeEach(() => {
    resetStore();
    clearCache();
    vi.clearAllMocks();
  });

  describe("Core State Management", () => {
    it("should initialize with default state", () => {
      const state = appStore.get();
      expect(state.userWorkspaceId).toBeNull();
      expect(state.selectedTab).toBe("chat");
      expect(state.tags).toEqual([]);
      expect(state.files).toEqual([]);
      expect(state.chatMessages).toEqual([]);
      expect(state.conversations).toEqual([]);
      expect(state.currentConversationId).toBeNull();
      expect(state.currentConversationTitle).toBe("New Conversation");
      expect(state.isLoading).toBe(false);
      expect(state.selectedFiles).toEqual([]);
    });

    it("should update userWorkspaceId", () => {
      setUserWorkspaceId("workspace-123");
      expect(appStore.get().userWorkspaceId).toBe("workspace-123");
    });

    it("should update selectedTab", () => {
      setSelectedTab("content");
      expect(appStore.get().selectedTab).toBe("content");
    });

    it("should update loading state", () => {
      setLoading(true);
      expect(appStore.get().isLoading).toBe(true);
    });

    it("should update selected files", () => {
      const fileIds = ["file1", "file2"];
      setSelectedFiles(fileIds);
      expect(appStore.get().selectedFiles).toEqual(fileIds);
    });
  });

  describe("Tag Management", () => {
    const mockTag: Tag = {
      id: "tag-1",
      name: "test-tag",
      label: "Test Tag",
      color: "#ff0000",
      fileIds: ["file-1"],
      created: "2023-01-01",
      updated: "2023-01-01",
    };

    it("should set tags", () => {
      setTags([mockTag]);
      expect(appStore.get().tags).toEqual([mockTag]);
    });

    it("should add tag", () => {
      addTag(mockTag);
      expect(appStore.get().tags).toEqual([mockTag]);
    });

    it("should update tag", () => {
      addTag(mockTag);
      updateTag("tag-1", { label: "Updated Tag" });

      const updatedTag = appStore.get().tags[0];
      expect(updatedTag.label).toBe("Updated Tag");
      expect(updatedTag.id).toBe("tag-1");
    });

    it("should remove tag", () => {
      addTag(mockTag);
      removeTag("tag-1");
      expect(appStore.get().tags).toEqual([]);
    });

    it("should not update non-existent tag", () => {
      updateTag("non-existent", { label: "Updated" });
      expect(appStore.get().tags).toEqual([]);
    });
  });

  describe("File Management", () => {
    const mockFile: File = {
      id: "file-1",
      name: "test.pdf",
      url: "https://example.com/test.pdf",
      extension: "pdf",
      size: 1024,
      created: "2023-01-01",
      updated: "2023-01-01",
    };

    it("should set files", () => {
      setFiles([mockFile]);
      expect(appStore.get().files).toEqual([mockFile]);
    });

    it("should add file", () => {
      addFile(mockFile);
      expect(appStore.get().files).toEqual([mockFile]);
    });

    it("should update file", () => {
      addFile(mockFile);
      updateFile("file-1", { name: "updated.pdf" });

      const updatedFile = appStore.get().files[0];
      expect(updatedFile.name).toBe("updated.pdf");
      expect(updatedFile.id).toBe("file-1");
    });

    it("should remove file", () => {
      addFile(mockFile);
      removeFile("file-1");
      expect(appStore.get().files).toEqual([]);
    });
  });

  describe("Chat Management", () => {
    const mockMessage: ChatMessage = {
      id: "msg-1",
      role: "user",
      content: {
        text: "Hello world",
      },
      timestamp: "2023-01-01T00:00:00Z",
    };

    it("should set chat messages", () => {
      setChatMessages([mockMessage]);
      expect(appStore.get().chatMessages).toEqual([mockMessage]);
    });

    it("should add chat message", () => {
      addChatMessage(mockMessage);
      expect(appStore.get().chatMessages).toEqual([mockMessage]);
    });

    it("should clear chat messages", () => {
      addChatMessage(mockMessage);
      clearChatMessages();
      expect(appStore.get().chatMessages).toEqual([]);
    });
  });

  describe("Conversation Management", () => {
    const mockConversation: Conversation = {
      id: "conv-1",
      title: "Test Conversation",
      created: "2023-01-01",
      updated: "2023-01-01",
      createdAt: "2023-01-01",
      userId: "user-1",
    };

    it("should set conversations", () => {
      setConversations([mockConversation]);
      expect(appStore.get().conversations).toEqual([mockConversation]);
    });

    it("should add conversation", () => {
      addConversation(mockConversation);
      expect(appStore.get().conversations).toEqual([mockConversation]);
    });

    it("should update conversation", () => {
      addConversation(mockConversation);
      updateConversation("conv-1", { title: "Updated Title" });

      const updated = appStore.get().conversations[0];
      expect(updated.title).toBe("Updated Title");
    });

    it("should remove conversation", () => {
      addConversation(mockConversation);
      removeConversation("conv-1");
      expect(appStore.get().conversations).toEqual([]);
    });

    it("should set current conversation", () => {
      setCurrentConversation("conv-1", "Active Chat");
      const state = appStore.get();
      expect(state.currentConversationId).toBe("conv-1");
      expect(state.currentConversationTitle).toBe("Active Chat");
    });
  });

  describe("API Cache Management", () => {
    it("should set and get cache", () => {
      const testData = { result: "test" };
      setApiCache("test-key", testData);

      const cached = getApiCache("test-key");
      expect(cached).toEqual(testData);
    });

    it("should return null for non-existent cache", () => {
      const cached = getApiCache("non-existent");
      expect(cached).toBeNull();
    });

    it("should validate cache freshness", () => {
      setApiCache("fresh-key", { data: "fresh" });
      expect(isApiCacheValid("fresh-key")).toBe(true);
      expect(isApiCacheValid("non-existent")).toBe(false);
    });

    it("should invalidate cache", () => {
      setApiCache("test-key", { data: "test" });
      invalidateApiCache("test-key");

      const cached = getApiCache("test-key");
      expect(cached).toBeNull();
    });

    it("should expire old cache", async () => {
      // Set cache timeout to 1ms for testing
      const state = appStore.get();
      appStore.setKey("cache", {
        ...state.cache,
        cacheTimeout: 1,
      });

      setApiCache("expire-key", { data: "expires" });

      // Wait for expiration
      await new Promise((resolve) => setTimeout(resolve, 10));

      const cached = getApiCache("expire-key");
      expect(cached).toBeNull();
    });

    it("should clear all cache", () => {
      setApiCache("key1", { data: "test1" });
      setApiCache("key2", { data: "test2" });

      clearCache();

      expect(getApiCache("key1")).toBeNull();
      expect(getApiCache("key2")).toBeNull();
    });
  });

  describe("Store Reset", () => {
    it("should reset store to initial state", () => {
      // Modify state
      setUserWorkspaceId("test-workspace");
      setSelectedTab("content");
      addTag({
        id: "tag-1",
        name: "test",
        label: "Test",
        fileIds: [],
        created: "2023-01-01",
        updated: "2023-01-01",
      });

      // Reset
      resetStore();

      // Verify reset
      const state = appStore.get();
      expect(state.userWorkspaceId).toBeNull();
      expect(state.selectedTab).toBe("chat");
      expect(state.tags).toEqual([]);
    });
  });

  describe("State Subscriptions", () => {
    it("should notify subscribers of state changes", () => {
      const mockCallback = vi.fn();
      const unsubscribe = appStore.subscribe(mockCallback);

      setUserWorkspaceId("test-workspace");

      expect(mockCallback).toHaveBeenCalled();
      unsubscribe();
    });

    it("should handle multiple subscribers", () => {
      const callback1 = vi.fn();
      const callback2 = vi.fn();

      const unsub1 = appStore.subscribe(callback1);
      const unsub2 = appStore.subscribe(callback2);

      setLoading(true);

      expect(callback1).toHaveBeenCalled();
      expect(callback2).toHaveBeenCalled();

      unsub1();
      unsub2();
    });
  });
});
