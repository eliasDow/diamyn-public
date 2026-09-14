import { styles } from "./DataLineageCard.styles.js";
// ABOUTME: Data lineage card component showing source document references and extraction details
// ABOUTME: Provides hover/click overlays with citation information and confidence scores

import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export interface DataSource {
  id: string;
  name: string;
  type: "pdf" | "excel" | "csv" | "text";
  url?: string;
  uploadDate?: string;
  size?: number;
}

export interface CitationInfo {
  source: DataSource;
  page?: number;
  line?: number;
  section?: string;
  extractedText?: string;
  confidence: number;
  extractionMethod: "ocr" | "structured" | "llm" | "manual";
  timestamp: string;
}

export interface DataLineage {
  cellId: string;
  value: string;
  oldValue?: string;
  citations: CitationInfo[];
  transformations?: string[];
}

@customElement("diamyn-data-lineage-card")
export class DataLineageCard extends LitElement {
  @state() private isVisible = false;
  @state() private position = { x: 0, y: 0 };

  @property({ type: Object }) lineage: DataLineage | null = null;
  @property({ type: String }) trigger: "hover" | "click" = "hover";
  @property({ type: Boolean }) showConfidence = true;
  @property({ type: Boolean }) showTransformations = true;
  @property({ type: String }) placement:
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "auto" = "auto";

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();

    if (this.trigger === "hover") {
      this.addEventListener("mouseenter", this.show);
      this.addEventListener("mouseleave", this.hide);
    } else {
      this.addEventListener("click", this.toggle);
    }

    // Close on outside click
    document.addEventListener("click", this.handleOutsideClick);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("click", this.handleOutsideClick);
  }

  private handleOutsideClick = (e: Event) => {
    if (
      this.trigger === "click" &&
      this.isVisible &&
      !this.contains(e.target as Node)
    ) {
      this.hide();
    }
  };

  show = () => {
    if (!this.lineage) return;

    this.updatePosition();
    this.isVisible = true;
  };

  hide = () => {
    this.isVisible = false;
  };

  toggle = () => {
    if (this.isVisible) {
      this.hide();
    } else {
      this.show();
    }
  };

  private updatePosition() {
    const rect = this.getBoundingClientRect();
    const cardWidth = 320;
    const cardHeight = 200; // Approximate

    let x = rect.right + 10;
    let y = rect.top;

    // Auto-placement logic
    if (this.placement === "auto") {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Adjust horizontal position
      if (x + cardWidth > viewportWidth) {
        x = rect.left - cardWidth - 10;
      }

      // Adjust vertical position
      if (y + cardHeight > viewportHeight) {
        y = rect.bottom - cardHeight;
      }

      if (y < 0) {
        y = 10;
      }
    } else {
      // Manual placement
      switch (this.placement) {
        case "top":
          x = rect.left;
          y = rect.top - cardHeight - 10;
          break;
        case "bottom":
          x = rect.left;
          y = rect.bottom + 10;
          break;
        case "left":
          x = rect.left - cardWidth - 10;
          y = rect.top;
          break;
        case "right":
          x = rect.right + 10;
          y = rect.top;
          break;
      }
    }

    this.position = { x, y };
  }

  private getSourceIcon(type: string): string {
    const icons: Record<string, string> = {
      pdf: "📄",
      excel: "📊",
      csv: "📋",
      text: "📝",
    };
    return icons[type] || "📄";
  }

  private getConfidenceClass(confidence: number): string {
    if (confidence >= 0.8) return "high";
    if (confidence >= 0.6) return "medium";
    return "low";
  }

  private getConfidenceText(confidence: number): string {
    const percentage = Math.round(confidence * 100);
    return `${percentage}%`;
  }

  private formatLocation(citation: CitationInfo): string {
    const parts: string[] = [];
    if (citation.page !== undefined) parts.push(`Page ${citation.page}`);
    if (citation.line !== undefined) parts.push(`Line ${citation.line}`);
    if (citation.section) parts.push(citation.section);
    return parts.join(", ");
  }

  private formatTimestamp(timestamp: string): string {
    try {
      const date = new Date(timestamp);
      return date.toLocaleString();
    } catch {
      return timestamp;
    }
  }

  render() {
    if (!this.lineage || !this.isVisible) {
      return html`<slot></slot>`;
    }

    return html`
      <slot></slot>
      <div
        class="lineage-card visible"
        style="left: ${this.position.x}px; top: ${this.position.y}px;"
      >
        <div class="card-header">
          <h3 class="card-title">Data Lineage</h3>
          ${this.trigger === "click"
            ? html`
                <button class="close-button" @click=${this.hide}>×</button>
              `
            : ""}
        </div>

        <div class="value-info">
          <div class="current-value">${this.lineage.value}</div>
          ${this.lineage.oldValue &&
          this.lineage.oldValue !== this.lineage.value
            ? html`
                <div class="value-change">
                  <span class="old-value">${this.lineage.oldValue}</span>
                  <span>→</span>
                  <span>${this.lineage.value}</span>
                </div>
              `
            : ""}
        </div>

        ${this.lineage.citations.length > 0
          ? html`
              <div class="citations-section">
                <h4 class="section-title">Sources</h4>
                <div class="citations-list">
                  ${this.lineage.citations.map(
                    (citation) => html`
                      <div class="citation-item">
                        <div class="citation-header">
                          <div class="source-info">
                            <div class="source-icon">
                              ${this.getSourceIcon(citation.source.type)}
                            </div>
                            <span class="source-name"
                              >${citation.source.name}</span
                            >
                          </div>
                          ${this.showConfidence
                            ? html`
                                <span
                                  class="confidence-badge ${this.getConfidenceClass(
                                    citation.confidence,
                                  )}"
                                >
                                  ${this.getConfidenceText(citation.confidence)}
                                </span>
                              `
                            : ""}
                        </div>

                        ${this.formatLocation(citation)
                          ? html`
                              <div class="citation-location">
                                📍 ${this.formatLocation(citation)}
                              </div>
                            `
                          : ""}
                        ${citation.extractedText
                          ? html`
                              <div class="extracted-text">
                                "${citation.extractedText}"
                              </div>
                            `
                          : ""}

                        <div class="extraction-method">
                          🔧 ${citation.extractionMethod.toUpperCase()}
                        </div>

                        ${citation.source.url
                          ? html`
                              <a
                                href="${citation.source.url}"
                                class="view-source-btn"
                                target="_blank"
                              >
                                📄 View Source
                              </a>
                            `
                          : ""}
                      </div>
                    `,
                  )}
                </div>
              </div>
            `
          : ""}
        ${this.showTransformations && this.lineage.transformations?.length
          ? html`
              <div class="transformations-section">
                <h4 class="section-title">Transformations</h4>
                <div class="transformations-list">
                  ${this.lineage.transformations.map(
                    (transform) => html`
                      <div class="transformation-item">${transform}</div>
                    `,
                  )}
                </div>
              </div>
            `
          : ""}

        <div class="lineage-flow">
          <span class="flow-step">Source</span>
          <span class="flow-arrow">→</span>
          <span class="flow-step">Extract</span>
          <span class="flow-arrow">→</span>
          <span class="flow-step">Transform</span>
          <span class="flow-arrow">→</span>
          <span class="flow-step">Cell</span>
        </div>

        <div class="metadata">
          Last updated:
          ${this.formatTimestamp(this.lineage.citations[0]?.timestamp || "")}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "diamyn-data-lineage-card": DataLineageCard;
  }
}
