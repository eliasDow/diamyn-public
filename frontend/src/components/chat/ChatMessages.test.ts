import { html } from "lit";
import { describe, expect, it } from "vitest";
import { fixture } from "../../test/fixture.js";
import type { ChatMessage as Message } from "../../types.js";
import type { ChatMessage } from "./ChatMessage.js";
import type { ChatMessages } from "./ChatMessages.js";
import "./ChatMessages.js";

async function renderMessage(message: Message) {
  const list = await fixture<ChatMessages>(
    html`<diamyn-chat-messages .messages=${[message]}></diamyn-chat-messages>`,
  );
  const bubble = list.renderRoot.querySelector<ChatMessage>(
    "diamyn-chat-message",
  )!;
  await bubble.updateComplete;
  return { list: list.renderRoot, bubble: bubble.renderRoot };
}

describe("proposal history", () => {
  it.each(["user", "llm"] as const)(
    "renders %s content as literal text",
    async (role) => {
      const text =
        'Margin < 10%\n<img src=x onerror="alert(1)"><a href="#">report</a>';
      const { bubble } = await renderMessage({ role, content: { text } });
      expect(bubble.querySelector(".message-content")?.textContent).toBe(text);
      expect(bubble.querySelector("img,a")).toBeNull();
    },
  );
  it("keeps all references in citation order, including repeated filenames", async () => {
    const citations = new Map(
      Array.from(
        { length: 40 },
        (_, i) => [`report.pdf page ${40 - i}`, 40 - i] as const,
      ),
    );
    const { list } = await renderMessage({
      role: "llm",
      content: { text: "Proposal", citations },
    });
    const details = list.querySelector("details")!;
    details.querySelector("summary")!.click();
    expect(details.open).toBe(true);
    const entries = details.querySelectorAll("li");
    expect(entries).toHaveLength(40);
    expect(entries[0].textContent).toBe("report.pdf page 1");
    expect(entries[39].value).toBe(40);
  });
  it("omits empty references and text changes", async () => {
    const { list } = await renderMessage({
      role: "llm",
      content: {
        text: "No changes",
        citations: new Map(),
        textRefinements: [],
      },
    });
    expect(list.querySelector("details, diamyn-text-diff")).toBeNull();
  });
  it("shows text differences without requiring table references", async () => {
    const edit = {
      shapeId: 1,
      originalText: "100",
      suggestedText: "120",
      reasoning: "report.pdf page 1",
    };
    const { list } = await renderMessage({
      role: "llm",
      content: { text: "Proposal", textRefinements: [edit] },
    });
    expect(
      list.querySelector("diamyn-text-diff")?.shadowRoot?.textContent,
    ).toContain(edit.reasoning);
    expect(list.querySelector("details")).toBeNull();
  });
});
