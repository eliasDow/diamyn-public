import { LitElement, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import type { ChatMessage as Message } from "../../types.js";
import { formatFileSize } from "../../utils/file-utils.js";
import { styles } from "./ChatMessage.styles.js";

function formatTime(time: Date) {
  const today = time.toDateString() === new Date().toDateString();
  return time.toLocaleString(undefined, {
    ...(today ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

@customElement("diamyn-chat-message")
export class ChatMessage extends LitElement {
  static styles = styles;
  @property({ attribute: false }) message!: Message;

  render() {
    const { role, attachedTags, fileInfo, content, timestamp } = this.message;
    return html`
      <article class=${role}>
        <header>
          ${role === "user" ? "You" : "Diamyn"}
          ${timestamp ? html`<time>${formatTime(timestamp)}</time>` : nothing}
        </header>
        ${attachedTags?.map(
          (tag) => html`<span class="tag">#${tag.name}</span>`,
        )}
        ${fileInfo
          ? html`<div class="file">
              ${fileInfo.name} · ${formatFileSize(fileInfo.size)}
            </div>`
          : html`<div class="message-content">${content.text}</div>`}
      </article>
    `;
  }
}
