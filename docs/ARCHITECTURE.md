# From a linked source to a slide edit

The agent can read selected documents and propose changes. Only the task pane can request a PowerPoint write, and it does so when the user approves an individual shape.

```mermaid
flowchart TD
    Host["PowerPoint / C#"] -->|Selected shapes and revisions| Pane["Lit task pane"]
    Pane -->|Tags, sources and instruction| API["Flask API"]
    API --> Agent["Proposal agent"]
    Agent -->|Search selected sources| Docs["Versioned passages in SQLite"]
    Docs -->|Matching passages| Agent
    Agent -->|Draft edits| Check["Validate targets and evidence"]
    Check -->|Rejection feedback| Agent
    Check -->|Save valid proposal| Review["Review changes and citations"]
    Review -->|User approves one shape| Host
```

## 1. Capture the target

[PowerPointSession](../addin/Services/PowerPointSession.cs) reads the selected shapes from the pane's document window. Each [snapshot](../addin/Services/ShapeSnapshot.cs) includes the presentation key, slide ID, shape ID, shape kind, and text or grid values. A saved deck uses a hash of its full path. An unsaved deck gets a session ID. The slide index is for display, so reordering slides leaves the target intact.

A tag combines this snapshot with links to files. The [request builder](../frontend/src/services/chat/proposal.ts) keeps a tag's linked files specific to that tag. Files attached directly to a message apply to all selected tags. The task pane posts to `/tag-chat/stream`. A [wire adapter](../backend/src/diamyn/api/compatibility.py) converts tags into the same typed request that `/proposals` accepts.

## 2. Let the model choose what to read

The [workflow](../backend/src/diamyn/proposals/generate.py) loads the selected versions under the authenticated owner. In search mode Gemini starts with file names, selected shapes, and the user's instruction. It can ask to search named sources for a phrase, read a selected source in full, propose edits, or return questions.

The [search tool](../backend/src/diamyn/sources/retrieve.py) matches literal text without regard to case. A spreadsheet match returns the whole row and the first populated row of that sheet, so the model can see the metric, period, and value together. Text and PDF searches return passages with extraction locations. Only retrieved evidence can support a cell edit. For text rewrites, the original shape text is also available as evidence.

The agent gets at most three model calls, including searches and corrections. The last call must return a proposal or questions. A structurally valid draft that fails a domain check can go back to the model with the reason. Malformed JSON, an unknown source, or a size limit ends the request. No tool can fetch an arbitrary URL, execute code, or call Office.

The default for direct API requests is `source_mode: "inline"`. This sends the selected passages in one model call. The task pane and [command-line example](../tools/demo.py) use `"search"`. Saved proposals record each query, source IDs and the number of passages returned, including empty searches. [Tests](../backend/tests/test_source_search.py) cover both successful revisions and the stopping conditions.

## 3. Validate and review

The [schema](../backend/src/diamyn/proposals/models.py) allows cell replacements, appended rows or columns, and text replacements. The [validator](../backend/src/diamyn/proposals/validation.py) applies changes to a private copy and rejects the whole draft on a conflict. The model cannot supply the authoritative old values.

[Evidence checks](../backend/src/diamyn/proposals/evidence.py) look for the proposed amount in an allowed passage, including its sign and percent marker. [Table formatting](../backend/src/diamyn/proposals/tables.py) can restore thousands separators and pad decimals without rounding. Each figure in a text rewrite must also appear in a cited passage or the cited original text. The reviewer still needs to check its meaning and any factual claims in rewritten text.

The server saves the final proposal after validation. The task pane shows changes alongside numbered references. The server streams progress events and a single final result. The [runner](../backend/src/diamyn/jobs/runner.py) separates that result from its bounded progress queue. Cancellation stops subsequent work. A provider call already in flight may finish.

## 4. Apply an approved edit

[WebView2](../addin/DiamynTaskPane.cs) accepts commands from the configured application origin. The [bridge](../frontend/src/services/adapters/com-bridge.ts) correlates replies by request ID. Each write includes the original host revision held by the task pane. This revision is separate from the request revision saved by the API.

The host resolves the slide by ID, then finds the shape on that slide. It rereads the values and recomputes the revision before writing. A missing target, changed value, or different deck stops the edit. Older tags without a host revision need to be captured again.

- **Tables and text.** The host skips unchanged cells. [Text edits](../addin/Services/TextEdits.cs) run from right to left so earlier offsets stay valid. The [writer](../addin/Services/FormattedText.cs) matches replacement text to the first character of the replaced span, including its font, emphasis, and color. PowerPoint styles new cells. Long rewrites, mixed styling within one changed span, and text reflow need visual review.
- **Charts.** The [worksheet adapter](../addin/Services/ChartWorksheet.cs) edits values in a single embedded Excel worksheet starting at A1. The first column holds categories and later columns hold numeric series. The adapter refuses external links and checks for formulas before writing changed cells. It resets the chart's data range only when the grid grows.

The revision covers content and identity. A formatting-only change or a formula change that produces the same value can leave it unchanged. Office writes span multiple calls. After a mid-write failure, inspect the slide for partial changes before retrying.

## Browser demo

The [local model](../tools/demo_model.py) compares character trigrams in the request with labeled example phrases using cosine similarity. It can select either or both rows of the sample table. For “update sales” it first searches for “Sales”. An empty result leaves one more search for “Revenue” before the final call. The model takes the amount and citation from the returned row. The same three-call limit and validator apply to both providers.

The [demo build](../tools/build_demo.py) includes the sample slide, Python modules and a browser runtime. It has no Firebase configuration or model key. The [Chromium check](../frontend/check-demo.mjs) disconnects the browser after loading, then exercises editing, exporting, restoring the slide and handling missing data.
