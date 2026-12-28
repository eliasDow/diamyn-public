import { html } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appStore,
  resetStore,
  removeFile,
  setFiles,
  setTags,
  setUserWorkspaceId,
} from "../../services/store.js";
import { fixture } from "../../test/fixture.js";
import type { ChatInterface } from "./ChatInterface.js";
import type { TableWithActions } from "./TableWithActions.js";
import "./ChatInterface.js";

const office = vi.hoisted(() => ({
  available: () => true,
  apply: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../services/powerpoint.js", () => ({
  powerPoint: office,
}));
vi.mock("../../config/firebase.js", () => ({
  auth: { currentUser: { getIdToken: async () => "test-token" } },
}));

const shape = {
  hostRevision: "table-before",
  shapeId: 7,
  slideId: 256,
  slideIndex: 2,
  shapeType: "table",
};
const tag = {
  id: "revenue",
  name: "Revenue",
  label: "Q1",
  created: "2025",
  updated: "2025",
  fileIds: [],
  content: [
    {
      ...shape,
      contentRows: [{ rowIndex: 0, cells: [{ columnIndex: 0, value: "100" }] }],
    },
  ],
};
const proposal = {
  updated_tags: [
    {
      id: tag.id,
      content: [
        {
          ...shape,
          suggestions: [
            [{ value: "$1,200", oldValue: "100", citation: "income.csv · B2" }],
          ],
        },
      ],
    },
  ],
  text_refinements: [],
};
const calls: string[] = [];
let chat: ChatInterface;
let input: Element;
let events: unknown[];
const saved: { role: string; content: { text: string } }[] = [];

beforeEach(async () => {
  vi.clearAllMocks();
  calls.length = saved.length = 0;
  events = [{ stage: "complete", result: proposal }];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(path);
    switch (path) {
      case "/conversations":
        return Response.json({ id: "one", title: "Q1 results" });
      case "/userWorkspaces/deck/conversations/add":
        return Response.json({ success: true });
      case "/conversations/one/messages":
        saved.push(JSON.parse(String(options.body)));
        return Response.json({});
      case "/tag-chat/stream":
        expect(JSON.parse(String(options.body))).toMatchObject({
          presentation_id: "deck",
          source_mode: "search",
        });
        return new Response(
          events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
        );
      case "/generate-upload-url": {
        const { filename } = JSON.parse(String(options.body));
        return Response.json({
          upload_url: "http://localhost/put/" + filename,
          gcs_url: "/ref/" + filename,
          content_type: "text/csv",
        });
      }
      case "/userWorkspaces/deck/files":
        return Response.json({
          ...JSON.parse(String(options.body)),
          id: JSON.parse(String(options.body)).name,
        });
      default:
        if (path.startsWith("/put/"))
          return new Response(null, { status: 204 });
        throw new Error(`Unexpected request to ${path}`);
    }
  });
  setUserWorkspaceId("deck");
  setTags([tag]);
  setFiles([]);
  chat = await fixture<ChatInterface>(
    html`<diamyn-chat-interface></diamyn-chat-interface>`,
  );
  input = chat.renderRoot.querySelector("diamyn-input-with-tag-pills")!;
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetStore();
  sessionStorage.clear();
});

function send() {
  input.dispatchEvent(
    new CustomEvent("input-change", { detail: { value: "Update revenue" } }),
  );
  input.dispatchEvent(new CustomEvent("attach-tag", { detail: tag }));
  input.dispatchEvent(new CustomEvent("send-message"));
}

describe("reviewing a proposal", () => {
  it("offers every matching tag when a search returns more than six results", async () => {
    setTags(
      Array.from({ length: 8 }, (_, index) => ({
        ...tag,
        id: String(index),
        name: `Report ${index}`,
      })),
    );
    const buttons = () =>
      input.shadowRoot!.querySelectorAll<HTMLButtonElement>(
        ".available-tag-pill",
      );
    await vi.waitFor(() => expect(buttons()).toHaveLength(6));
    const search =
      input.shadowRoot!.querySelector<HTMLInputElement>(".tag-search-input")!;
    search.value = "  repORT ";
    search.dispatchEvent(new Event("input"));
    await vi.waitFor(() => expect(buttons()).toHaveLength(8));
    buttons()[7].click();
    await vi.waitFor(() => expect(buttons()).toHaveLength(7));
    expect(
      input.shadowRoot!.querySelector(".attached-tag-name")?.textContent,
    ).toContain("Report 7");
  });
  it("keeps the source and original visible but applies only the new value to the tagged slide", async () => {
    send();
    await vi.waitFor(() => expect(saved).toHaveLength(2));
    expect(saved.map((message) => message.role)).toEqual(["user", "assistant"]);
    const messages = chat.renderRoot.querySelector(
      "diamyn-chat-messages",
    )!.shadowRoot!;
    const table = messages.querySelector<TableWithActions>(
      "diamyn-table-with-actions",
    )!;
    table.renderRoot.querySelector<HTMLButtonElement>(".table-header")!.click();
    await table.updateComplete;
    expect(
      table.renderRoot.querySelector(".previous-value")?.textContent?.trim(),
    ).toBe("100");
    expect(table.renderRoot.querySelector("sup")?.title).toBe(
      "income.csv · B2",
    );
    expect(office.apply).not.toHaveBeenCalled();
    table.renderRoot
      .querySelector<HTMLButtonElement>(".insert-button")!
      .click();
    expect(office.apply).toHaveBeenCalledWith({
      kind: "table",
      values: [["$1,200"]],
      shapeId: 7,
      slideId: 256,
      hostRevision: "table-before",
    });
  });

  it("uses the original slide and shape for both chart and text updates", async () => {
    setTags([
      {
        ...tag,
        content: [
          {
            ...tag.content[0],
            shapeType: "chart",
            hostRevision: "chart-before",
          },
          {
            shapeId: 8,
            slideId: 263,
            slideIndex: 4,
            shapeType: "text",
            content: "Results for Q1",
            hostRevision: "text-before",
          },
        ],
      },
    ]);
    const cell = (value: string, oldValue = value) => ({
      value,
      oldValue,
      citation: null,
    });
    events = [
      {
        stage: "complete",
        result: {
          updated_tags: [
            {
              id: tag.id,
              content: [
                {
                  ...shape,
                  shapeType: "chart",
                  suggestions: [
                    [cell("Quarter"), cell("Revenue")],
                    [cell("Q1"), cell("120", "100")],
                  ],
                },
              ],
            },
          ],
          text_refinements: [
            {
              slideId: 263,
              slideIndex: 4,
              shapeId: 8,
              originalText: "Results for Q1",
              suggestedText: "Q1 results",
              reasoning: "slide 263, shape 8",
            },
          ],
        },
      },
    ];
    send();
    await vi.waitFor(() => expect(saved).toHaveLength(2));
    const messages = chat.renderRoot.querySelector(
      "diamyn-chat-messages",
    )!.shadowRoot!;
    const chart = messages.querySelector<TableWithActions>(
      "diamyn-table-with-actions",
    )!;
    chart.renderRoot.querySelector<HTMLButtonElement>(".table-header")!.click();
    await chart.updateComplete;
    chart.renderRoot
      .querySelector<HTMLButtonElement>(".insert-button")!
      .click();
    expect(office.apply).toHaveBeenCalledWith({
      slideId: 256,
      kind: "chart",
      hostRevision: "chart-before",
      shapeId: 7,
      values: [
        ["Quarter", "Revenue"],
        ["Q1", "120"],
      ],
    });
    const text = messages.querySelector("diamyn-text-diff")!.shadowRoot!;
    expect(text.textContent).toContain("slide 263, shape 8");
    text.querySelector<HTMLButtonElement>(".insert-btn")!.click();
    expect(office.apply).toHaveBeenCalledWith({
      kind: "text",
      shapeId: 8,
      slideId: 263,
      hostRevision: "text-before",
      text: "Q1 results",
    });
    expect(office.apply).toHaveBeenCalledTimes(2);
  });

  it("retries only proposal generation when the first stream fails", async () => {
    events = [{ stage: "error", error: "Try again" }];
    send();
    const retry = await vi.waitFor(() => {
      const button = chat.renderRoot.querySelector<HTMLButtonElement>(
        '[role="alert"] button',
      );
      expect(button).toBeTruthy();
      return button!;
    });
    events = [{ stage: "complete", result: proposal }];
    retry.click();
    await vi.waitFor(() => expect(saved).toHaveLength(2));
    expect(saved.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(calls.filter((path) => path === "/tag-chat/stream")).toHaveLength(2);
  });

  it("keeps both attachments when a batch finishes uploading", async () => {
    const files = ["a.csv", "b.csv"].map((name) => new File(["120"], name));
    const uploads = chat.renderRoot.querySelector("diamyn-file-upload")!;
    uploads.dispatchEvent(
      new CustomEvent("files-changed", {
        detail: {
          files: files.map((file) => ({
            file,
            name: file.name,
            size: file.size,
          })),
        },
      }),
    );
    await vi.waitFor(() => expect(appStore.get().files).toHaveLength(2));
    expect(appStore.get().files.map((file) => file.url)).toEqual([
      "/ref/a.csv",
      "/ref/b.csv",
    ]);
    expect(uploads.shadowRoot!.textContent).not.toContain("Uploading");
    removeFile("a.csv");
    await chat.updateComplete;
    expect(uploads.shadowRoot!.textContent).not.toContain("a.csv");
    expect(uploads.shadowRoot!.textContent).toContain("b.csv");
    expect(sessionStorage.getItem("diamyn-deck-current-files")).not.toContain(
      "/ref/a.csv",
    );
  });
});
