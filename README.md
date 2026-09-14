<p align="center"><img src="docs/assets/diamyn.svg" alt="Diamyn — financial sources to PowerPoint updates" width="100%"></p>

# Diamyn

Diamyn is a PowerPoint add-in for updating financial presentations from documents and spreadsheets. Select a table, chart, or text box, attach the relevant source files, and ask for an update. The add-in shows the proposed changes and source references before you apply them to the slide.

The hosted product is retired. This repository contains the Python backend, TypeScript frontend, Windows add-in, and tests.

## How it works

Tags connect slide shapes to their supporting files. The backend reads those files and uses Gemini or OpenRouter to propose changes. The task pane displays the results, including the original and proposed cell values. Applying an edit sends a request to the PowerPoint host through a platform adapter.

The model doesn't supply the original values shown in the comparison: those come from the selected table. Missing source references stay empty, and incomplete JSON responses are rejected.

## Architecture

```mermaid
flowchart TB
  subgraph Desktop[Windows PowerPoint]
    UI[Lit task pane]
    Bridge[C# / WebView2 bridge]
    Deck[PowerPoint COM objects]
    UI <-->|Read shapes / apply edits| Bridge
    Bridge <--> Deck
  end

  subgraph Backend[Python backend]
    API[Flask API]
    Processing[Tag and shape processing]
    Files[Document and spreadsheet parsing]
    API --> Processing
    Processing <--> Files
  end

  UI -->|Tags, files, and instructions| API
  API -->|Progress and proposals over SSE| UI
  Files <--> Storage[Google Cloud Storage]
  Processing <--> Models[Gemini / OpenRouter]
```

This shows the Windows integration. The frontend also has Office.js and browser adapters, with a smaller set of host capabilities. [Architecture and code tour](docs/ARCHITECTURE.md) covers the modules and their boundaries in more detail.

## Repository

| Directory | Contents |
| --- | --- |
| [`frontend/`](frontend/) | Lit components, application state, API client, and PowerPoint adapters |
| [`backend/`](backend/) | Flask routes, file processing, prompts, and proposal generation |
| [`addin/`](addin/) | C# VSTO add-in, WebView2 bridge, and PowerPoint COM services |
| [`examples/`](examples/) | Synthetic input for the demo |
| [`tools/`](tools/) | Demo runner and source publication checks |

A few useful places to start reading:

- [Suggestion transformations](backend/services/tag_processing/suggestions.py) build the table comparison from proposed edits and existing values.
- [TagService](backend/services/tag_service.py) coordinates processing for tables, charts, and text.
- [Streaming worker](backend/services/streaming.py) sends progress through a bounded queue and keeps the final result separately.
- [Office service](frontend/src/services/unified-office-service.ts) selects the host adapter.
- [COM bridge](frontend/src/services/adapters/com-bridge.ts) matches responses to request IDs and handles timeouts.

## Run the example

Requires Python 3.12. No packages or credentials are needed.

```sh
python3 tools/demo.py
```

The example proposes a revenue change using synthetic data:

```text
100 → 120  [demo-report:page-3]
```

It deliberately supplies an incorrect old value of `999` in the model response. The comparison uses `100` from the original table. The example runs the application's parser and transformation code without calling a model or opening PowerPoint.

## Development

See [local setup](docs/DEVELOPMENT.md) for dependencies, configuration, and Windows prerequisites. After installing the dependencies:

```sh
make check
```

This runs TypeScript checks, Vitest, pytest, Ruff, Prettier, the frontend build, and the source publication scan. GitHub Actions runs the frontend and backend checks on pushes and pull requests.

Live use requires your own Firebase, Google Cloud, and model-provider configuration. The native add-in requires Windows and desktop PowerPoint. The cleanup was tested on macOS with mocked cloud and host integrations; native COM behavior still needs a Windows verification pass.

## Background

- [Product notes](docs/PRODUCT.md)
- [LLM behavior and limitations](docs/LLM-DESIGN.md)
- [Cleanup and test results](docs/WORKLOG.md)
- [Source provenance and licensing](docs/PROVENANCE.md)

No repository-wide open-source license has been selected. See the provenance notes for the original licensing context.
