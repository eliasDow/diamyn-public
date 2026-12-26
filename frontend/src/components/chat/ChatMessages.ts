import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { MessageService } from "../../services/chat/MessageService.js";
import type { ChatMessage } from "../../types.js";
import "../ui/EmptyState.js";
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
  @state() private perMessageTextDiffsExpanded: Map<number, boolean> =
    new Map();

  private messageService = MessageService.getInstance();

  static styles = styles;

  render() {
    return html`
      ${this.messages.length === 0
        ? html`
            <diamyn-empty-state
              icon="#"
              title="Choose what to update"
              description="In PowerPoint, select a table, chart or text box and tag it under Content. Attach the tag here and describe the change."
            ></diamyn-empty-state>
          `
        : ""}
      ${this.messages.map(
        (message, index) => html`
          <diamyn-chat-message
            .message="${message}"
            .availableTags="${this.availableTags}"
          ></diamyn-chat-message>
          ${[
            ...(message.content.tagChatData?.tables ?? []),
            ...(message.content.tagChatData?.charts ?? []),
          ].map(
            (grid) => html`
              <diamyn-table-with-actions
                .tableData=${grid}
                .citations=${message.content.citations}
              ></diamyn-table-with-actions>
            `,
          )}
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

  private _toggleMessageTextDiffs(messageIndex: number) {
    const current = this.perMessageTextDiffsExpanded.get(messageIndex) || false;
    this.perMessageTextDiffsExpanded.set(messageIndex, !current);
    this.requestUpdate();
  }
}
