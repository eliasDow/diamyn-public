import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import type { ChatMessage } from "../../types.js";
import "../ui/EmptyState.js";
import "./ChatMessage.js";
import { styles } from "./ChatMessages.styles.js";
import "./TableWithActions.js";
import "./TextDiff.js";

@customElement("diamyn-chat-messages")
export class ChatMessages extends LitElement {
  @property({ type: Array }) messages: ChatMessage[] = [];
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
        (message) => html`
          <diamyn-chat-message .message="${message}"></diamyn-chat-message>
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
          ${message.content.citations?.size
            ? this.references(message.content.citations)
            : ""}
        `,
      )}
    `;
  }

  private references(citations: Map<string, number>) {
    const entries = [...citations].sort((a, b) => a[1] - b[1]);
    return html`<details>
      <summary>References (${entries.length})</summary>
      <ol>
        ${entries.map(
          ([source, number]) => html`<li value=${number}>${source}</li>`,
        )}
      </ol>
    </details>`;
  }
}
