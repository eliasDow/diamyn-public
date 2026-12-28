# Desktop and provider verification

[CI](https://github.com/eliasDow/diamyn-public/actions/workflows/quality.yml) builds the Windows add-in and runs the offline tests. The following checks still need desktop Office and live service credentials. Use synthetic data and record the commit, Office versions, and observed results when running them.

## PowerPoint for Windows

Start with the [local setup](DEVELOPMENT.md#powerpoint-for-windows), a copy of the [sample deck](../examples/quarterly.pptx), and its [CSV](../examples/synthetic-income.csv).

- [ ] Update revenue. Confirm the value becomes `$120.00`, remains bold, green, and right-aligned, and the cell fill, borders, and 18% margin stay unchanged. Save and reopen the deck.
- [ ] Update two numbers in a text box with different fonts, bold words, and a paragraph break. Inspect the unchanged runs and the replacement styles.
- [ ] Update a point in an embedded chart. Check its series color, labels, worksheet number format, and persistence after reopening. Try to overwrite a formula and confirm the host refuses the edit.
- [ ] Duplicate and reorder slides, then switch slides before applying. Confirm only the originally tagged shape changes. Repeat with two same-named decks in different folders.
- [ ] In separate trials edit the target, delete the shape, delete the slide, and use Save As. Check that a stale proposal cannot change another target.

## Firebase and Gemini

- [ ] Run `python tools/demo.py --gemini` with a configured key. Record the model, searches, cited value and any failure. The SDK test in CI uses mocked replies.

- [ ] Sign in, create a workspace, link the CSV, and request a revenue update. Check the live search result, source location, and stored proposal. Test a missing metric and inspect any question or unsupported claim.
- [ ] Remove the linked file and reopen the workspace. Check the tag and chat attachments. Sign out and verify a second account cannot read the first account's proposals or history.
