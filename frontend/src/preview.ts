import { html, render } from "lit";
import "./components/chat/TableWithActions.js";
import type { TagChatResponse } from "./services/api/tag-chat.js";
import { citationNumbers, reviewData } from "./services/chat/proposal.js";
import "./styles/preview.css";

interface Example {
  proposal: TagChatResponse;
  original: string[][];
  source: { name: string; location: string; text: string };
}

export async function preview() {
  const response = await fetch("/review.json");
  const { proposal, original, source }: Example = await response.json();
  const data = reviewData(proposal, []);
  const [table] = data.tables;
  const citations = citationNumbers(data);
  const proposed = proposal.updated_tags[0].content[0].suggestions.map((row) =>
    row.map((cell) => cell.value),
  );
  document.title = "Update a slide · Diamyn";
  const show = (applied: boolean) => {
    const [columns, ...rows] = applied ? proposed : original;
    render(
      html`<main class="preview">
        <header>
          <span class="mark" aria-hidden="true">D</span> Diamyn
          <span class="mode">Local demo</span>
        </header>
        <h1>Update a PowerPoint table in place</h1>
        <p>
          Check the revenue figure, then update the sample slide. The table
          keeps its original formatting.
        </p>
        <div class="comparison">
          <section>
            <h2 aria-live="polite">
              ${applied ? "Updated slide" : "Original slide"}
            </h2>
            <div class="slide">
              <h3>Quarterly results</h3>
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
              <small>Illustrative figures in US dollars</small>
            </div>
            <a href=${applied ? "/updated.pptx" : "/quarterly.pptx"} download>
              Download ${applied ? "updated" : "original"} slide (.pptx)
            </a>
          </section>
          <section>
            <h2>Review changes</h2>
            <diamyn-table-with-actions
              .tableData=${table}
              .citations=${citations}
              .expanded=${true}
            >
              <button slot="actions" @click=${() => show(!applied)}>
                ${applied ? "Restore original" : "Update sample slide"}
              </button>
            </diamyn-table-with-actions>
            <p class="source">
              [1] ${source.name} · ${source.location} ·
              <strong>${source.text}</strong>
            </p>
          </section>
        </div>
        <footer>
          This example uses a scripted model and edits a sample .pptx file. The
          Windows add-in updates the open presentation directly.
        </footer>
      </main>`,
      document.body,
    );
  };
  show(false);
}
