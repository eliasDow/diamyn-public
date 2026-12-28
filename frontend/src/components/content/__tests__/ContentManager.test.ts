import { html } from "lit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixture } from "../../../test/fixture.js";
import { apiService } from "../../../services/api-service.js";
import { showToast } from "../../ui/Toast.js";
import { powerPoint } from "../../../services/powerpoint.js";
import type { ContentManager } from "../ContentManager.js";
import "../ContentManager.js";

const store = vi.hoisted(() => ({
  state: {
    tags: [] as Array<{ id: string; name: string; fileIds?: string[] }>,
    files: [] as Array<{ id: string; name: string; size: number }>,
    userWorkspaceId: "workspace",
    selectedTab: "content",
    selectedFiles: [] as string[],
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
    unlinkFilesFromTag: vi.fn(),
    deleteMultipleFiles: vi.fn(),
    updateTag: vi.fn(),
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
vi.mock("../../ui/Toast.js", () => ({ showToast: vi.fn() }));
vi.mock("../../../services/powerpoint.js", () => ({
  powerPoint: { available: () => true, selection: vi.fn() },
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
  store.state.files = [];
  store.state.selectedFiles = [];
  store.state.userWorkspaceId = "workspace";
});

describe("Content manager", () => {
  it("loads the active workspace and displays its content counts", async () => {
    const element = await mount();
    expect(apiService.loadContentData).toHaveBeenCalledWith("workspace");
    const counts = element.shadowRoot!.querySelectorAll(".section-title");
    expect([...counts].map((item) => item.textContent?.trim())).toEqual([
      "Tags (0)",
      "Files (0)",
    ]);
  });

  it("creates a tag from the selected PowerPoint content", async () => {
    vi.mocked(powerPoint.selection).mockResolvedValue({
      slideMetadata: { slideId: 20, slideIndex: 3, title: "Results" },
      shapes: [
        {
          shapeId: 12,
          hostRevision: "snapshot",
          slideId: 20,
          slideIndex: 3,
          shapeType: "text",
          content: "Revenue grew",
        },
      ],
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
        content: [
          expect.objectContaining({ shapeId: 12, hostRevision: "snapshot" }),
        ],
      }),
    );
  });

  it("does not create a tag when selection retrieval fails", async () => {
    vi.mocked(powerPoint.selection).mockResolvedValue({
      shapes: [],
      slideMetadata: { slideId: 20, slideIndex: 3, title: "Results" },
    });
    const element = await mount();
    element.shadowRoot
      ?.querySelector<HTMLButtonElement>(".create-tag-btn")
      ?.click();
    await settle();
    expect(apiService.createTag).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(
      "Select a table, chart, or text box.",
      "info",
    );
  });

  it("requires a workspace before accessing PowerPoint", async () => {
    store.state.userWorkspaceId = "";
    const element = await mount();
    element.shadowRoot
      ?.querySelector<HTMLButtonElement>(".create-tag-btn")
      ?.click();
    await settle();
    expect(powerPoint.selection).not.toHaveBeenCalled();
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

  it("links a keyboard selection and unlinks a single source without deleting it", async () => {
    store.state.tags = [{ id: "tag", name: "Revenue", fileIds: ["old"] }];
    store.state.files = [
      { id: "old", name: "income.csv", size: 18 },
      { id: "new", name: "forecast.csv", size: 22 },
    ];
    store.state.selectedFiles = ["new"];
    const element = await mount();
    const root = element.shadowRoot!;
    const link = [...root.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Link selected",
    );
    link!.click();
    expect(apiService.linkFilesToTag).toHaveBeenCalledWith("workspace", "tag", [
      "new",
    ]);
    root.querySelector<HTMLButtonElement>(".tag-title")!.click();
    await settle();
    const modal = root.querySelector("diamyn-tag-modal")!.shadowRoot!;
    modal
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Unlink income.csv"]',
      )!
      .click();
    expect(apiService.unlinkFilesFromTag).toHaveBeenCalledWith(
      "workspace",
      "tag",
      ["old"],
    );
    expect(apiService.deleteMultipleFiles).not.toHaveBeenCalled();
  });

  it("requires confirmation before deleting a file", async () => {
    store.state.files = [{ id: "report", name: "income.csv", size: 18 }];
    const element = await mount();
    const root =
      element.shadowRoot!.querySelector("diamyn-file-list")!.shadowRoot!;
    const click = (label: string) =>
      [...root.querySelectorAll("button")]
        .find((button) => button.textContent?.trim() === label)!
        .click();
    click("Delete");
    await settle();
    click("Cancel");
    await settle();
    click("Delete");
    await settle();
    expect(apiService.deleteMultipleFiles).not.toHaveBeenCalled();
    click("Confirm delete");
    expect(apiService.deleteMultipleFiles).toHaveBeenCalledWith("workspace", [
      "report",
    ]);
  });

  it("releases its store subscription when disconnected", async () => {
    const element = await mount();
    element.remove();
    expect(store.activeSubscriptions).toBe(0);
  });
});
