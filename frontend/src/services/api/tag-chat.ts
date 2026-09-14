// ABOUTME: Tag chat API service for tag-based conversations and content queries
// ABOUTME: Handles tag context processing, linked files, and chat responses

import { ENDPOINTS } from "../../constants.js";
import type { TextRefinement } from "../../types.js";
import { ApiCore } from "./core.js";
import { readServerEvents } from "./sse.js";

export interface TagContent {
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
  // Chart-specific data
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
  slideMetadata: {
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
  user_text: string;
  tags: Tag[];
  linked_files: LinkedFile[];
  file?: File;
  action?: "add" | "update" | "add-and-update" | "replace";
}

export interface CellSuggestion {
  value: string;
  citation: string | null;
  oldValue: string;
}

export interface ChartFormattingRule {
  formatting: string;
  valuesIndex: number;
}

export interface ChartSeries {
  name: string;
  values: string[];
  citation?: string;
  newFormatting?: ChartFormattingRule[];
}

export interface UpdatedTagContent {
  shapeId: number;
  slideId: number;
  slideIndex: number;
  shapeType: string;
  suggestions: CellSuggestion[][];
  // Chart-specific response data
  series?: ChartSeries[];
  // Error handling
  error?: string;
  error_details?: Record<string, any>;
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
    | "starting"
    | "initialization"
    | "mapping"
    | "discovery"
    | "validation"
    | "complete"
    | "error"
    | "heartbeat"
    | "tool_call"
    | "tool_update"
    | "llm_thinking"
    | "llm_chunk"
    | "cell_update";
  message?: string;
  details?: any;
  result?: TagChatResponse;
  error?: string;
  timestamp?: string;
}

export class TagChatApi {
  /**
   * Fetch chat response based on tags and linked files with progress updates
   */
  static async fetchTagChatWithProgress(
    requestData: TagChatRequest,
    onProgress: (update: ProgressUpdate) => void,
    options: { signal?: AbortSignal; timeoutMs?: number } = {},
  ): Promise<TagChatResponse> {
    // Prepare request body
    let body: FormData | string;
    let headers: HeadersInit = {};

    if (requestData.file) {
      // Use FormData for file uploads
      const formData = new FormData();
      formData.append("file", requestData.file);
      formData.append("user_text", requestData.user_text);
      formData.append("tags", JSON.stringify(requestData.tags));
      formData.append("linked_files", JSON.stringify(requestData.linked_files));
      if (requestData.action) {
        formData.append("action", requestData.action);
      }
      body = formData;
    } else {
      // Use JSON for non-file requests
      headers["Content-Type"] = "application/json";
      headers["ngrok-skip-browser-warning"] = "true";
      body = JSON.stringify({
        user_text: requestData.user_text,
        tags: requestData.tags,
        linked_files: requestData.linked_files,
        ...(requestData.action && { action: requestData.action }),
      });
    }

    const controller = new AbortController();
    const cancel = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) cancel();
    else options.signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(
      () => controller.abort(new Error("Proposal timed out")),
      options.timeoutMs ?? 180_000,
    );
    try {
      const response = await ApiCore.authenticatedFetch(
        `${ENDPOINTS.TAG_CHAT}/stream`,
        {
          method: "POST",
          headers,
          body,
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

  /**
   * Fetch chat response based on tags and linked files (original non-streaming version)
   */
  static async fetchTagChat(
    requestData: TagChatRequest,
  ): Promise<TagChatResponse> {
    if (!requestData.file) {
      // JSON request (preferred approach)
      const response = await ApiCore.authenticatedFetch(ENDPOINTS.TAG_CHAT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_text: requestData.user_text,
          tags: requestData.tags,
          linked_files: requestData.linked_files,
        }),
      });

      // Handle 422 status code for no updates found
      if (!response.ok && response.status === 422) {
        const errorData = await response.json();
        // Return the error response as a valid TagChatResponse with error field
        return {
          updated_tags: [],
          text_refinements: [],
          error:
            errorData.error || "No updates could be found in the source data",
        };
      }

      return response.json();
    } else {
      // FormData for file upload (fallback)
      const formData = new FormData();
      formData.append("file", requestData.file);
      formData.append("user_text", requestData.user_text);
      formData.append("tags", JSON.stringify(requestData.tags));
      formData.append("linked_files", JSON.stringify(requestData.linked_files));

      const response = await ApiCore.authenticatedFetch(ENDPOINTS.TAG_CHAT, {
        method: "POST",
        body: formData,
      });

      // Handle 422 status code for no updates found (file upload case)
      if (!response.ok && response.status === 422) {
        const errorData = await response.json();
        // Return the error response as a valid TagChatResponse with error field
        return {
          updated_tags: [],
          text_refinements: [],
          error:
            errorData.error || "No updates could be found in the source data",
        };
      }

      return response.json();
    }
  }

  /**
   * Chat with tags only (no linked files)
   */
  static async chatWithTags(
    userText: string,
    tags: Tag[],
    file?: File,
  ): Promise<TagChatResponse> {
    return this.fetchTagChat({
      user_text: userText,
      tags,
      linked_files: [],
      file,
    });
  }

  /**
   * Chat with linked files only (no tags)
   */
  static async chatWithFiles(
    userText: string,
    linkedFiles: LinkedFile[],
    file?: File,
  ): Promise<TagChatResponse> {
    return this.fetchTagChat({
      user_text: userText,
      tags: [],
      linked_files: linkedFiles,
      file,
    });
  }

  /**
   * Chat with linked files and tags
   */
  static async chatWithFilesAndTags(
    userText: string,
    linkedFiles: LinkedFile[],
    tags: Tag[],
    file?: File,
  ): Promise<TagChatResponse> {
    return this.fetchTagChat({
      user_text: userText,
      tags: tags,
      linked_files: linkedFiles,
      file,
    });
  }
}
