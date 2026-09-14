import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { MessageService } from "../../services/chat/MessageService.js";
import type { ChatMessage, TagChatSemanticData } from "../../types.js";
import "../ui/EmptyState.js";
import "../ui/LoadingIndicator.js";
import "../ui/ProgressIndicator.js";
import "./ChatMessage.js";
import { styles } from "./ChatMessages.styles.js";
import "./TableWithActions.js";
import "./TextDiff.js";

@customElement("diamyn-chat-messages")
export class ChatMessages extends LitElement {
  @property({ type: Array }) messages: ChatMessage[] = [];
  @property({ type: Boolean }) isLoading = false;
  @property({ type: Array }) availableTags: any[] = [];

  @state() private perMessageCitationsExpanded: Map<number, boolean> =
    new Map();
  @state() private perMessageTextRefinementsExpanded: Map<number, boolean> =
    new Map();
  @state() private perMessageTablesExpanded: Map<string, boolean> = new Map();
  @state() private perMessageChartsExpanded: Map<string, boolean> = new Map();
  @state() private perMessageTextDiffsExpanded: Map<number, boolean> =
    new Map();

  private messageService = MessageService.getInstance();

  static styles = styles;

  render() {
    return html`
      ${this.messages.length === 0
        ? html`
            <diamyn-empty-state
              icon="✨"
              title="Ready to help"
              description="Ask me anything about your PowerPoint presentation. I can help autocomplete tables, analyze data, or assist with content creation."
            ></diamyn-empty-state>
          `
        : ""}
      ${this.messages.map(
        (message, index) => html`
          <diamyn-chat-message
            .message="${message}"
            .availableTags="${this.availableTags}"
          ></diamyn-chat-message>
          ${this._shouldShowTables(message)
            ? this._renderTablesForMessage(message, index)
            : ""}
          ${this._shouldShowCharts(message)
            ? this._renderChartsForMessage(message, index)
            : ""}
          ${this._shouldShowTextRefinements(message)
            ? this._renderTextRefinementsForMessage(message, index)
            : ""}
          ${this._shouldShowTextDiffs(message)
            ? this._renderTextDiffsForMessage(message, index)
            : ""}
          ${this._shouldShowCitations(message)
            ? this._renderCitationsForMessage(message, index)
            : ""}
        `,
      )}

      <div id="scroll-anchor"></div>
    `;
  }

  private _shouldShowCitations(message: ChatMessage): boolean {
    return this.messageService.shouldShowCitations(message);
  }

  private _shouldShowTextRefinements(message: ChatMessage): boolean {
    return this.messageService.shouldShowTextRefinements(message);
  }

  private _shouldShowTextDiffs(message: ChatMessage): boolean {
    return this.messageService.shouldShowTextDiffs(message);
  }

  private _shouldShowTables(message: ChatMessage): boolean {
    // Check if message content has tagChatData with table suggestions
    return !!(
      message.content.tagChatData &&
      message.content.tagChatData.tables?.length > 0
    );
  }

  private _shouldShowCharts(message: ChatMessage): boolean {
    // Check if message content has tagChatData with chart suggestions
    return !!(
      message.content.tagChatData &&
      message.content.tagChatData.charts?.length > 0
    );
  }

  private _renderTablesForMessage(message: ChatMessage, messageIndex: number) {
    const tagChatData = message.content.tagChatData as TagChatSemanticData;
    if (!tagChatData || !tagChatData.tables || tagChatData.tables.length === 0)
      return "";

    return html`
      <div class="table-citations-separator"></div>
      ${tagChatData.tables.map((table, tableIndex) => {
        const isExpanded =
          this.perMessageTablesExpanded.get(`${messageIndex}-${tableIndex}`) ||
          false;
        const { html: tableHtml } = this.messageService.renderFromSemanticData({
          ...tagChatData,
          charts: [],
          tables: [table], // Render single table
        });

        // Calculate change count from table cells
        const changeCount =
          table.cells?.filter((cell) => "oldValue" in cell).length || "";

        return html`
          <diamyn-table-with-actions
            .tableHtml="${tableHtml}"
            .title="${table.metadata?.tagName
              ? `Table Updates for ${table.metadata?.tagName}`
              : "Table Updates"}"
            .changeCount="${changeCount}"
            .expanded="${isExpanded}"
            .externalToggle="${true}"
            .shapeId="${table.metadata?.shapeId || null}"
            .slideId="${table.metadata?.slideId || null}"
            .slideIndex="${table.metadata?.slideIndex || null}"
            .tableData="${table}"
            @header-click="${() =>
              this._toggleMessageTable(messageIndex, tableIndex)}"
          ></diamyn-table-with-actions>
        `;
      })}
    `;
  }

  private _renderChartsForMessage(message: ChatMessage, messageIndex: number) {
    const tagChatData = message.content.tagChatData as TagChatSemanticData;
    if (!tagChatData || !tagChatData.charts || tagChatData.charts.length === 0)
      return "";

    return html`
      <div class="table-citations-separator"></div>
      ${tagChatData.charts.map((chart, chartIndex) => {
        const isExpanded =
          this.perMessageChartsExpanded.get(`${messageIndex}-${chartIndex}`) ||
          false;
        const { html: chartHtml } = this.messageService.renderFromSemanticData({
          summary: "",
          tables: [],
          textDiffs: [],
          textRefinements: [],
          charts: [chart], // Render single chart
        } as any);

        // Calculate change count from chart excel cells
        const changeCount =
          chart.excelCells?.filter((cell) => "oldValue" in cell).length || "";

        return html`
          <diamyn-table-with-actions
            .tableHtml="${chartHtml}"
            .title="${chart.metadata?.tagName
              ? `Chart Updates for ${chart.metadata?.tagName}`
              : "Chart Updates"}"
            .changeCount="${changeCount}"
            .expanded="${isExpanded}"
            .externalToggle="${true}"
            .shapeId="${chart.metadata?.shapeId || null}"
            .slideId="${chart.metadata?.slideId || null}"
            .slideIndex="${chart.metadata?.slideIndex || null}"
            .isChart="${true}"
            .chartSeries="${chart.updatedSeries || []}"
            .tableData="${chart}"
            @header-click="${() =>
              this._toggleMessageChart(messageIndex, chartIndex)}"
          ></diamyn-table-with-actions>
        `;
      })}
    `;
  }

  private _renderTextRefinementsForMessage(
    message: ChatMessage,
    messageIndex: number,
  ) {
    const textRefinements = message.content.textRefinements;
    if (!textRefinements) return "";

    const isExpanded =
      this.perMessageTextRefinementsExpanded.get(messageIndex) || false;

    return html`
      <div class="table-citations-separator"></div>
      <diamyn-text-diff
        .refinements="${textRefinements}"
        .expanded="${isExpanded}"
      ></diamyn-text-diff>
    `;
  }

  private _renderCitationsForMessage(
    message: ChatMessage,
    messageIndex: number,
  ) {
    const citations = message.content.citations;
    if (!citations) return "";

    const citationsArray = Array.from(citations.entries()).sort(
      (a, b) => a[1] - b[1],
    );
    const isExpanded =
      this.perMessageCitationsExpanded.get(messageIndex) || false;

    return html`
      <div class="table-citations-separator"></div>
      <div class="citations-section ${isExpanded ? "expanded" : ""}">
        <div
          class="citations-header"
          @click="${() => this._toggleMessageCitations(messageIndex)}"
        >
          <span class="citations-title"
            >References (${citationsArray.length})</span
          >
          <span class="citations-toggle">${isExpanded ? "▲" : "▼"}</span>
        </div>
        <div class="citations-content">
          <ol class="citations-list">
            ${citationsArray.map(
              ([citation, number]) => html`
                <li class="citation-item" value="${number}">${citation}</li>
              `,
            )}
          </ol>
        </div>
      </div>
    `;
  }

  private _renderTextDiffsForMessage(
    message: ChatMessage,
    messageIndex: number,
  ) {
    const textDiffs = message.content.tagChatData?.textDiffs;
    if (!textDiffs) return "";
    const isExpanded =
      this.perMessageTextDiffsExpanded.get(messageIndex) || false;

    return html`
      <div class="table-citations-separator"></div>
      <diamyn-text-diff
        .items="${textDiffs}"
        .expanded="${isExpanded}"
        .title="Text Updates"
        .showActions="${true}"
        .externalToggle="${true}"
        @header-click="${() => this._toggleMessageTextDiffs(messageIndex)}"
      ></diamyn-text-diff>
    `;
  }

  private _toggleMessageCitations(messageIndex: number) {
    const current = this.perMessageCitationsExpanded.get(messageIndex) || false;
    this.perMessageCitationsExpanded.set(messageIndex, !current);
    this.requestUpdate();
  }

  private _toggleMessageTable(messageIndex: number, tableIndex: number) {
    const key = `${messageIndex}-${tableIndex}`;
    const current = this.perMessageTablesExpanded.get(key) || false;
    this.perMessageTablesExpanded.set(key, !current);
    this.requestUpdate();
  }

  private _toggleMessageChart(messageIndex: number, chartIndex: number) {
    const key = `${messageIndex}-${chartIndex}`;
    const current = this.perMessageChartsExpanded.get(key) || false;
    this.perMessageChartsExpanded.set(key, !current);
    this.requestUpdate();
  }

  private _toggleMessageTextDiffs(messageIndex: number) {
    const current = this.perMessageTextDiffsExpanded.get(messageIndex) || false;
    this.perMessageTextDiffsExpanded.set(messageIndex, !current);
    this.requestUpdate();
  }

  /**
   * Clear text refinements state when switching conversations
   */
  clearTextRefinementsState(): void {
    this.perMessageTextRefinementsExpanded.clear();
  }

  /**
   * Clear tables state when switching conversations
   */
  clearTablesState(): void {
    this.perMessageTablesExpanded.clear();
  }

  /**
   * Clear charts state when switching conversations
   */
  clearChartsState(): void {
    this.perMessageChartsExpanded.clear();
  }

  /**
   * Scroll methods kept for compatibility but autoscroll now handled by ChatInterface
   */
  scrollToBottom(): void {}

  scrollToBottomSmooth(): void {}
}
