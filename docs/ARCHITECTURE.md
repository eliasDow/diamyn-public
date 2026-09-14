# Architecture

Diamyn has one backend application. Its main output is a reviewable edit proposal: selected shape IDs, the input revision, original values, proposed values, and references to immutable source passages. The backend never writes to PowerPoint.

```mermaid
flowchart LR
  UI[Lit task pane] --> API[Flask routes and authentication]
  API --> Ingest[Parse uploaded sources]
  Ingest --> Documents[Versioned source snapshots]
  API --> Workflow[GenerateProposal]
  Documents --> Workflow
  Workflow --> Model[Gemini adapter]
  Model --> Validate[Proposal validation]
  Validate --> Store[SQLite records]
  Store --> API
  API -->|Proposal / SSE progress| UI
  UI -->|User applies edits| Host[C# WebView2 / PowerPoint COM]
```

## Code tour

All application code lives in [`backend/src/diamyn`](../backend/src/diamyn/). Read these files in order:

1. [`app.py`](../backend/src/diamyn/app.py) constructs the model, storage, authentication, and bounded worker runner. Imports do not initialize cloud services.
2. [`proposals/models.py`](../backend/src/diamyn/proposals/models.py) defines strict request, candidate, and proposal contracts.
3. [`proposals/generate.py`](../backend/src/diamyn/proposals/generate.py) loads selected evidence, makes one model call, validates its output, and saves the result.
4. [`proposals/validation.py`](../backend/src/diamyn/proposals/validation.py) checks every edit before producing a proposal. Original values come from the input snapshot.
5. [`api/compatibility.py`](../backend/src/diamyn/api/compatibility.py) translates existing task-pane tag objects into that same workflow.

```text
backend/
  src/diamyn/
    app.py                 dependency construction and error handling
    config.py              explicit environment configuration
    contracts.py           strict shared primitives
    api/                   HTTP, authentication, legacy wire adapters
    proposals/             contracts, workflow, validation, table/chart/text rules
      prompts/             model instructions
    sources/               ingestion, evidence selection, source contracts
      parsers/             CSV/XLSX, text PDF
    llm/                   model interface, Gemini adapter, strict JSON parser
    storage/               owner-scoped SQLite records and source snapshots
    jobs/                  progress events and bounded in-process execution
  tests/                   domain and API regression tests
  evals/                   deterministic validation examples and known limitations
```

## Boundaries

HTTP handlers decode input and establish identity. The workflow receives an owner ID explicitly; it does not read Flask globals. Provider SDK objects stay in `llm/`. Source parsing does not call a model. Storage reads and writes require both an owner and a collection namespace.

Tables, charts, and text share one candidate contract. Supported operations are cell replacement, appending a row or column, and text replacement. Table dimensions and duplicate edits are checked together. Charts use a category column followed by numeric series. Layout changes, arbitrary calculations, new slides, deleting shapes, and autonomous host actions are outside this contract.

Source IDs incorporate the owner, file hash, format, and parser version. A changed upload creates a new snapshot. References contain the document version, filename, extraction location, and passage text. CSV/XLSX locations are cells; PDF locations are pages and character spans. Evidence selection currently loads the explicitly selected sources within a fixed context budget. There is no vector database or hidden web search.

## Storage and execution

SQLite stores extracted passages, proposals, workspaces, file links, tags, and conversations. Source bytes are parsed in memory and are not retained. The database belongs on a persistent volume when running in a container. This release starts a new database; it does not migrate the retired Firestore collections or Google Cloud Storage links. Upload sources again.

Run one server process. Proposal slots and five-minute upload reservations are process-local. There are no durable jobs, distributed locks, or restart recovery. A slow client cannot grow the progress queue without bound; terminal results are held separately. Disconnect cancellation is cooperative: an outstanding provider call may finish, but later workflow stages check cancellation. The provider adapter has a 60-second request timeout and disables SDK retries.

The native proposal API requires a revision supplied by the caller. Compatibility routes derive a hash of the supplied shape snapshot when no revision is provided. This records what was proposed against; it does **not** prove that the deck is still unchanged at application time. The existing native host needs a Windows verification pass and a full revision check before claiming conflict-safe application.

## What changed from the archived backend

The previous tag coordinator, overlapping table update engines, LLM facade, file-service variants, global cloud clients, access-code/admin routes, cloud-drive connectors, and their implementation-specific tests were removed. Their replacement is the single workflow above. The strict JSON parser and pure table representation helpers were retained.

The frontend keeps its existing review and host-adapter code. Its active table, text, tag-chat, upload, workspace, and conversation calls have backend adapters. Direct Firestore profile writes and unused conversation/workspace API wrappers were removed. The `gcs_url` compatibility field now identifies a source uploaded to this backend; it is not an external bucket URL.

This is a workflow, not an autonomous agent. An agent could later choose source-reading tools and construct candidates behind the model interface, while preserving the same validation and review boundary. No tool loop or multi-agent machinery is required for this release.
