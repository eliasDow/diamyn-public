import { styles } from "./ThinkingPanel.styles.js";
// ABOUTME: Expandable thinking panel component showing AI reasoning steps and decision process
// ABOUTME: Displays LLM thought process with streaming updates and collapsible sections

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export interface ThoughtStep {
  id: string;
  timestamp: string;
  category: "analysis" | "decision" | "extraction" | "validation" | "reasoning";
  title: string;
  content: string;
  confidence?: number;
  details?: Record<string, any>;
  isStreaming?: boolean;
}

@customElement("diamyn-thinking-panel")
export class ThinkingPanel extends LitElement {
  @state() private thoughts: ThoughtStep[] = [];
  @state() private isExpanded = false;
  @state() private currentStreamingId: string | null = null;

  @property({ type: Boolean }) autoExpand = true;
  @property({ type: Number }) maxThoughts = 50;
  @property({ type: Boolean }) showConfidence = true;

  static styles = styles;

  addThought(thought: ThoughtStep) {
    // If this is a streaming update to an existing thought
    if (thought.isStreaming && this.currentStreamingId) {
      const existingIndex = this.thoughts.findIndex(
        (t) => t.id === this.currentStreamingId,
      );
      if (existingIndex >= 0) {
        this.thoughts[existingIndex] = {
          ...this.thoughts[existingIndex],
          ...thought,
        };
        this.requestUpdate();
        return;
      }
    }

    // Add new thought
    this.thoughts = [...this.thoughts, thought];

    // Set as current streaming if applicable
    if (thought.isStreaming) {
      this.currentStreamingId = thought.id;
    }

    // Auto-expand if configured
    if (this.autoExpand && !this.isExpanded) {
      this.isExpanded = true;
    }

    // Limit thoughts to prevent memory issues
    if (this.thoughts.length > this.maxThoughts) {
      this.thoughts = this.thoughts.slice(-this.maxThoughts);
    }

    // Auto-scroll to bottom when expanded
    if (this.isExpanded) {
      this.updateComplete.then(() => {
        const container = this.shadowRoot?.querySelector(".panel-content");
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      });
    }
  }

  completeStreaming() {
    if (this.currentStreamingId) {
      const thought = this.thoughts.find(
        (t) => t.id === this.currentStreamingId,
      );
      if (thought) {
        thought.isStreaming = false;
      }
      this.currentStreamingId = null;
      this.requestUpdate();
    }
  }

  clearThoughts() {
    this.thoughts = [];
    this.currentStreamingId = null;
  }

  private toggleExpanded() {
    this.isExpanded = !this.isExpanded;
  }

  private getCategoryIcon(category: string): string {
    const icons: Record<string, string> = {
      analysis: "🔍",
      decision: "🎯",
      extraction: "📊",
      validation: "✅",
      reasoning: "🧠",
    };
    return icons[category] || "💭";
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
      return "";
    }
  }

  private getConfidenceColor(confidence: number): string {
    if (confidence >= 0.8) return "var(--green-500)";
    if (confidence >= 0.6) return "var(--yellow-500)";
    return "var(--red-500)";
  }

  render() {
    const hasActiveThinking = this.thoughts.some((t) => t.isStreaming);

    return html`
      <div class="panel-header" @click=${this.toggleExpanded}>
        <div class="header-left">
          <div class="thinking-icon ${hasActiveThinking ? "active" : ""}">
            🧠
          </div>
          <h3 class="panel-title">AI Reasoning</h3>
          ${this.thoughts.length > 0
            ? html` <span class="thought-count">${this.thoughts.length}</span> `
            : ""}
        </div>
        <div class="header-right">
          ${this.thoughts.length > 0
            ? html`
                <button
                  class="clear-button"
                  @click=${(e: Event) => {
                    e.stopPropagation();
                    this.clearThoughts();
                  }}
                >
                  Clear
                </button>
              `
            : ""}
          <span class="expand-icon ${this.isExpanded ? "expanded" : ""}"
            >▼</span
          >
        </div>
      </div>

      <div class="panel-content ${this.isExpanded ? "expanded" : ""}">
        <div class="thoughts-container">
          ${this.thoughts.length === 0
            ? html`
                <div class="empty-state">
                  <div class="empty-icon">💭</div>
                  <p>AI reasoning will appear here...</p>
                </div>
              `
            : html`
                ${this.thoughts.map(
                  (thought) => html`
                    <div class="thought-item">
                      <div
                        class="thought-indicator ${thought.category} ${thought.isStreaming
                          ? "streaming"
                          : ""}"
                      >
                        ${this.getCategoryIcon(thought.category)}
                      </div>
                      <div class="thought-content">
                        <div class="thought-header">
                          <h4 class="thought-title">
                            ${thought.title}
                            ${thought.isStreaming
                              ? html`<span class="streaming-indicator">▊</span>`
                              : ""}
                          </h4>
                          <span class="thought-timestamp">
                            ${this.formatTimestamp(thought.timestamp)}
                          </span>
                          ${this.showConfidence &&
                          thought.confidence !== undefined
                            ? html`
                                <div class="confidence-meter">
                                  <div class="confidence-bar">
                                    <div
                                      class="confidence-fill"
                                      style="width: ${thought.confidence *
                                      100}%; background: ${this.getConfidenceColor(
                                        thought.confidence,
                                      )}"
                                    ></div>
                                  </div>
                                  <span class="confidence-text"
                                    >${Math.round(
                                      thought.confidence * 100,
                                    )}%</span
                                  >
                                </div>
                              `
                            : ""}
                        </div>
                        <p class="thought-text">${thought.content}</p>
                        ${thought.details &&
                        Object.keys(thought.details).length > 0
                          ? html`
                              <div class="thought-details">
                                ${Object.entries(thought.details).map(
                                  ([key, value]) => html`
                                    <div class="detail-item">
                                      <span class="detail-key">${key}:</span>
                                      <span>${JSON.stringify(value)}</span>
                                    </div>
                                  `,
                                )}
                              </div>
                            `
                          : ""}
                      </div>
                    </div>
                  `,
                )}
              `}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-thinking-panel": ThinkingPanel;
  }
}
