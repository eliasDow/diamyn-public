# LLM boundaries and evaluation

The model proposes a change. Application code owns document state, rendering, authentication, and execution. Keeping those responsibilities separate is more useful than assuming a sufficiently detailed prompt guarantees correctness.

## Instructions and evidence

[Shared source policy](../backend/services/prompt_policy.py) tells the model to treat retrieved documents, cells, filenames, and slide text as evidence rather than instructions. Shape-specific prompts describe output requirements. Financial transformations use low-temperature configurations where supported.

This is a prompt-level defense. It does not prove resistance to prompt injection, verify cited evidence, or prevent all misleading proposals. The model's output must still be checked and reviewed.

## Output handling

[Strict JSON parsing](../backend/services/model_output.py) accepts a complete JSON object, optionally wrapped in a complete JSON code fence. It rejects duplicate keys, non-finite numbers, trailing material, truncation, excessive nesting, and oversized responses. The code does not invent missing closing characters to salvage an incomplete response.

[Grid conversion](../backend/services/tag_processing/suggestions.py) uses selected-document values for `oldValue`, handles added and removed columns, preserves zero, and applies size bounds. A missing citation remains missing. A source label is not evidence validation: the analyst still needs to confirm the referenced source supports the proposed value, unit, and period.

Legacy chart CSV and response compatibility paths remain. This is not a claim of complete schema validation across every model-assisted endpoint.

## Operational behavior

Provider requests have finite timeouts and use provider-default safety filters. The generic OpenRouter client has automatic SDK retries disabled; explicit workflow retries remain where they are part of a format-correction strategy. Failure in the async tag job no longer triggers a replay of the entire workflow through a second execution path.

Progress is advisory. Only a job-level result ends the stream; completion of a sub-operation cannot terminate the request. A full progress queue drops advisory events rather than blocking the worker. The terminal result is stored separately.

The review UI escapes cell content and sanitizes rich HTML. Model output does not become executable code or a direct native command.

## What the tests establish

Regression tests cover malformed/truncated JSON, authoritative old values, missing citations, numeric zero, column alignment, table bounds, HTML injection, request correlation, stream framing, cancellation, queue saturation, and terminal-result delivery. These are deterministic software checks using synthetic input and mocked providers.

They do **not** establish extraction accuracy or financial correctness on real filings. A credible model evaluation would need a permissioned corpus with expected values, periods, units, citations, and abstention cases. Useful measures include exact value accuracy, citation support, incorrect changes, unsupported additions, and successful abstention. Cost and latency should be measured per completed task, including retries.

## Configuration

Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` for Gemini. Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` for paths using OpenRouter. Model defaults are historical configuration, not a promise of current provider availability. Never put API credentials in a frontend `VITE_*` variable.
