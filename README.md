# Diamyn

**A PowerPoint add-in that updates financial slides in place and keeps their formatting.**

Select a table, chart, or text box and link the files that support it. Ask Diamyn to refresh the numbers. Its AI agent searches those files, proposes edits, and shows the sources. When you select **Update in PowerPoint**, the Windows add-in writes the reviewed values into the original slide objects.

![The offline demo shows an editable quarterly results table beside the proposed revenue change and its citation.](docs/assets/review.png)

The hosted product has retired. This public edition includes the Windows add-in, a TypeScript task pane, and a rewritten Python backend. The example below runs locally without an Office installation, API key, or account.

## Try one update

The [sample slide](examples/quarterly.pptx) shows `$100.00` in bold green text. The [CSV](examples/synthetic-income.csv) reports `$120`. Diamyn displays `$120.00` in the same cell and leaves the operating margin alone because the CSV has no new margin figure.

With Python 3.12, run these commands in a terminal.

```sh
git clone https://github.com/eliasDow/diamyn-public.git
cd diamyn-public
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.lock.txt
python -m pip install --no-deps -e backend
python tools/demo.py --output dist/updated.pptx
```

```text
Revenue            $100.00 → $120.00
Operating margin   18% (unchanged)
Source             synthetic-income.csv · Sheet1!R2C2
Saved              dist/updated.pptx
```

Open the two presentations to compare them. To review the change in a browser, install Node.js 22 and run the following commands in the same environment.

```sh
npm ci --prefix frontend --ignore-scripts
python tools/demo.py --preview
```

Visit [the local demo](http://127.0.0.1:4173), select **Update sample slide**, and download the result. The demo scripts the model's decisions and edits the bundled PowerPoint file directly. It exercises the application's source parser, search, proposal API, validation, SQLite storage, and review UI. The live add-in uses Gemini and PowerPoint's native object model.

## How an update works

1. **Find the evidence.** The [agent](backend/src/diamyn/proposals/generate.py) chooses a file and a search term. It can refine a search, correct a rejected draft, or ask a question. It has at most three model calls per request.
2. **Check the proposal.** The [validator](backend/src/diamyn/proposals/validation.py) checks shape IDs, linked sources, and cited values. It takes the original values from the slide snapshot. The [review component](frontend/src/components/chat/TableWithActions.ts) shows the difference and the citation.
3. **Update the slide.** The [C# host](addin/Services/PowerPointSession.cs) rechecks the presentation, slide, shape, and current contents. It updates changed cells and [text ranges](addin/Services/FormattedText.cs) in place. For charts it edits the [embedded worksheet](addin/Services/ChartWorksheet.cs).

A correct number can still be the wrong metric. For example, a source reporting 120 in expenses can pass a numeric check for 120 in revenue. The [validation cases](backend/evals/cases.json) record this limitation. The reviewer checks the metric, reporting period, and units before applying an edit.

## Development

[![Quality](https://github.com/eliasDow/diamyn-public/actions/workflows/quality.yml/badge.svg)](https://github.com/eliasDow/diamyn-public/actions/workflows/quality.yml)

Run `make check` after installing both sets of dependencies. Run `make addin` with the .NET 8 SDK. CI also builds the VSTO add-in on Windows and starts the API container on Linux. [Desktop and provider checks](docs/TODO.md) describe what still needs a live environment.

[Architecture](docs/ARCHITECTURE.md) · [Setup and API](docs/DEVELOPMENT.md) · [Source history and licensing](docs/PROVENANCE.md)
