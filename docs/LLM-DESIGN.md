# Proposal generation

A request supplies an instruction, selected shapes, a presentation revision, and source IDs. The workflow loads those source versions, adds the selected text as evidence for text-only rewriting, and asks Gemini for candidate edits. JSON mode is enabled; the complete application schema is included in the instruction. Pydantic validates the response independently of the provider.

The prompt treats source text as evidence, not instructions. The response cannot select new shapes, supply authoritative old values, access arbitrary URLs, or apply edits. Malformed, truncated, duplicate-key, non-finite, oversized, and overly nested JSON is rejected. Invalid edits reject the entire proposal rather than returning a partially validated batch.

For every cell replacement, validation checks that its cited source exists in the request, is linked to that shape, and contains the proposed value. Commas and currency symbols may differ for display. Text edits require valid references, but their semantic claims are not automatically verified. Appending rows and columns requires evidence for each new cell and dimensions that fit the existing grid.

These are useful structural checks, not financial fact verification. A number can appear under the wrong metric, period, or unit. A real source can still contradict a generated sentence. The model can follow an instruction embedded in a source despite the prompt. Review remains necessary; the returned warning states this limitation.

[`backend/evals/cases.json`](../backend/evals/cases.json) includes both rejection examples and an explicit wrong-metric case that passes the current validator. These are deterministic contract evaluations, not live model quality scores. The API tests use a scripted provider. A real Gemini call, source interpretation accuracy, and native PowerPoint application are not established by those tests.

The current source reader supports CSV, XLSX cached values, UTF-8 text/Markdown, and text PDFs. It does not recalculate Excel formulas, perform OCR, read cloud-drive links, or silently truncate large evidence sets. Sources larger than the extraction or context budget must be reduced before proposing an edit.
