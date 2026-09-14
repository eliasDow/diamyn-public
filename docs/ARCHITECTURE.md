# Architecture and code tour

```mermaid
flowchart LR
  User[Analyst] --> UI[Lit task pane]
  UI --> API[Flask routes]
  API --> Files[File and content services]
  Files --> Sources[Linked source material]
  API --> Tags[Tag orchestration]
  Tags --> Provider[Gemini / OpenRouter]
  Provider --> Parse[Strict JSON boundary]
  Parse --> Grid[Pure proposal transformations]
  Grid --> Review[Review UI]
  Review --> Adapter[Platform adapter]
  Adapter --> Bridge[Correlated WebView2 bridge]
  Bridge --> COM[PowerPoint COM services]
  COM --> Deck[Presentation]
```

The diagram describes the primary proposal path. Chart processing also retains a CSV response path, and some older update strategies have their own processing stages. The strict JSON parser does not imply that every response has a complete domain schema.

## Read these files in order

1. [Synthetic example runner](../tools/demo.py): the smallest runnable slice of the system.
2. [Table representations](../backend/services/tag_processing/tables.py) and [suggestion transformations](../backend/services/tag_processing/suggestions.py): normalize content and preserve authoritative old values.
3. [Model output parser](../backend/services/model_output.py): reject malformed or unbounded JSON before transformation.
4. [Tag routes](../backend/routes/tag_routes.py), [streaming worker](../backend/services/streaming.py), and [TagService](../backend/services/tag_service.py): request orchestration and progress.
5. [Tag chat client](../frontend/src/services/api/tag-chat.ts) and [SSE decoder](../frontend/src/services/api/sse.ts): transport, cancellation, and terminal result handling.
6. [Table renderer](../frontend/src/services/chat/table-renderer.ts) and [HTML sanitizer](../frontend/src/utils/safe-html.ts): turn proposal data into reviewable output.
7. [Office service](../frontend/src/services/unified-office-service.ts), [COM bridge](../frontend/src/services/adapters/com-bridge.ts), and [Windows adapter](../frontend/src/services/adapters/windows-com-adapter.ts): route operations into the host.
8. [Task pane host](../addin/DiamynTaskPane.cs) and [native services](../addin/Services/): correlate replies and perform PowerPoint operations.

## Boundaries and ownership

| Boundary | Responsibility | Failure behavior |
| --- | --- | --- |
| HTTP transport | Current auth token, one refresh, bounded retry policy | Preserve a useful error cause; reject failed requests |
| Stream decoder | Network chunk framing, frame bounds, caller cancellation | Reject malformed/incomplete events or missing terminal result |
| Progress worker | Four concurrent jobs per process, bounded advisory queue | Reject excess work; retain terminal result independently |
| Model JSON | Syntax, size, depth, duplicate keys, finite numbers | Reject; never silently repair truncated output |
| Suggestion grid | Cell dimensions, display values, document-derived old values | Reject unsupported dimensions or values |
| Cloud objects | Authenticated user prefix and configured bucket | Reject cross-user and cross-bucket reads |
| Rich rendering | Escaping and permitted HTML vocabulary | Remove scripts, unsafe attributes, and unsafe markup |
| Native bridge | Origin, request ID, expected response type, timeout | Ignore unrelated responses; dispose request listeners |

The API creates TagService per request because it carries linked-file and progress state. It closes its executor and client when the request finishes. Streaming client disconnects stop delivery; they do not forcibly interrupt an already-running synchronous provider call. Provider timeouts limit individual calls, not the total number of sequential operations in a complex job.

## Refactoring choices

The archive separates 37 component style modules from Lit behavior, removes the obsolete duplicate Office service, and extracts request transport, operation tracking, SSE framing, table rendering, prompt construction, and suggestion transformations into dedicated modules. The production build now checks TypeScript rather than using `--noCheck`.

The native bridge now correlates responses across simultaneous requests. Its application URL is explicit, and navigation/message handling is limited to that origin. It no longer falls back to the retired hosted application.

Large legacy orchestration modules remain where splitting them further would require validating the Windows/cloud behavior that is unavailable in a macOS source review. They are identified here rather than disguised as small wrappers. The pure modules and protocol tests provide seams for continuing that work.

## Agentic PowerPoint: what would be next?

The existing `tool_definitions.py` describes progress/display operations. It is not a model-controlled tool loop. Today the application follows predefined workflows and presents edits for review.

A real deck-editing agent needs a bounded inspect → plan → execute → verify loop, explicit tool schemas, presentation/shape identity checks, stale-state detection, and a reliable rollback policy for multi-shape edits. The current host exposes useful operations, but the full loop is not a small, independently verifiable addition: it needs Windows tests for mutations and recovery. This archive therefore preserves the review-first workflow and does not advertise it as an autonomous agent.
