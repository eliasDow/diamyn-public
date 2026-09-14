import { styles } from "./ActivityFeed.styles.js";
// ABOUTME: Real-time activity feed component showing AI processing steps and thought process
// ABOUTME: Displays streaming updates with nested operations and visual feedback

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export interface ActivityUpdate {
  stage:
    | "thinking"
    | "processing"
    | "cell_update"
    | "cell_processing"
    | "validation_chunk"
    | "complete"
    | "error"
    | string;
  message: string;
  timestamp: string;
  details?: {
    processed?: number;
    total?: number;
    progress?: number;
    current_shape?: {
      type: string;
      id: string | number;
      slide: string | number;
    };
    row?: number;
    column?: number;
    old_value?: string;
    new_value?: string;
    citation?: string;
    chunk_id?: number;
    updates_found?: number;
  };
}

@customElement("diamyn-activity-feed")
export class ActivityFeed extends LitElement {
  @state() private activities: ActivityUpdate[] = [];
  @state() private needsScrollOnVisible = false;

  @property({ type: Boolean }) showTimestamps = true;
  @property({ type: Number }) maxItems = 100;

  static styles = styles;

  addActivity(activity: ActivityUpdate) {
    this.activities = [...this.activities, activity];

    // Auto-scroll to bottom with improved reliability
    this.scrollToBottom();

    // Limit activities to prevent memory issues
    if (this.activities.length > this.maxItems) {
      this.activities = this.activities.slice(-this.maxItems);
    }
  }

  private scrollToBottom() {
    // Always attempt to scroll - tab switching is handled by CSS visibility
    // Use multiple timing strategies to ensure scroll happens
    this.performScroll();

    // Also schedule scroll after any pending updates
    requestAnimationFrame(() => {
      this.updateComplete.then(() => {
        this.performScroll();

        // Final fallback with delay
        setTimeout(() => {
          this.performScroll();
        }, 20);
      });
    });

    this.needsScrollOnVisible = false;
  }

  private performScroll() {
    const container = this.shadowRoot?.querySelector(".feed-container");
    if (container) {
      const clientHeight = container.clientHeight;
      const scrollHeight = container.scrollHeight;
      const maxScrollTop = scrollHeight - clientHeight;

      if (scrollHeight > clientHeight) {
        // Try multiple scroll methods
        container.scrollTop = maxScrollTop;
        container.scrollTo(0, maxScrollTop);

        // Force scroll using last child
        const lastChild = container.lastElementChild;
        if (lastChild) {
          lastChild.scrollIntoView({ behavior: "smooth", block: "end" });
        }
      } else {
      }
    } else {
      console.warn("🔄 ActivityFeed: Container not found for scrolling");
    }
  }

  connectedCallback() {
    super.connectedCallback();

    // Set up intersection observer to detect when component becomes visible
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && this.needsScrollOnVisible) {
            // Component became visible and we have pending scroll
            setTimeout(() => this.scrollToBottom(), 50);
          }
        });
      });

      observer.observe(this);

      // Store observer for cleanup
      (this as any)._visibilityObserver = observer;
    }

    // Set up mutation observer to watch for content changes
    this.updateComplete.then(() => {
      const container = this.shadowRoot?.querySelector(".feed-container");
      if (container && "MutationObserver" in window) {
        const mutationObserver = new MutationObserver(() => {
          // Content changed, scroll to bottom after a brief delay
          setTimeout(() => this.performScroll(), 10);
        });

        mutationObserver.observe(container, {
          childList: true,
          subtree: true,
        });

        // Store observer for cleanup
        (this as any)._mutationObserver = mutationObserver;
      }
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();

    // Clean up observers
    if ((this as any)._visibilityObserver) {
      (this as any)._visibilityObserver.disconnect();
    }
    if ((this as any)._mutationObserver) {
      (this as any)._mutationObserver.disconnect();
    }
  }

  clearActivities() {
    this.activities = [];
  }

  // Public method to trigger scroll when tab becomes active
  scrollToLatest() {
    // Force scroll to bottom when called externally (e.g., when tab is selected)
    setTimeout(() => {
      this.performScroll();
    }, 10);
  }

  private getActivityIcon(stage: string): string {
    const icons: Record<string, string> = {
      thinking: "🤔",
      processing: "⚙️",
      cell_update: "✏️",
      cell_processing: "🔍",
      validation_chunk: "✅",
      complete: "✅",
      error: "❌",
      discovery: "🔍",
      mapping: "🗺️",
      validation: "✅",
      formatting: "🎨",
    };
    return icons[stage] || "•";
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

  render() {
    if (this.activities.length === 0) {
      return html`
        <div class="feed-container">
          <div class="empty-state">
            <div class="empty-icon">💭</div>
            <p>AI activity will appear here during processing...</p>
          </div>
        </div>
      `;
    }

    return html`
      <div class="feed-container">
        ${this.activities.map(
          (activity, _index) => html`
            <div class="activity-item ${activity.stage}">
              <div class="activity-icon ${activity.stage}">
                ${this.getActivityIcon(activity.stage)}
              </div>
              <div class="activity-content">
                <div class="activity-message">${activity.message}</div>

                ${this.showTimestamps && activity.timestamp
                  ? html`
                      <div class="activity-timestamp">
                        ${this.formatTimestamp(activity.timestamp)}
                      </div>
                    `
                  : ""}
                ${activity.stage === "cell_update" && activity.details
                  ? html`
                      <div class="cell-update">
                        <span class="cell-coordinate">
                          [${activity.details.row},${activity.details.column}]
                        </span>
                        <div class="value-change">
                          <span class="old-value"
                            >${activity.details.old_value}</span
                          >
                          <span>→</span>
                          <span class="new-value"
                            >${activity.details.new_value}</span
                          >
                        </div>
                        ${activity.details.citation
                          ? html`
                              <div class="citation">
                                📎 ${activity.details.citation}
                              </div>
                            `
                          : ""}
                      </div>
                    `
                  : ""}
                ${activity.details?.progress !== undefined
                  ? html`
                      <div class="progress-bar">
                        <div
                          class="progress-fill"
                          style="width: ${activity.details.progress}%"
                        ></div>
                      </div>
                    `
                  : ""}
                ${activity.details &&
                Object.keys(activity.details).length > 0 &&
                activity.stage !== "cell_update"
                  ? html`
                      <div class="activity-details">
                        ${Object.entries(activity.details)
                          .filter(
                            ([key]) =>
                              ![
                                "progress",
                                "row",
                                "column",
                                "old_value",
                                "new_value",
                                "citation",
                              ].includes(key),
                          )
                          .map(
                            ([key, value]) => html`
                              <div>
                                <strong>${key}:</strong> ${JSON.stringify(
                                  value,
                                )}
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
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-activity-feed": ActivityFeed;
  }
}
