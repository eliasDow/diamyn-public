import { styles } from "./StreamingProgress.styles.js";
// ABOUTME: Streaming progress component with animated indicators and status pills
// ABOUTME: Shows real-time progress with stage transitions and visual feedback

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export interface ProgressStage {
  id: string;
  name: string;
  status: "pending" | "active" | "complete" | "error";
  progress?: number;
  message?: string;
  startTime?: Date;
  endTime?: Date;
}

export interface ProgressUpdate {
  stage: string;
  message: string;
  progress?: number;
  details?: Record<string, any>;
}

@customElement("diamyn-streaming-progress")
export class StreamingProgress extends LitElement {
  @state() private stages: ProgressStage[] = [];
  @state() private currentStage: string | null = null;
  @state() private overallProgress = 0;
  @state() private isActive = false;

  @property({ type: String }) title = "Processing";
  @property({ type: Boolean }) showStages = true;
  @property({ type: Boolean }) showTimeEstimate = true;
  @property({ type: String }) variant: "default" | "compact" | "minimal" =
    "default";

  static styles = styles;

  initializeStages(stageNames: string[]) {
    this.stages = stageNames.map((name, index) => ({
      id: `stage-${index}`,
      name,
      status: "pending",
    }));
    this.currentStage = null;
    this.overallProgress = 0;
    this.isActive = false;
  }

  updateProgress(update: ProgressUpdate) {
    this.isActive = true;

    // Update current stage
    this.currentStage = update.stage;

    // Update stage status
    const stageIndex = this.stages.findIndex(
      (s) => s.name.toLowerCase() === update.stage.toLowerCase(),
    );
    if (stageIndex >= 0) {
      this.stages[stageIndex] = {
        ...this.stages[stageIndex],
        status: "active",
        progress: update.progress,
        message: update.message,
        startTime: this.stages[stageIndex].startTime || new Date(),
      };

      // Mark previous stages as complete
      for (let i = 0; i < stageIndex; i++) {
        if (this.stages[i].status !== "complete") {
          this.stages[i] = {
            ...this.stages[i],
            status: "complete",
            endTime: new Date(),
          };
        }
      }

      // Calculate overall progress
      const completedStages = stageIndex;
      const currentProgress = (update.progress || 0) / 100;
      this.overallProgress =
        ((completedStages + currentProgress) / this.stages.length) * 100;
    }

    this.requestUpdate();
  }

  completeStage(stageName: string) {
    const stage = this.stages.find(
      (s) => s.name.toLowerCase() === stageName.toLowerCase(),
    );
    if (stage) {
      stage.status = "complete";
      stage.progress = 100;
      stage.endTime = new Date();
      this.requestUpdate();
    }
  }

  errorStage(stageName: string, message?: string) {
    const stage = this.stages.find(
      (s) => s.name.toLowerCase() === stageName.toLowerCase(),
    );
    if (stage) {
      stage.status = "error";
      stage.message = message || "An error occurred";
      stage.endTime = new Date();
      this.requestUpdate();
    }
  }

  completeAll() {
    this.stages.forEach((stage) => {
      if (stage.status !== "complete") {
        stage.status = "complete";
        stage.progress = 100;
        stage.endTime = new Date();
      }
    });
    this.overallProgress = 100;
    this.isActive = false;
    this.requestUpdate();
  }

  reset() {
    this.stages.forEach((stage) => {
      stage.status = "pending";
      stage.progress = undefined;
      stage.message = undefined;
      stage.startTime = undefined;
      stage.endTime = undefined;
    });
    this.currentStage = null;
    this.overallProgress = 0;
    this.isActive = false;
    this.requestUpdate();
  }

  private getStageIcon(status: string): string {
    const icons: Record<string, string> = {
      pending: "⏳",
      active: "⚙️",
      complete: "✅",
      error: "❌",
    };
    return icons[status] || "•";
  }

  private formatDuration(start?: Date, end?: Date): string {
    if (!start) return "";
    const endTime = end || new Date();
    const duration = endTime.getTime() - start.getTime();
    const seconds = Math.round(duration / 1000);
    return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)}m`;
  }

  private estimateTimeRemaining(): string {
    const completedStages = this.stages.filter(
      (s) => s.status === "complete",
    ).length;
    const totalStages = this.stages.length;

    if (completedStages === 0) return "";

    const averageTimePerStage =
      this.stages
        .filter((s) => s.startTime && s.endTime)
        .reduce((sum, stage) => {
          const duration =
            stage.endTime!.getTime() - stage.startTime!.getTime();
          return sum + duration;
        }, 0) / completedStages;

    const remainingStages = totalStages - completedStages;
    const estimatedMs = remainingStages * averageTimePerStage;
    const estimatedSeconds = Math.round(estimatedMs / 1000);

    return estimatedSeconds < 60
      ? `~${estimatedSeconds}s remaining`
      : `~${Math.round(estimatedSeconds / 60)}m remaining`;
  }

  private getCurrentStatusPills(): string[] {
    const pills: string[] = [];

    if (this.isActive) {
      if (this.currentStage) {
        pills.push(this.currentStage);
      }
      pills.push("processing");
    }

    return pills;
  }

  render() {
    const statusPills = this.getCurrentStatusPills();
    const timeEstimate = this.estimateTimeRemaining();

    return html`
      <div class="progress-container ${this.variant}">
        <div class="progress-header ${this.variant}">
          <h3 class="progress-title ${this.variant}">${this.title}</h3>
          <span class="progress-percentage ${this.variant}">
            ${Math.round(this.overallProgress)}%
          </span>
        </div>

        <div class="overall-progress ${this.variant}">
          <div
            class="progress-fill ${this.isActive ? "active" : ""}"
            style="width: ${this.overallProgress}%"
          ></div>
        </div>

        ${statusPills.length > 0
          ? html`
              <div class="status-pills">
                ${statusPills.map(
                  (pill) => html`
                    <span class="status-pill ${pill.toLowerCase()}"
                      >${pill}</span
                    >
                  `,
                )}
              </div>
            `
          : ""}
        ${this.showStages && this.stages.length > 0
          ? html`
              <div class="stages-container ${this.variant}">
                ${this.stages.map(
                  (stage) => html`
                    <div class="stage-item ${stage.status}">
                      <div
                        class="stage-indicator ${stage.status} ${this.variant}"
                      >
                        ${this.getStageIcon(stage.status)}
                      </div>
                      <div class="stage-content">
                        <div class="stage-name ${this.variant}">
                          ${stage.name}
                        </div>
                        ${stage.message
                          ? html`
                              <div class="stage-message">${stage.message}</div>
                            `
                          : ""}
                        ${stage.progress !== undefined &&
                        stage.status === "active"
                          ? html`
                              <div class="stage-progress">
                                <div
                                  class="stage-progress-fill"
                                  style="width: ${stage.progress}%"
                                ></div>
                              </div>
                            `
                          : ""}
                      </div>
                      ${this.showTimeEstimate
                        ? html`
                            <div class="stage-timing">
                              ${this.formatDuration(
                                stage.startTime,
                                stage.endTime,
                              )}
                            </div>
                          `
                        : ""}
                    </div>
                  `,
                )}
              </div>
            `
          : ""}
        ${this.showTimeEstimate && timeEstimate && this.isActive
          ? html`
              <div class="time-estimate ${this.variant}">
                ⏱️ ${timeEstimate}
              </div>
            `
          : ""}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-streaming-progress": StreamingProgress;
  }
}
