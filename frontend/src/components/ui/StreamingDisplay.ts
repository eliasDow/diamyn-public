import { styles } from "./StreamingDisplay.styles.js";
// ABOUTME: Clean streaming display component inspired by Cursor/Windsurf AI assistants
// ABOUTME: Single continuous scroll view for all AI processing updates

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";

export interface ToolCall {
  id: string;
  name: string;
  status: "running" | "complete" | "error";
  timestamp: string;
  message: string;
  details?: {
    progress?: number;
    totalItems?: number;
    processedItems?: number;
    currentItem?: string;
  };
}

export interface StreamingEvent {
  id: string;
  timestamp: string;
  stage: string;
  message: string;
  details?: any;
}

export interface StreamingUpdate {
  id: string;
  timestamp: string;
  type:
    | "thinking"
    | "processing"
    | "cell_update"
    | "progress"
    | "complete"
    | "error"
    | "tool_call"
    | "tool_update"
    | "llm_message";
  content: string;
  toolId?: string; // For tool updates
  toolName?: string; // For new tool calls
  status?: "running" | "complete" | "error";
  details?: {
    progress?: number;
    row?: number;
    column?: number;
    oldValue?: string;
    newValue?: string;
    citation?: string;
    totalItems?: number;
    processedItems?: number;
    currentItem?: string;
  };
}

@customElement("diamyn-streaming-display")
export class StreamingDisplay extends LitElement {
  @state() private toolCalls: Map<string, ToolCall> = new Map();
  @state() private recentEvents: StreamingEvent[] = [];
  @state() private llmMessage = "";
  @state() private isStreaming = false;
  @state() private activeTab: "summary" | "stream" = "summary";
  @state() private isThinkingExpanded = false;
  @state() private isContainerScrolled = false;
  @property({ type: Boolean }) autoScroll = true;
  @property({ type: Array }) events: any[] = [];
  @property({ type: Boolean }) isActive = false;

  private processedEventCount = 0;

  static styles = styles;

  // Watch for events property changes and process them
  updated(changedProperties: Map<string, any>) {
    if (changedProperties.has("events")) {
      this.processEvents();
    }
    if (changedProperties.has("isActive")) {
      this.isStreaming = this.isActive;
    }
    if (changedProperties.has("llmMessage")) {
      // Auto-scroll thinking content when new message arrives
      this.scrollThinkingToBottom();
    }
    if (changedProperties.has("toolCalls")) {
      // Auto-scroll container when tool calls update
      this.scrollStreamingContainerToBottom();
    }
  }

  firstUpdated() {
    // Add fade-in animation after first render
    requestAnimationFrame(() => {
      this.classList.add("fade-in");
    });

    // Setup scroll listener for visual feedback
    this.setupScrollListener();
  }

  private setupScrollListener() {
    // Add scroll detection to show visual feedback when scrolled
    requestAnimationFrame(() => {
      const container = this.shadowRoot?.querySelector(".streaming-container");
      if (container) {
        container.addEventListener("scroll", () => {
          this.isContainerScrolled = container.scrollTop > 10;
        });
      }
    });
  }

  private notifyContentChange() {
    // Dispatch event to notify parent that content has changed
    this.dispatchEvent(
      new CustomEvent("content-added", {
        bubbles: true,
        composed: true,
        detail: {
          component: "streaming-display",
          timestamp: Date.now(),
        },
      }),
    );
  }

  private processEvents() {
    // Process only new events incrementally
    const newEventsToProcess = this.events.slice(this.processedEventCount);

    if (newEventsToProcess.length === 0) {
      return; // No new events to process
    }

    // Process only new events
    for (const event of newEventsToProcess) {
      this.addUpdate(event);
    }

    // Update processed count
    this.processedEventCount = this.events.length;
  }

  addUpdate(update: Omit<StreamingUpdate, "id">) {
    const newUpdate: StreamingUpdate = {
      ...update,
      id: `update-${Date.now()}-${Math.random()}`,
    };

    // Handle different update types
    if (newUpdate.type === "tool_call" && newUpdate.toolId) {
      // New tool call - create or update in map
      const toolCall: ToolCall = {
        id: newUpdate.toolId,
        name: newUpdate.toolName || "Tool",
        status: newUpdate.status || "running",
        timestamp: newUpdate.timestamp,
        message: newUpdate.content,
        details: newUpdate.details,
      };

      this.toolCalls.set(newUpdate.toolId, toolCall);
      this.scrollStreamingContainerToBottom();
    } else if (newUpdate.type === "tool_update" && newUpdate.toolId) {
      // Update existing tool call
      const existingTool = this.toolCalls.get(newUpdate.toolId);
      if (existingTool) {
        const updatedTool: ToolCall = {
          ...existingTool,
          status: newUpdate.status || existingTool.status,
          message: newUpdate.content || existingTool.message,
          details: { ...existingTool.details, ...newUpdate.details },
        };
        this.toolCalls.set(newUpdate.toolId, updatedTool);
        this.scrollStreamingContainerToBottom();
      }
    } else if (newUpdate.type === "thinking") {
      // Update thinking content
      this.llmMessage = newUpdate.content;
      this.scrollThinkingToBottom();
    } else if (newUpdate.type === "llm_message") {
      // Update final LLM message
      this.llmMessage += "\n" + newUpdate.content;
      this.scrollThinkingToBottom();
    }

    // Add to event stream for the Stream tab
    const event: StreamingEvent = {
      id: newUpdate.id,
      timestamp: newUpdate.timestamp,
      stage: newUpdate.type,
      message: newUpdate.content,
      details: newUpdate.details,
    };

    this.recentEvents = [...this.recentEvents.slice(-2), event]; // Keep last 3 events
    this.isStreaming = true;

    // Notify parent of content change for scrolling

    // Use multiple timing strategies to ensure scroll happens
    this.notifyContentChange();
    requestAnimationFrame(() => {
      this.notifyContentChange();
    });
    setTimeout(() => {
      this.notifyContentChange();
    }, 50);
  }

  updateToolCall(toolId: string, updates: Partial<ToolCall>) {
    const existingTool = this.toolCalls.get(toolId);
    if (existingTool) {
      const updatedTool = { ...existingTool, ...updates };
      this.toolCalls.set(toolId, updatedTool);
    }
  }

  completeStreaming() {
    this.isStreaming = false;
  }

  clearUpdates() {
    this.toolCalls.clear();
    this.recentEvents = [];
    this.llmMessage = "";
    this.isStreaming = false;
    this.processedEventCount = 0;
  }

  // Public method for external scroll triggering
  scrollToLatest() {
    this.notifyContentChange();
    this.scrollStreamingContainerToBottom();
  }

  private renderToolCall(toolCall: ToolCall) {
    return html`
      <div class="tool-call ${toolCall.status}">
        <div class="tool-header">
          ${toolCall.status === "running"
            ? html`<div class="tool-spinner"></div>`
            : toolCall.status === "complete"
              ? html`<span style="color: var(--green-500)">✓</span>`
              : html`<span style="color: var(--red-500)">✗</span>`}
          <span class="tool-name">${toolCall.name}</span>
          <span class="tool-status ${toolCall.status}">${toolCall.status}</span>
        </div>

        <div class="update-content">${toolCall.message}</div>

        ${toolCall.details?.processedItems !== undefined &&
        toolCall.details?.totalItems !== undefined
          ? html`
              <div class="tool-progress">
                ${toolCall.details.processedItems} /
                ${toolCall.details.totalItems} items processed
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    style="width: ${(toolCall.details.processedItems /
                      toolCall.details.totalItems) *
                    100}%"
                  ></div>
                </div>
              </div>
            `
          : ""}
        ${toolCall.details?.progress !== undefined
          ? html`
              <div class="tool-progress">
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    style="width: ${toolCall.details.progress}%"
                  ></div>
                </div>
              </div>
            `
          : ""}
      </div>
    `;
  }

  private switchTab(tab: "summary" | "stream") {
    this.activeTab = tab;
    // Let user control scroll position after tab switch
  }

  private toggleThinkingExpanded() {
    this.isThinkingExpanded = !this.isThinkingExpanded;
    if (this.isThinkingExpanded) {
      // Scroll to bottom when expanding
      setTimeout(() => this.scrollThinkingToBottom(), 50);
    }
  }

  private scrollThinkingToBottom() {
    // Scroll the thinking content to show the most recent text
    requestAnimationFrame(() => {
      const thinkingContent =
        this.shadowRoot?.querySelector(".thinking-content");
      if (thinkingContent) {
        thinkingContent.scrollTop = thinkingContent.scrollHeight;
      }
    });
  }

  private scrollStreamingContainerToBottom() {
    // Auto-scroll the main streaming container to show latest updates
    if (!this.autoScroll) return;

    requestAnimationFrame(() => {
      const streamingContainer = this.shadowRoot?.querySelector(
        ".streaming-container",
      );
      if (streamingContainer) {
        // Smooth scroll to bottom
        streamingContainer.scrollTo({
          top: streamingContainer.scrollHeight,
          behavior: "smooth",
        });
      }
    });
  }

  private renderSummaryTab() {
    const hasContent = this.toolCalls.size > 0 || this.llmMessage;

    if (!hasContent) {
      return html`
        <div
          class="streaming-container ${this.isContainerScrolled
            ? "scrolled"
            : ""}"
        >
          <div class="empty-state">
            <div class="empty-icon">🤖</div>
            <p>AI processing will appear here...</p>
          </div>
        </div>
      `;
    }

    return html`
      <div
        class="streaming-container ${this.isContainerScrolled
          ? "scrolled"
          : ""}"
      >
        ${this.llmMessage
          ? html`
              <div class="thinking-section">
                <div
                  class="thinking-header"
                  @click=${this.toggleThinkingExpanded}
                >
                  <div class="thinking-header-left">
                    <div
                      class="thinking-icon ${this.isStreaming ? "active" : ""}"
                    >
                      🧠
                    </div>
                    <h3 class="thinking-title">AI Reasoning</h3>
                  </div>
                  <span
                    class="thinking-expand ${this.isThinkingExpanded
                      ? "expanded"
                      : ""}"
                  >
                    ▼
                  </span>
                </div>
                <div
                  class="thinking-content ${this.isThinkingExpanded
                    ? "expanded"
                    : ""}"
                >
                  <div class="thinking-text">
                    ${this.llmMessage
                      .split("\n")
                      .map((line) => html`<div>${line || "\u00A0"}</div>`)}
                  </div>
                </div>
              </div>
            `
          : ""}
        ${repeat(
          Array.from(this.toolCalls.values()),
          (toolCall) => toolCall.id,
          (toolCall) => this.renderToolCall(toolCall),
        )}
      </div>
    `;
  }

  private renderStreamTab() {
    if (this.recentEvents.length === 0) {
      return html`
        <div
          class="streaming-container ${this.isContainerScrolled
            ? "scrolled"
            : ""}"
        >
          <div class="empty-state">
            <div class="empty-icon">📡</div>
            <p>Event stream will appear here...</p>
          </div>
        </div>
      `;
    }

    return html`
      <div
        class="streaming-container ${this.isContainerScrolled
          ? "scrolled"
          : ""}"
      >
        <div class="event-stream">
          ${repeat(
            this.recentEvents,
            (event) => event.id,
            (event) => html`
              <div class="event-item">
                <span class="event-timestamp"
                  >[${this.formatTimestamp(event.timestamp)}]</span
                >
                <span class="event-stage">${event.stage}</span>
                <div>${event.message}</div>
                ${event.details
                  ? html`
                      <div
                        style="font-size: 10px; opacity: 0.7; margin-top: 4px;"
                      >
                        ${JSON.stringify(event.details, null, 2)}
                      </div>
                    `
                  : ""}
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }

  private formatTimestamp(timestamp: string): string {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return timestamp;
    }
  }

  render() {
    return html`
      <div class="tab-header">
        <button
          class="tab-btn ${this.activeTab === "summary" ? "active" : ""}"
          @click=${() => this.switchTab("summary")}
        >
          Summary
        </button>
        <button
          class="tab-btn ${this.activeTab === "stream" ? "active" : ""}"
          @click=${() => this.switchTab("stream")}
        >
          Stream
        </button>
      </div>

      ${this.isStreaming
        ? html`
            <div class="status-indicator">
              <div class="streaming-dot"></div>
              <span>AI processing...</span>
            </div>
          `
        : ""}

      <div class="tab-content">
        ${this.activeTab === "summary"
          ? this.renderSummaryTab()
          : this.renderStreamTab()}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-streaming-display": StreamingDisplay;
  }
}
