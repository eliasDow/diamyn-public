import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addFile,
  addTag,
  appStore,
  removeFile,
  removeTag,
  resetStore,
  setConversations,
  setCurrentConversation,
  setFiles,
  setLoading,
  setSelectedFiles,
  setSelectedTab,
  setTags,
  setUserWorkspaceId,
  updateFile,
  updateTag,
  type Conversation,
  type File,
  type Tag,
} from "../store.js";

describe("Workspace store", () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
  });

  describe("Core State Management", () => {
    it("should initialize with default state", () => {
      const state = appStore.get();
      expect(state.userWorkspaceId).toBeNull();
      expect(state.selectedTab).toBe("chat");
      expect(state.tags).toEqual([]);
      expect(state.files).toEqual([]);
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

    it("should set current conversation", () => {
      setCurrentConversation("conv-1", "Active Chat");
      const state = appStore.get();
      expect(state.currentConversationId).toBe("conv-1");
      expect(state.currentConversationTitle).toBe("Active Chat");
    });
  });

  it("removes a file and all its links in one state change", () => {
    const files = ["one", "two"].map((id) => ({
      id,
      name: id,
      url: "/ref/" + id,
      size: 1,
      extension: ".csv",
      created: "",
      updated: "",
    }));
    setFiles(files);
    setSelectedFiles(["one", "two"]);
    setTags(
      [["one", "two"], ["one"], ["two"]].map((fileIds, i) => ({
        id: String(i),
        name: "tag",
        label: "tag",
        fileIds,
      })),
    );
    const changed = vi.fn();
    const unsubscribe = appStore.listen(changed);
    removeFile("one");
    unsubscribe();
    expect(changed).toHaveBeenCalledOnce();
    expect(appStore.get().files).toEqual([files[1]]);
    expect(appStore.get().selectedFiles).toEqual(["two"]);
    expect(appStore.get().tags.map((tag) => tag.fileIds)).toEqual([
      ["two"],
      [],
      ["two"],
    ]);
  });

  it("clears stale selections, data and titles on a workspace switch", () => {
    setUserWorkspaceId("deck-a");
    setCurrentConversation("q1", "Q1 results");
    setSelectedFiles(["q1.csv"]);
    setUserWorkspaceId("deck-b");
    expect(appStore.get()).toMatchObject({
      userWorkspaceId: "deck-b",
      selectedFiles: [],
      currentConversationId: null,
      filesLoaded: false,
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
