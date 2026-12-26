# Diamyn review checklist

## Goal

Make Diamyn easy to evaluate as a public portfolio project. A reviewer should be able to run a credential-free example, trace one edit from a source document to a PowerPoint shape, and understand which decisions still require a person. Keep the hosted product’s retirement and the scope of the rewritten backend clear.

## Checkpoint

[The last code change](https://github.com/eliasDow/diamyn-public/commit/a13046ac58c3674b321f2745d3aa1b415c63f3af) passed [GitHub Actions](https://github.com/eliasDow/diamyn-public/actions/runs/51898397971). The local run passed 211 frontend tests and 79 backend tests.

- [x] Remove the retired access-code flow and cover workspace startup, failure, and sign-out.
- [x] Check signed amounts, percentages, blank replacements, and which sources each shape may cite.
- [x] Consolidate uploads and test table, chart, and text review against a mock PowerPoint host.

## 1. Start with native edits

The task pane sends slide IDs. The Windows host can still use the current slide or an outdated slide index. Shape IDs can repeat across slides.

- [ ] Trace `UPDATE_TABLE`, `UPDATE_TEXT_SHAPE`, and `INSERT_CHART_DATA` from [DiamynTaskPane.cs](../addin/DiamynTaskPane.cs) into the [PowerPoint services](../addin/Services/). Resolve a supplied slide ID first. If the target is gone, stop the edit and tell the user.
- [ ] Recheck the presentation and selected content before writing. If a user changed the target after generating the proposal, ask them to refresh it.
- [ ] Propagate table write failures to the task pane. Remove unused local-file search, the obsolete backend client, and placeholder formatting methods.
- [ ] Build the add-in on Windows. With two similar slides, switch slides, reorder them, edit the target, then delete it in separate trials. Verify each shape type updates only the intended target or reports a conflict.

## 2. Make the project easy to review

- [ ] Lead the [README](../README.md) with the [offline demo](../tools/demo.py), its actual output, and links to the validator and review UI. Trim repeated product history and stale setup instructions.
- [ ] Explain why a matching value can still refer to the wrong metric, period, or unit. Show where the reviewer checks the citation.
- [ ] Verify that deleting a linked file leaves no stale references in saved tags or the task pane. Add a regression test.
- [ ] Check tracked files for credentials, local databases, and build artifacts. Confirm the publication check catches a tracked environment file.

## 3. Verify before sharing

- [ ] Follow the [setup guide](DEVELOPMENT.md) from a clean clone with Python 3.12 and Node 22. Run `python tools/demo.py` and `make check`. Confirm the example matches the README and CI passes on the final commit.
- [ ] Record what was tested in Windows PowerPoint and with live Firebase and Gemini. Keep any unverified paths explicit. The offline demo uses a scripted model.
