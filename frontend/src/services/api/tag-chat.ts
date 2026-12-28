import { ENDPOINTS } from "../../constants.js";
import type { TextRefinement } from "../../types.js";
import { ApiCore } from "./core.js";
import { readServerEvents } from "./sse.js";

export interface TagContent {
  hostRevision?: string;
  content?: string;
  shapeId: number;
  slideId: number;
  slideIndex: number;
  shapeType: string;
  contentRows?: Array<{
    rowIndex: number;
    cells: Array<{
      columnIndex: number;
      value: string;
    }>;
  }>;
  series?: Array<{
    name: string;
    values: string[];
  }>;
  chartType?: string;
  seriesCount?: number;
}

export interface Tag {
  id: string;
  name: string;
  content: TagContent[];
  fileIds?: string[];
  slideMetadata?: {
    slideId: number;
    slideIndex: number;
    title: string;
  };
}

export interface LinkedFile {
  id: string;
  name: string;
  gcsUrl: string;
}

export interface TagChatRequest {
  presentation_id: string;
  source_mode: "search" | "inline";
  user_text: string;
  tags: Tag[];
  linked_files: LinkedFile[];
}

export interface CellSuggestion {
  value: string;
  citation: string | null;
  oldValue: string;
}

export interface UpdatedTagContent {
  shapeId: number;
  slideId: number;
  slideIndex: number;
  shapeType: string;
  suggestions: CellSuggestion[][];
}

export interface UpdatedTag {
  id: string;
  name?: string;
  content: UpdatedTagContent[];
}

export interface TagChatResponse {
  proposal_id?: string;
  revision?: string;
  questions?: string[];
  warnings?: string[];
  updated_tags: UpdatedTag[];
  text_refinements: TextRefinement[];
  error?: string;
}

export interface ProgressUpdate {
  stage:
    | "loading_sources"
    | "generating"
    | "validating"
    | "complete"
    | "error"
    | "heartbeat";
  message?: string;
  result?: TagChatResponse;
  error?: string;
  timestamp?: string;
}

export async function streamProposal(
  requestData: TagChatRequest,
  onProgress: (update: ProgressUpdate) => void,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<TagChatResponse> {
  const controller = new AbortController();
  const cancel = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) cancel();
  else options.signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () => controller.abort(new Error("Proposal timed out")),
    options.timeoutMs ?? 195_000,
  );
  try {
    const response = await ApiCore.authenticatedFetch(
      `${ENDPOINTS.TAG_CHAT}/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestData),
        signal: controller.signal,
      },
    );
    if (!response.body) throw new Error("Response body is not readable");
    for await (const event of readServerEvents(
      response.body,
      controller.signal,
    )) {
      if (
        !event ||
        typeof event !== "object" ||
        !("stage" in event) ||
        typeof event.stage !== "string"
      )
        throw new Error("Invalid progress event");
      const update = event as ProgressUpdate;
      if (update.stage === "error")
        throw new Error(update.error || "Processing failed");
      if (update.stage === "complete") {
        const result = update.result;
        if (
          !result ||
          !Array.isArray(result.updated_tags) ||
          !Array.isArray(result.text_refinements)
        ) {
          throw new Error("Invalid proposal result");
        }
        onProgress(update);
        return result;
      }
      onProgress(update);
    }
    throw new Error("Stream ended without completion");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", cancel);
  }
}
