import { ComBridge } from "./adapters/com-bridge.js";
import type { Tag, TagContent } from "./api/tag-chat.js";

interface Selection {
  slideMetadata: NonNullable<Tag["slideMetadata"]>;
  shapes: TagContent[];
}

type Target = { slideId: number; shapeId: number; hostRevision: string };
type Edit = Target &
  (
    | { kind: "text"; text: string }
    | { kind: "table" | "chart"; values: string[][] }
  );

const commands = {
  table: "UPDATE_TABLE",
  chart: "INSERT_CHART_DATA",
  text: "UPDATE_TEXT_SHAPE",
} as const;

const bridge = new ComBridge();

export const powerPoint = {
  available: () => Boolean(window.chrome?.webview),

  presentation() {
    return bridge.request<{ name: string; fileHash: string }>(
      "GET_PRESENTATION_INFO",
    );
  },

  selection() {
    return bridge.request<Selection>("GET_SELECTED_CONTENT");
  },

  async apply({ kind, ...data }: Edit) {
    if (!data.hostRevision || data.shapeId <= 0 || data.slideId <= 0)
      throw new Error("Tag the shape again and refresh the proposal.");
    const result = await bridge.request<{ success: boolean; message?: string }>(
      commands[kind],
      data,
    );
    if (!result.success)
      throw new Error(result.message || "PowerPoint rejected the update.");
  },
};
