import { LitElement, html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import "./components/chat/TableWithActions.js";
import type { TagChatResponse } from "./services/api/tag-chat.js";
import { citationNumbers, reviewData } from "./services/chat/proposal.js";
import "./styles/preview.css";

type Search = { search: string; matches: number };
type Result =
  | { type: "ready" | "unavailable" | "error" }
  | { type: "review"; proposal: TagChatResponse; searches: Search[] }
  | { type: "applied"; bytes: Uint8Array<ArrayBuffer> };

const examples = ["Update sales", "Refresh margin", "Update both"];
const github = "https://github.com/eliasDow/diamyn-public";
const pptx =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

@customElement("diamyn-preview")
class Preview extends LitElement {
  private worker = new Worker(
    new URL("./playground.worker.ts", import.meta.url),
  );
  @state() private original: string[][] = [];
  @state() private phase: "loading" | "idle" | "busy" | "failed" = "loading";
  @state() private result?: Extract<Result, { type: "review" }>;
  @state() private download?: string;
  @state() private error = "";

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    this.worker.onmessage = ({ data }: MessageEvent<Result>) =>
      this.receive(data);
    this.worker.onerror = () => this.receive({ type: "unavailable" });
    fetch("./table.json")
      .then((response) => response.json())
      .then((rows) => (this.original = rows))
      .catch(() => this.receive({ type: "unavailable" }));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.worker.terminate();
    this.restore();
  }

  private receive(data: Result) {
    if (this.phase === "failed") return;
    this.phase = "idle";
    switch (data.type) {
      case "ready":
        this.updateComplete.then(() => this.review());
        break;
      case "review":
        this.result = data;
        break;
      case "applied":
        this.download = URL.createObjectURL(
          new Blob([data.bytes], { type: pptx }),
        );
        this.updateComplete.then(() =>
          this.querySelector(".deck")?.scrollIntoView({ block: "nearest" }),
        );
        break;
      case "unavailable":
        this.phase = "failed";
        this.error =
          "Couldn’t load the browser runtime. Reload this page to try again.";
        break;
      case "error":
        this.error =
          "Couldn’t finish the update. Check the figures and review again.";
    }
  }

  private restore() {
    if (this.download) URL.revokeObjectURL(this.download);
    this.download = undefined;
  }

  private clearReview() {
    this.restore();
    this.result = undefined;
    this.error = "";
  }

  private review(event?: Event) {
    event?.preventDefault();
    const form = this.querySelector("form");
    if (!form || this.phase !== "idle" || !form.reportValidity()) return;
    this.clearReview();
    const inputs = Object.fromEntries(new FormData(form));
    this.phase = "busy";
    this.worker.postMessage({ action: "review", inputs });
  }

  private apply() {
    this.phase = "busy";
    this.worker.postMessage({ action: "apply" });
  }

  private slide() {
    const rows =
      this.download && this.result
        ? this.result.proposal.updated_tags[0].content[0].suggestions.map(
            (row) => row.map((cell) => cell.value),
          )
        : this.original;
    const [columns, ...body] = rows;
    return html`<section class="deck">
      <div class="section-heading">
        <h2 aria-live="polite">
          ${this.download ? "Updated slide" : "Original slide"}
        </h2>
        <span>quarterly.pptx &nbsp; / &nbsp; 1 of 1</span>
      </div>
      <div class="slide">
        <h3>Quarterly results</h3>
        <table>
          <thead>
            <tr>
              ${columns?.map((name) => html`<th>${name}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${body.map(
              (row) =>
                html`<tr>
                  ${row.map((value) => html`<td>${value}</td>`)}
                </tr>`,
            )}
          </tbody>
        </table>
        <small>Illustrative figures in US dollars</small>
      </div>
      <div class="downloads">
        <a
          href=${this.download ?? "./quarterly.pptx"}
          download=${this.download
            ? "quarterly-updated.pptx"
            : "quarterly.pptx"}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
          </svg>
          Download ${this.download ? "updated" : "original"} .pptx
        </a>
        ${this.download
          ? html`<button class="link" @click=${this.restore}>
              Restore original
            </button>`
          : nothing}
      </div>
    </section>`;
  }

  private figure(label: string, name: string, value: string) {
    return html`<label
      >${label}
      <input
        name=${name}
        inputmode="decimal"
        value=${value}
        placeholder="Missing"
        pattern="(0|[1-9][0-9]{0,6})([.][0-9]{1,2})?"
        maxlength="10"
        title="Up to seven digits and two decimal places"
      />
    </label>`;
  }

  private controls() {
    const disabled = this.phase !== "idle";
    return html`<form @submit=${this.review} @input=${this.clearReview}>
      <fieldset ?disabled=${disabled}>
        <div class="section-heading">
          <h2>Source figures</h2>
          <span>income.csv &nbsp; / &nbsp; 2025</span>
        </div>
        <div class="figures">
          ${this.figure("Revenue ($)", "revenue", "120")}
          ${this.figure("Operating margin (%)", "margin", "21")}
        </div>
        <p>Clear a figure to try a missing value.</p>
      </fieldset>
      <fieldset ?disabled=${disabled}>
        <label for="request">What should change?</label>
        <div class="ask">
          <input
            id="request"
            name="instruction"
            value=${examples[0]}
            maxlength="120"
            required
            autocomplete="off"
          />
          <button type="submit">Review</button>
        </div>
        <div class="examples">
          ${examples.map(
            (phrase) => html`
              <button
                type="button"
                @click=${() => {
                  this.querySelector<HTMLInputElement>("#request")!.value =
                    phrase;
                  this.review();
                }}
              >
                ${phrase}
              </button>
            `,
          )}
        </div>
      </fieldset>
    </form>`;
  }

  private changes() {
    if (this.error) return html`<p role="alert">${this.error}</p>`;
    if (this.phase === "loading")
      return html`<p role="status">Loading Python in your browser…</p>`;
    if (!this.result)
      return html`<p role="status">
        ${this.phase === "busy"
          ? "Searching income.csv…"
          : "Select Review to check the new figures."}
      </p>`;
    const { proposal, searches } = this.result;
    const data = reviewData(proposal, []);
    const citations = citationNumbers(data);
    const [table] = data.tables;
    return html` <div class="trace">
        ${searches.map(
          ({ search, matches }) =>
            html` <span
              >“${search}” ·
              ${matches ? `${matches} cells` : "no results"}</span
            >`,
        )}
      </div>
      ${proposal.questions?.map(
        (question) => html`<p class="question">${question}</p>`,
      )}
      ${table
        ? html`
            <diamyn-table-with-actions
              .tableData=${table}
              .citations=${citations}
              .expanded=${true}
            >
              ${this.download
                ? html`<span slot="actions">Applied to the sample slide</span>`
                : html` <button
                    slot="actions"
                    ?disabled=${this.phase !== "idle"}
                    @click=${this.apply}
                  >
                    Update slide
                  </button>`}
            </diamyn-table-with-actions>
            ${[...citations].map(
              ([source, number]) =>
                html`<p class="citation">[${number}] ${source}</p>`,
            )}
          `
        : !proposal.questions?.length
          ? html`<p>The selected figures already match the slide.</p>`
          : nothing}`;
  }

  render() {
    return html`<header>
        <div class="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path fill="#16365a" d="M0 16 12 2h8L8 16l12 14h-8Z" />
            <path fill="#087364" d="M12 16 22 4l10 12-10 12Z" />
          </svg>
          Diamyn
        </div>
        <a href=${github}>View on GitHub ↗</a>
      </header>
      <main>
        <h1>Refresh a PowerPoint table</h1>
        <p>
          Change the source figures, review the edits, then download the slide.
        </p>
        <div class="workspace">
          ${this.slide()} ${this.controls()}
          <section class="review" aria-live="polite">
            <h2>Review changes</h2>
            ${this.changes()}
          </section>
        </div>
      </main>
      <footer>
        <strong>Runs in your browser.</strong> A small
        <a href=${github + "/blob/main/tools/demo_model.py"}
          >local classifier</a
        >
        matches requests to these two rows. The Windows add-in uses Gemini and
        edits the open deck in PowerPoint.
      </footer>`;
  }
}

document.title = "Refresh a PowerPoint table · Diamyn";
document.body.appendChild(new Preview());
