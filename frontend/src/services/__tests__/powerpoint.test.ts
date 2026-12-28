import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { powerPoint } from "../powerpoint.js";

const target = { shapeId: 8, slideId: 256, hostRevision: "tagged-version" };
const values = [
  ["Quarter", "Revenue"],
  ["Q1", "120"],
];
const send = vi.fn();
const events = new EventTarget();

beforeEach(() => {
  vi.stubGlobal("chrome", {
    webview: Object.assign(events, { postMessage: send }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  send.mockReset();
});

function reply(type: string, data: unknown) {
  const [{ requestId }] = send.mock.lastCall!;
  events.dispatchEvent(
    new MessageEvent("message", { data: { requestId, type, data } }),
  );
}

describe("PowerPoint task pane contract", () => {
  it("loads the presentation identity from the response envelope", async () => {
    const info = powerPoint.presentation();
    reply("PRESENTATION_INFO", { name: "Q1.pptx", fileHash: "deck" });
    expect(await info).toEqual({ name: "Q1.pptx", fileHash: "deck" });
  });
  it("preserves the tagged revision and zero values when reading a selection", async () => {
    const selection = powerPoint.selection();
    const shape = {
      ...target,
      shapeType: "table",
      contentRows: [{ rowIndex: 0, cells: [{ columnIndex: 0, value: "0" }] }],
    };
    reply("SELECTED_CONTENT", {
      slideMetadata: { slideId: 256, slideIndex: 1, title: "Q1" },
      shapes: [shape],
    });
    expect((await selection).shapes).toEqual([shape]);
  });

  it.each([
    ["table", "UPDATE_TABLE", "TABLE_UPDATED"],
    ["chart", "INSERT_CHART_DATA", "CHART_DATA_INSERTED"],
  ] as const)(
    "sends the exact reviewed %s values and revision",
    async (kind, command, response) => {
      const pending = powerPoint.apply({ ...target, kind, values });
      expect(send).toHaveBeenCalledWith({
        requestId: expect.any(String),
        type: command,
        data: { ...target, values },
      });
      reply(response, { success: true });
      await pending;
    },
  );
  it("reports a conflict from the native host without retrying on the current slide", async () => {
    const pending = powerPoint.apply({
      ...target,
      kind: "text",
      text: "New title",
    });
    expect(send.mock.lastCall![0]).toMatchObject({
      type: "UPDATE_TEXT_SHAPE",
      data: { ...target, text: "New title" },
    });
    reply("TEXT_SHAPE_UPDATED", {
      success: false,
      message: "Refresh the tag.",
    });
    await expect(pending).rejects.toThrow("Refresh the tag.");
    expect(send).toHaveBeenCalledOnce();
  });
  it.each([{ hostRevision: "" }, { slideId: 0 }, { shapeId: -1 }])(
    "blocks a write without a complete target",
    async (invalid) => {
      await expect(
        powerPoint.apply({ ...target, ...invalid, kind: "table", values }),
      ).rejects.toThrow("Tag the shape again");
      expect(send).not.toHaveBeenCalled();
    },
  );
  it("keeps the browser in review mode without a native host", () => {
    vi.stubGlobal("chrome", undefined);
    expect(powerPoint.available()).toBe(false);
  });
});
