<p align="center"><img src="docs/assets/diamyn.svg" alt="Diamyn — financial sources to reviewable PowerPoint updates" width="100%"></p>

# Diamyn

**An AI assistant for keeping financial presentations in sync with their source material.**

Diamyn brings document analysis into the PowerPoint workflow: select and tag slide content, link supporting files, request an update, inspect the proposed changes and source references, then apply the edits. The interesting engineering problem is preserving the relationship between evidence, a proposed value, and the exact shape in a presentation.

This is a curated archive of the product and its implementation. The original services are retired. The repository contains the application source, a deterministic example, and tests; it does not include a running hosted product or customer data.

[Product story](docs/PRODUCT.md) · [Architecture & code tour](docs/ARCHITECTURE.md) · [LLM design](docs/LLM-DESIGN.md) · [Local setup](docs/DEVELOPMENT.md) · [Provenance](docs/PROVENANCE.md)

## Try the core idea in 10 seconds

With Python 3.12, no dependencies or credentials required:

```sh
python3 tools/demo.py
```

```text
100 → 120  [demo-report:page-3]
```

The example deliberately gives the proposal an incorrect `old_value` of `999`. The review grid takes `100` from the selected table instead. Operating margin remains unchanged. This exercises the real parser and transformation code using explicitly synthetic input; it does not call a model or write to PowerPoint.

## The workflow

1. **Select context.** Tag the relevant slide shapes rather than sending an undifferentiated deck.
2. **Attach evidence.** Link supporting documents or spreadsheet data to that context.
3. **Request an update.** The backend extracts content and orchestrates model-assisted table, chart, and text processing.
4. **Review the proposal.** Inspect old and proposed values, text refinements, and source references.
5. **Apply deliberately.** The frontend calls the host adapter to update the target PowerPoint content.

## Inside the repository

| Directory | Responsibility | Useful starting point |
| --- | --- | --- |
| `frontend/` | Lit UI, state, authentication, streaming, host adapters | [UnifiedOfficeService](frontend/src/services/unified-office-service.ts) |
| `backend/` | Flask API, document processing, model orchestration | [TagService](backend/services/tag_service.py) |
| `addin/` | Windows VSTO host, WebView2 bridge, PowerPoint COM operations | [DiamynTaskPane](addin/DiamynTaskPane.cs) |
| `examples/` | Small synthetic inputs | [Quarterly update](examples/quarterly-update.json) |
| `tools/` | Credential-free demo and publication checks | [Demo](tools/demo.py) |

## Engineering worth exploring

- **Separate orchestration from transformations.** Prompt builders and suggestion grids live in small modules; the grid functions run without a provider or database.
- **Keep the document authoritative.** Existing cell values come from the selected table. Proposed source references remain optional; missing references are not fabricated.
- **Reject incomplete model output.** The JSON boundary rejects truncation, duplicate keys, non-finite numbers, excessive size, and excessive nesting.
- **Make host requests correlatable.** Each WebView2 request has an ID. Responses must match both that ID and the expected operation, with cleanup on failure and timeout.
- **Bound background work.** Streaming uses a limited worker pool and progress queue. Slow clients cannot block workers, and terminal results have a separate delivery path.
- **Render untrusted content safely.** Table values are escaped and rich output is sanitized before entering the DOM.
- **Make correctness repeatable.** The frontend build includes strict TypeScript checks. Vitest, pytest, Ruff, Prettier, and CI cover the maintained source.

## Running and contributing

See [development setup](docs/DEVELOPMENT.md) for frontend, API, and Windows host prerequisites. Once dependencies are installed, `make check` runs the local quality checks. The browser fallback supports exploration but does not provide the Windows host's complete PowerPoint capabilities.

This archive is source for study and portfolio review. Windows COM behavior and live cloud/provider integrations require their own environments and have not been verified by the macOS cleanup checks. Source references aid review; their presence alone does not prove a number is correct.

Licensing remains an owner decision. See [provenance and publication notes](docs/PROVENANCE.md) before redistributing or choosing an open-source license.
