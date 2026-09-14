<p align="center"><img src="docs/assets/diamyn.svg" alt="Diamyn — financial sources to PowerPoint updates" width="100%"></p>

# Diamyn

Diamyn is a PowerPoint add-in for updating financial presentations from source documents and spreadsheets. Select a table, chart, or text box, attach its supporting files, and ask for an update. Review the original values, proposed changes, and source references before applying them.

The hosted product is retired. This repository contains the task pane, Windows add-in, and a rewritten backend that runs with local SQLite storage.

## How it works

Tags connect slide shapes to their source files. The backend extracts addressable passages, asks Gemini for candidate edits, and validates the complete batch. It takes original values from the selected shapes, checks source references, and saves a proposal for review. The model cannot apply changes to PowerPoint.

```mermaid
flowchart TB
  subgraph PowerPoint[Windows PowerPoint]
    UI[Lit task pane]
    Bridge[C# / WebView2 bridge]
    Deck[PowerPoint COM objects]
    UI <-->|Read shapes / apply reviewed edits| Bridge
    Bridge <--> Deck
  end
  subgraph Backend[Python / Flask]
    API[Authenticated API]
    Sources[CSV / XLSX / PDF / text extraction]
    Workflow[Generate proposal]
    Validation[Validate targets, values, and references]
    Store[(SQLite: sources and proposals)]
    API --> Sources --> Store
    API --> Workflow
    Store --> Workflow
    Workflow --> Model[Gemini adapter]
    Model --> Validation --> Store
  end
  UI -->|Shapes, source IDs, instruction| API
  API -->|Proposal and SSE progress| UI
```

## Read the code

| Start here | Responsibility |
| --- | --- |
| [`proposals/models.py`](backend/src/diamyn/proposals/models.py) | Typed requests, candidate edits, and saved proposals |
| [`proposals/generate.py`](backend/src/diamyn/proposals/generate.py) | The complete generation workflow |
| [`proposals/validation.py`](backend/src/diamyn/proposals/validation.py) | Shape scope, source references, dimensions, and original values |
| [`sources/`](backend/src/diamyn/sources/) | Versioned source extraction and evidence selection |
| [`jobs/runner.py`](backend/src/diamyn/jobs/runner.py) | Bounded execution and streaming |
| [`frontend/`](frontend/) | Lit task pane, review UI, and host adapters |
| [`addin/`](addin/) | Windows VSTO add-in and PowerPoint COM integration |

[Architecture and migration notes](docs/ARCHITECTURE.md) explain the module boundaries and what replaced the archived backend.

## Run the example

With Python 3.12:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.lock.txt
pip install --no-deps -e backend
python tools/demo.py
```

The example uploads a synthetic CSV, generates a proposal, and retrieves it from SQLite:

```text
Revenue: 100 → 120
Evidence: synthetic-income.csv · Sheet1!R2C2
```

It uses the real API, parser, and validator with a scripted model. No cloud credentials or PowerPoint installation are needed. For the frontend, live Gemini calls, and native setup, see [development](docs/DEVELOPMENT.md).

## Tests and limits

`make check` runs backend tests and formatting, TypeScript checks, frontend tests and build, and a source publication scan. Tests cover source ownership, malformed model output, invalid edit targets, citations, streaming, cancellation, and the existing frontend behavior. [Validation examples](backend/evals/cases.json) include a known semantic failure: a cited number can belong to the wrong metric.

This backend uses a fixed generation workflow. It does not claim autonomous agent behavior or verified financial accuracy. It supports cell edits, appended rows/columns, and text replacement; it does not perform OCR, recalculate spreadsheets, or import cloud-drive links. Native PowerPoint application still requires verification on Windows, including checks for edits made after a proposal was generated.

## Background

- [Product notes](docs/PRODUCT.md)
- [Model behavior and limitations](docs/LLM-DESIGN.md)
- [Rewrite and verification notes](docs/WORKLOG.md)
- [Source provenance and licensing](docs/PROVENANCE.md)

No repository-wide open-source license has been selected. See the provenance notes for the original licensing context.
