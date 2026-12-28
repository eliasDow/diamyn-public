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
          ${message.content.textRefinements?.length
            ? html`<diamyn-text-diff
                .refinements=${message.content.textRefinements}
              ></diamyn-text-diff>`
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

  private _toggleMessageCitations(messageIndex: number) {
    const current = this.perMessageCitationsExpanded.get(messageIndex) || false;
    this.perMessageCitationsExpanded.set(messageIndex, !current);
    this.requestUpdate();
  }
}
