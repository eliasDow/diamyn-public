import { styles } from "./StreamingContainer.styles.js";
// ABOUTME: Clean streaming container inspired by Cursor/Windsurf AI assistants
// ABOUTME: Single unified display for all AI processing updates without complex tabs

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { ProgressUpdate } from "../../services/api/tag-chat.js";
import "../ui/DataLineageCard.js";
import "../ui/InlineDiff.js";
import "../ui/StreamingDisplay.js";
import type { StreamingUpdate } from "../ui/StreamingDisplay.js";

export interface StreamingState {
  isActive: boolean;
  currentStage: string | null;
  totalUpdates: number;
}

export interface TableUpdate {
  tableId: string;
  tableName: string;
  row: number;
  column: number;
  oldValue: string;
  newValue: string;
  citation?: string;
}

export interface ThoughtUpdate {
  id: string;
  timestamp: string;
  category: "analysis" | "decision" | "extraction" | "validation" | "reasoning";
  title: string;
  content: string;
  confidence?: number;
  details?: Record<string, any>;
  isStreaming?: boolean;
}

@customElement("diamyn-streaming-container")
export class StreamingContainer extends LitElement {
  @state() private streamingState: StreamingState = {
    isActive: false,
    currentStage: null,
    totalUpdates: 0,
  };

  @state() private isExpanded = false;
  @state() private isResizing = false;
  @state() private containerHeight = 300;
  @state() private streamingDisplay?: any; // Reference to StreamingDisplay component

  @property({ type: Boolean }) compactMode = true;
  @property({ type: Boolean }) autoExpand = true;
  @property({ type: Number }) maxHeight = 300;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.setupKeyboardShortcuts();
    this.style.height = `${this.containerHeight}px`;
  }

  firstUpdated() {
    // Store reference to StreamingDisplay for easier access
    this.updateComplete.then(() => {
      this.streamingDisplay = this.shadowRoot?.querySelector(
        "diamyn-streaming-display",
      );
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeKeyboardShortcuts();
  }

  private setupKeyboardShortcuts() {
    document.addEventListener("keydown", this.handleKeydown);
  }

  private removeKeyboardShortcuts() {
    document.removeEventListener("keydown", this.handleKeydown);
  }

  private handleKeydown = (e: KeyboardEvent) => {
    if (!e.altKey) return;

    switch (e.key.toLowerCase()) {
      case "a":
        e.preventDefault();
        this.expandIfNeeded();
        break;
      case "t":
        e.preventDefault();
        this.expandIfNeeded();
        break;
      case "r":
        e.preventDefault();
        this.expandIfNeeded();
        break;
      case "p":
        e.preventDefault();
        this.expandIfNeeded();
        break;
      case "escape":
        e.preventDefault();
        this.collapseAll();
        break;
    }
  };

  private expandIfNeeded() {
    if (!this.isExpanded) {
      this.isExpanded = true;
    }
  }

  private collapseAll() {
    this.isExpanded = false;
  }

  processProgressUpdate(update: ProgressUpdate) {
    // Update streaming state
    this.streamingState = {
      ...this.streamingState,
      isActive: update.stage !== "complete" && update.stage !== "error",
      currentStage: update.stage,
    };

    // Auto-expand on first update if configured
    if (this.autoExpand && !this.isExpanded && this.streamingState.isActive) {
      this.isExpanded = true;
    }

    // Route updates to appropriate components
    this.routeUpdateToComponents(update);

    this.requestUpdate();
  }

  private routeUpdateToComponents(update: ProgressUpdate) {
    // Try stored reference first, then querySelector
    let streamingDisplay =
      this.streamingDisplay ||
      (this.shadowRoot?.querySelector("diamyn-streaming-display") as any);

    if (!streamingDisplay) {
      console.warn(
        "🔄 StreamingContainer: StreamingDisplay not found! Retrying...",
      );
      // Force a render update and try again
      this.requestUpdate();
      setTimeout(() => {
        const retryDisplay = this.shadowRoot?.querySelector(
          "diamyn-streaming-display",
        ) as any;
        if (retryDisplay) {
          this.streamingDisplay = retryDisplay; // Store for future use
          this.routeToDisplay(update, retryDisplay);
        } else {
          console.error(
            "🔄 StreamingContainer: StreamingDisplay still not found after retry!",
          );
        }
      }, 100);
      return;
    }

    this.routeToDisplay(update, streamingDisplay);
  }

  private routeToDisplay(update: ProgressUpdate, streamingDisplay: any) {
    // Convert progress updates to streaming updates
    const streamingUpdate = this.convertToStreamingUpdate(update);

    // All events go directly to streaming display - backend already identifies tool calls
    streamingDisplay.addUpdate(streamingUpdate);

    this.streamingState.totalUpdates++;
  }

  // Public method to set conversation context
  setConversationId(_conversationId: string) {}

  private convertToStreamingUpdate(
    update: ProgressUpdate,
  ): Omit<StreamingUpdate, "id"> {
    const baseUpdate = {
      timestamp: update.timestamp || new Date().toISOString(),
      content: update.message || `Processing ${update.stage}...`,
      details: update.details,
    };

    // Map actual SSE stages to StreamingUpdate types
    switch (update.stage) {
      case "tool_call":
        return {
          ...baseUpdate,
          type: "tool_call" as const,
          toolId: (update as any).tool_id,
          toolName: (update as any).tool_name,
          status: (update as any).status || "running",
        };
      case "tool_update":
        return {
          ...baseUpdate,
          type: "tool_update" as const,
          toolId: (update as any).tool_id,
          status: (update as any).status || "running",
        };
      case "llm_thinking":
        return {
          ...baseUpdate,
          type: "thinking" as const,
          content:
            (update as any).content || update.message || "AI is thinking...",
        };
      case "llm_chunk":
        return {
          ...baseUpdate,
          type: "llm_message" as const,
          content: (update as any).content || update.message || "",
        };
      case "cell_update":
        return {
          ...baseUpdate,
          type: "cell_update" as const,
          details: {
            ...update.details,
            row: update.details?.row,
            column: update.details?.column,
            oldValue: update.details?.old_value,
            newValue: update.details?.new_value,
            citation: update.details?.citation,
          },
        };
      case "complete":
        return { ...baseUpdate, type: "complete" as const };
      case "error":
        return { ...baseUpdate, type: "error" as const };
      default:
        return { ...baseUpdate, type: "processing" as const };
    }
  }

  completeStreaming() {
    this.streamingState = {
      ...this.streamingState,
      isActive: false,
      currentStage: "complete",
    };

    // Complete streaming in StreamingDisplay
    const streamingDisplay = this.shadowRoot?.querySelector(
      "diamyn-streaming-display",
    ) as any;
    if (streamingDisplay) {
      streamingDisplay.completeStreaming();
    }

    this.requestUpdate();
  }

  reset() {
    this.streamingState = {
      isActive: false,
      currentStage: null,
      totalUpdates: 0,
    };

    // Clear StreamingDisplay
    const streamingDisplay = this.shadowRoot?.querySelector(
      "diamyn-streaming-display",
    ) as any;
    if (streamingDisplay) {
      streamingDisplay.clearUpdates();
    }

    this.isExpanded = false;
    this.requestUpdate();
  }

  private toggleExpanded() {
    this.isExpanded = !this.isExpanded;
  }

  private handleResizeStart = (e: MouseEvent) => {
    e.preventDefault();
    this.isResizing = true;

    const startY = e.clientY;
    const startHeight = this.containerHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!this.isResizing) return;

      // Calculate new height (drag up expands, drag down shrinks)
      const deltaY = startY - moveEvent.clientY;
      let newHeight = startHeight + deltaY;

      // Apply constraints
      newHeight = Math.max(200, Math.min(newHeight, window.innerHeight * 0.8));

      this.containerHeight = newHeight;
      this.style.height = `${newHeight}px`;
    };

    const handleMouseUp = () => {
      this.isResizing = false;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  private getStatusText(): string {
    if (!this.streamingState.isActive) {
      if (this.streamingState.totalUpdates > 0) {
        return "Processing Complete";
      }
      return "Ready";
    }

    return this.streamingState.currentStage
      ? this.streamingState.currentStage
          .replace("_", " ")
          .replace(/\b\w/g, (l) => l.toUpperCase())
      : "Processing";
  }

  render() {
    return html`
      <div class="resize-handle" @mousedown=${this.handleResizeStart}></div>
      <div class="container-header" @click=${this.toggleExpanded}>
        <div class="header-left">
          <div
            class="status-indicator ${this.streamingState.isActive
              ? "active"
              : "complete"}"
          ></div>
          <h3 class="container-title">${this.getStatusText()}</h3>
          ${this.streamingState.totalUpdates > 0
            ? html`
                <span class="update-count"
                  >${this.streamingState.totalUpdates}</span
                >
              `
            : ""}
        </div>

        <div class="header-controls">
          <div class="view-toggle">
            <span class="view-label">AI Processing</span>
          </div>
          <span class="expand-icon ${this.isExpanded ? "expanded" : ""}"
            >▼</span
          >
        </div>
      </div>

      <div class="container-content ${this.isExpanded ? "expanded" : ""}">
        <div class="content-panel">
          <diamyn-streaming-display
            .autoScroll=${true}
          ></diamyn-streaming-display>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-streaming-container": StreamingContainer;
  }
}
