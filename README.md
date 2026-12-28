# Diamyn

[**Try the live demo**](https://eliasdow.github.io/diamyn-public/) · [Windows setup](docs/DEVELOPMENT.md#powerpoint-for-windows) · [Architecture](docs/ARCHITECTURE.md) · [CI](https://github.com/eliasDow/diamyn-public/actions/workflows/quality.yml)

Diamyn is a PowerPoint add-in for Windows that updates financial slides from spreadsheets and reports. Select a table, chart, or text box, link its source files, and ask for the new figures. Once you approve an edit, Diamyn writes it into the original slide object.

Enter `147.5` for revenue in the demo and click **Review**, then **Update slide**. PowerPoint’s original table stays editable. The new value, `$147.50`, keeps the cell’s bold green type, alignment, fill, and borders.

[![The demo compares the original slide with a proposed revenue update and its source cell.](docs/assets/review.png)](https://eliasdow.github.io/diamyn-public/)

The demo runs in your browser. A [small local classifier](tools/demo_model.py) recognizes requests about revenue and operating margin. It uses the same Python search and validation code as the add-in.

## Inside the add-in

Gemini chooses which linked files to search and what to look for. It can try a different term after a miss, revise a rejected edit, or ask for missing data. The [Python agent](backend/src/diamyn/proposals/generate.py) stops after three model calls.

The [TypeScript pane](frontend/src/services/chat/proposal.ts) shows the old value, proposed value, and citation. The [validator](backend/src/diamyn/proposals/evidence.py) checks the amount. You still have to check the metric. For example, [this test](backend/evals/cases.json) shows how an expense of `120` can pass a numeric check for revenue of `120`.

The [C# add-in](addin/Services/PowerPointSession.cs) checks the target and its contents again before writing. It edits [text ranges](addin/Services/FormattedText.cs) inside existing shapes and cells. For charts, it updates the [embedded Excel worksheet](addin/Services/ChartWorksheet.cs).

The original hosted service has shut down. This repo pairs the original add-in and task pane with a [rewritten backend](docs/PROVENANCE.md).

[Run the sample locally](docs/DEVELOPMENT.md#local-example-and-checks) · [API setup](docs/DEVELOPMENT.md#api-only-development) · [Desktop checks](docs/TODO.md)
