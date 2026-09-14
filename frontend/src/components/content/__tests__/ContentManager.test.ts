import { html } from "lit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixture } from "../../../test/fixture.js";
import { apiService } from "../../../services/api-service.js";
import { UnifiedOfficeService } from "../../../services/unified-office-service.js";
import type { ContentManager } from "../ContentManager.js";
import "../ContentManager.js";

const store = vi.hoisted(() => ({
  state: {
    tags: [] as Array<{ id: string; name: string }>,
    files: [],
    userWorkspaceId: "workspace",
    selectedTab: "content",
    selectedFiles: [],
    isLoading: false,
  },
  unsubscribe: vi.fn(),
  activeSubscriptions: 0,
}));
vi.mock("../../../services/api-service.js", () => ({
  apiService: {
    loadContentData: vi.fn(),
    createTag: vi.fn(),
    linkFilesToTag: vi.fn(),
  },
}));
vi.mock("../../../services/store.js", () => ({
  appStore: {
    get: () => store.state,
    subscribe: (callback: (state: typeof store.state) => void) => {
      callback(store.state);
      store.activeSubscriptions++;
      return () => {
        store.activeSubscriptions--;
        store.unsubscribe();
      };
    },
  },
}));
vi.mock("../../../services/unified-office-service.js", () => ({
  UnifiedOfficeService: { getSelectedContent: vi.fn() },
}));

async function mount() {
  return fixture<ContentManager>(
    html`<diamyn-content-manager></diamyn-content-manager>`,
  );
}
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  vi.clearAllMocks();
  store.state.tags = [];
  store.state.userWorkspaceId = "workspace";
});

describe("Content manager", () => {
  it("loads the active workspace and displays its content counts", async () => {
    const element = await mount();
    expect(apiService.loadContentData).toHaveBeenCalledWith("workspace");
    expect(element.shadowRoot?.textContent).toContain("0 tags");
    expect(element.shadowRoot?.textContent).toContain("0 files");
  });

  it("creates a tag from the selected PowerPoint content", async () => {
    vi.mocked(UnifiedOfficeService.getSelectedContent).mockResolvedValue({
      type: "SELECTED_CONTENT",
      data: {
        slideMetadata: { slideId: 20, slideIndex: 3, title: "Results" },
        shapes: [
          {
            shapeId: 12,
            slideId: 20,
            slideIndex: 3,
            shapeType: "text",
            content: "Revenue grew",
          },
        ],
      },
    });
    const element = await mount();
    element.shadowRoot
      ?.querySelector<HTMLButtonElement>(".create-tag-btn")
      ?.click();
    await settle();
    expect(apiService.createTag).toHaveBeenCalledWith(
      "workspace",
      expect.objectContaining({
        name: "Slide 3 Text",
        content: [expect.objectContaining({ shapeId: 12 })],
      }),
    );
  });

  it("does not create a tag when selection retrieval fails", async () => {
    vi.mocked(UnifiedOfficeService.getSelectedContent).mockResolvedValue({
      type: "SELECTED_CONTENT",
      data: { success: false, message: "No selection" },
    });
    const element = await mount();
    const toast = vi.fn();
    element.addEventListener("show-toast", toast);
    element.shadowRoot
      ?.querySelector<HTMLButtonElement>(".create-tag-btn")
      ?.click();
    await settle();
    expect(apiService.createTag).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ type: "info" }),
      }),
    );
  });

  it("requires a workspace before accessing PowerPoint", async () => {
    store.state.userWorkspaceId = "";
    const element = await mount();
    element.shadowRoot
      ?.querySelector<HTMLButtonElement>(".create-tag-btn")
      ?.click();
    await settle();
    expect(UnifiedOfficeService.getSelectedContent).not.toHaveBeenCalled();
    expect(apiService.createTag).not.toHaveBeenCalled();
  });

  it("links dragged file IDs to the selected tag", async () => {
    store.state.tags = [{ id: "tag1", name: "Revenue" }];
    const element = await mount();
    const data = new DataTransfer();
    data.setData("application/x-file-ids", "file1,file2");
    element.shadowRoot?.querySelector(".tag-card")?.dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    expect(apiService.linkFilesToTag).toHaveBeenCalledWith(
      "workspace",
      "tag1",
      ["file1", "file2"],
    );
  });

  it("shows and clears the drop target state", async () => {
    store.state.tags = [{ id: "tag1", name: "Revenue" }];
    const element = await mount();
    const card = element.shadowRoot?.querySelector(".tag-card");
    card?.dispatchEvent(
      new DragEvent("dragover", { bubbles: true, cancelable: true }),
    );
    expect(card?.classList.contains("drag-over")).toBe(true);
    card?.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    expect(card?.classList.contains("drag-over")).toBe(false);
  });

  it("releases its store subscription when disconnected", async () => {
    const element = await mount();
    element.remove();
    expect(store.activeSubscriptions).toBe(0);
  });
});
