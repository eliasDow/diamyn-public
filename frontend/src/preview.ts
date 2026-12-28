import { html, render } from "lit";
import "./components/chat/TableWithActions.js";
import type { TagChatResponse } from "./services/api/tag-chat.js";
import { citationNumbers, reviewData } from "./services/chat/proposal.js";
import "./styles/preview.css";

interface Example {
  proposal: TagChatResponse;
  original: string[][];
  source: string[][];
}

export function preview({ proposal, original, source }: Example) {
  const data = reviewData(proposal, []);
  const citations = citationNumbers(data);
  const [table] = data.tables;
  document.title = "Quarterly results · Diamyn";
  const show = (showSource: boolean) => {
    const [columns, ...rows] = showSource ? source : original;
    render(
      html` <main class="preview">
        <header>
          <span class="mark" aria-hidden="true">D</span> Diamyn
          <span class="mode">Local demo</span>
        </header>
        <h1>Quarterly results</h1>
        <p>
          Update revenue from the latest report and check what changed on the
          slide.
        </p>
        <div class="comparison">
          <section>
            <h2>Input</h2>
            <div class="input">
              <div class="switch">
                <button aria-pressed=${showSource} @click=${() => show(true)}>
                  Source CSV
                </button>
                <button aria-pressed=${!showSource} @click=${() => show(false)}>
                  Original slide
                </button>
              </div>
              <table>
                <thead>
                  <tr>
                    ${columns.map((name) => html`<th>${name}</th>`)}
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(
                    (row) =>
                      html`<tr>
                        ${row.map((value) => html`<td>${value}</td>`)}
                      </tr>`,
                  )}
                </tbody>
              </table>
              <p>
                ${showSource
                  ? "The CSV provides revenue only."
                  : "The slide also includes operating margin."}
              </p>
            </div>
          </section>
          <section>
            <h2>Proposed slide</h2>
            <diamyn-table-with-actions
              .tableData=${table}
              .citations=${citations}
              .expanded=${true}
            ></diamyn-table-with-actions>
            <ol>
              ${[...citations.keys()].map((ref) => html`<li>${ref}</li>`)}
            </ol>
          </section>
        </div>
        <footer>
          Synthetic data · Scripted model · No changes made to PowerPoint
        </footer>
      </main>`,
      document.body,
    );
  };
  show(true);
}
