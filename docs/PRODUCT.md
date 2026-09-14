# From source documents to slide updates

Financial presentations combine many kinds of information: reported values, period labels, units, calculated metrics, narrative commentary, and charts. Updating them requires more than generating fluent text. A useful assistant needs to know which source supports a value and where that value belongs in the presentation.

Diamyn's product approach was to keep the analyst in PowerPoint. A task pane connects selected slide content to supporting files, presents a proposed change, and lets the user apply it through the host integration.

## A concrete example

Imagine a quarterly presentation whose revenue table still says `$100m`. A newly attached report says `$120m`, while the source gives no new operating-margin figure. The desired behavior is specific:

- Propose the supported revenue change.
- Show the existing value from the presentation alongside the proposed value.
- Include the source reference when one is supplied.
- Leave the unsupported margin figure alone.
- Let the user inspect the proposal before writing to the slide.

The [synthetic example](../examples/quarterly-update.json) makes this behavior inspectable without a cloud account. The [demo](../tools/demo.py) uses the same transformation module as the application. It intentionally includes a wrong model-supplied old value to demonstrate why document state belongs outside the model's authority.

## What the implementation contains

The UI includes conversations, tagged slide context, linked files, streaming progress, table and chart proposals, text refinements, and apply/revert interactions. The Python API handles document and spreadsheet processing, conversations, file access, authentication, and LLM orchestration. The Windows add-in bridges the web UI to native PowerPoint operations through COM.

This is a product archive, not a claim that every pathway is production-ready today. Provider models, cloud credentials, Office versions, and external OAuth integrations have independent lifecycles. The original runtime infrastructure is not part of this repository.

## The product decisions expressed in code

**Context is selected.** Tags link a request to a subset of slide content and supporting files. That is easier to inspect than an opaque whole-deck request, although the backend still contains several generations of extraction and update strategies.

**The proposal is visible.** Table rendering distinguishes the original cell from the proposed value. This provides a review surface for errors in extraction, period matching, units, or model reasoning.

**The host is an explicit boundary.** The UI talks to a platform adapter rather than directly reaching into a COM object. The same application can select a Windows bridge, Office.js, or browser fallback, with different capabilities.

**Progress has its own channel.** Long-running work can report stages without coupling the worker's completion to the speed of the user's browser.

## What this archive demonstrates

The work spans product interaction, web application state, asynchronous API design, document processing, model orchestration, and native Office integration. The cleanup emphasizes readable seams and behavior checks over claims about adoption, time saved, or extraction accuracy. No customer counts, commercial outcomes, or model-quality benchmarks are asserted here.
