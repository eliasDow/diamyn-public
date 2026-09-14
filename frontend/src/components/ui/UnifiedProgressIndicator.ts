import { styles } from "./UnifiedProgressIndicator.styles.js";
// ABOUTME: Unified progress indicator component with sticky positioning and minimized states
// ABOUTME: Provides persistent progress visibility at top of chat area with expand/collapse functionality

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { ProgressUpdate } from "../../services/api/tag-chat.js";
import "./StreamingProgress.js";

export interface ProgressSummary {
  stage: string;
  progress: number;
  message: string;
  isActive: boolean;
  estimatedTimeRemaining?: string;
  totalUpdates: number;
}

@customElement("diamyn-unified-progress-indicator")
export class UnifiedProgressIndicator extends LitElement {
  @state() private summary: ProgressSummary = {
    stage: "",
    progress: 0,
    message: "",
    isActive: false,
    totalUpdates: 0,
  };

  @state() private isExpanded = false;
  @state() private isVisible = false;
  @state() private stages: string[] = [
    "initialization",
    "discovery",
    "mapping",
    "validation",
    "complete",
  ];

  @property({ type: Boolean }) sticky = true;
  @property({ type: Boolean }) autoHide = true;
  @property({ type: Number }) hideDelay = 3000; // 3 seconds

  private hideTimer?: number;

  connectedCallback() {
    super.connectedCallback();
    this.setupKeyboardShortcuts();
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
      case "p":
        e.preventDefault();
        if (this.isVisible) {
          this.toggleExpanded();
        }
        break;
      case "escape":
        e.preventDefault();
        if (this.isExpanded) {
          this.isExpanded = false;
        }
        break;
    }
  };

  static styles = styles;

  updateProgress(update: ProgressUpdate) {
    // Show indicator when processing starts
    if (!this.isVisible) {
      this.isVisible = true;
    }

    // Clear any existing hide timer
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = undefined;
    }

    // Update summary
    this.summary = {
      ...this.summary,
      stage: update.stage,
      message: update.message || "",
      isActive: update.stage !== "complete" && update.stage !== "error",
      progress: this.calculateOverallProgress(
        update.stage,
        update.details?.progress,
      ),
    };

    // Handle completion
    if (update.stage === "complete") {
      this.summary = {
        ...this.summary,
        isActive: false,
        progress: 100,
      };

      // Auto-hide after completion if configured
      if (this.autoHide) {
        this.hideTimer = window.setTimeout(() => {
          this.hide();
        }, this.hideDelay);
      }
    }

    // Handle errors
    if (update.stage === "error") {
      this.summary = {
        ...this.summary,
        isActive: false,
        message: update.error || "Processing failed",
      };
    }

    // Increment update count
    if (update.stage !== "heartbeat") {
      this.summary.totalUpdates++;
    }

    this.requestUpdate();
  }

  private calculateOverallProgress(
    stage: string,
    stageProgress?: number,
  ): number {
    const stageIndex = this.stages.indexOf(stage);
    if (stageIndex === -1) return this.summary.progress;

    const baseProgress = (stageIndex / this.stages.length) * 100;
    const stageContribution = stageProgress
      ? (stageProgress / 100) * (100 / this.stages.length)
      : 0;

    return Math.min(100, baseProgress + stageContribution);
  }

  show() {
    this.isVisible = true;
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = undefined;
    }
  }

  hide() {
    this.isVisible = false;
    this.isExpanded = false;
  }

  reset() {
    this.summary = {
      stage: "",
      progress: 0,
      message: "",
      isActive: false,
      totalUpdates: 0,
    };
    this.isExpanded = false;
    this.hide();
  }

  private toggleExpanded() {
    this.isExpanded = !this.isExpanded;
  }

  private getStatusDotClass(): string {
    if (this.summary.isActive) return "active";
    if (this.summary.stage === "complete") return "complete";
    if (this.summary.stage === "error") return "error";
    return "idle";
  }

  private getStageDisplayName(stage: string): string {
    const stageNames: Record<string, string> = {
      initialization: "Initializing",
      discovery: "Analyzing Content",
      mapping: "Processing Data",
      validation: "Validating Results",
      complete: "Complete",
      error: "Error",
      thinking: "AI Reasoning",
      cell_processing: "Updating Cells",
      cell_update: "Cell Updates",
    };
    return (
      stageNames[stage] ||
      stage.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase())
    );
  }

  private renderStageIndicators() {
    return this.stages.map((stage) => {
      let status = "pending";
      const currentIndex = this.stages.indexOf(this.summary.stage);
      const stageIndex = this.stages.indexOf(stage);

      if (currentIndex > stageIndex) {
        status = "completed";
      } else if (currentIndex === stageIndex) {
        status = this.summary.isActive ? "active" : "completed";
      } else if (this.summary.stage === "error" && stageIndex <= currentIndex) {
        status = "error";
      }

      return html`
        <span class="stage-pill ${status}">
          ${this.getStageDisplayName(stage)}
        </span>
      `;
    });
  }

  render() {
    if (!this.isVisible) {
      return html``;
    }

    const displayName = this.getStageDisplayName(this.summary.stage);
    const shouldShowMinimized = !this.isExpanded && this.summary.isActive;

    return html`
      <div
        class="progress-indicator ${this.sticky
          ? "sticky"
          : ""} ${shouldShowMinimized ? "minimized" : ""} entering"
      >
        <div class="progress-header" @click=${this.toggleExpanded}>
          <div class="progress-left">
            <div class="status-dot ${this.getStatusDotClass()}"></div>
            <div class="progress-text">
              <div class="stage-name">${displayName}</div>
              ${!shouldShowMinimized && this.summary.message
                ? html`
                    <div class="progress-message">${this.summary.message}</div>
                  `
                : ""}
            </div>
          </div>

          <div class="progress-stats">
            <span class="progress-percentage"
              >${Math.round(this.summary.progress)}%</span
            >
            ${this.summary.totalUpdates > 0
              ? html`
                  <span class="update-count">${this.summary.totalUpdates}</span>
                `
              : ""}
            ${this.summary.isActive || this.summary.stage !== "complete"
              ? html`
                  <span class="expand-icon ${this.isExpanded ? "expanded" : ""}"
                    >▼</span
                  >
                `
              : ""}
            ${!this.summary.isActive
              ? html`
                  <button
                    class="close-button"
                    @click=${(e: Event) => {
                      e.stopPropagation();
                      this.hide();
                    }}
                  >
                    ✕
                  </button>
                `
              : ""}
          </div>
        </div>

        <div class="progress-bar">
          <div
            class="progress-fill ${this.summary.isActive ? "active" : ""}"
            style="width: ${this.summary.progress}%"
          ></div>
        </div>

        <div class="progress-details ${this.isExpanded ? "expanded" : ""}">
          <div class="details-content">
            <div class="stage-pills">${this.renderStageIndicators()}</div>

            ${this.summary.estimatedTimeRemaining
              ? html`
                  <div class="time-estimate">
                    ⏱️ ${this.summary.estimatedTimeRemaining}
                  </div>
                `
              : ""}

            <!-- Nested StreamingProgress for detailed view -->
            <diamyn-streaming-progress
              .title=${"Detailed Progress"}
              .showStages=${true}
              .showTimeEstimate=${true}
              .variant=${"compact"}
            ></diamyn-streaming-progress>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-unified-progress-indicator": UnifiedProgressIndicator;
  }
}
