# Development

## Local example and checks

The command-line sample needs Python 3.12. Use Node.js 22.22 or a newer 22.x release for the task pane and browser demo. With nvm, run `nvm install` from the repo root to select the version in [`.nvmrc`](../.nvmrc).

```sh
git clone https://github.com/eliasDow/diamyn-public.git
cd diamyn-public
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.lock.txt
python -m pip install --no-deps -e backend
python tools/demo.py --output dist/updated.pptx
```

On Windows, create the environment with `py -3.12 -m venv .venv` and activate it in PowerShell with `.\.venv\Scripts\Activate.ps1`. Choose a fresh filename for each export.

The sample posts the [CSV](../examples/synthetic-income.csv) and a table from the [presentation](../examples/quarterly.pptx) through Flask’s test client. It uses a temporary SQLite database. Revenue should change from `$100.00` to `$120.00`. Operating margin should stay at 18%.

The default [sample model](../tools/demo_model.py) runs locally, even if a provider key is set. To test Gemini instead, set `GEMINI_API_KEY` in your shell and run `python tools/demo.py --gemini`. This sends the sample to Gemini and can make up to three billable calls. The script prints the actual searches and checks the saved edit against the expected result. Set `GEMINI_MODEL` to override the default.

```sh
npm ci --prefix frontend --ignore-scripts
python -m pip check
make check
make addin
```

`make check` runs the frontend tests and production build, Python tests, formatting checks, the [publication scan](../tools/check_publication.py), and the command-line example. The scan checks Git-visible paths and a limited set of credential patterns. `make addin` uses the .NET 8 SDK to test native edit planning without Office.

## Browser demo

Run `python tools/demo.py --preview` after installing both sets of dependencies. Open [localhost:4173](http://127.0.0.1:4173). The first build downloads the Python runtime dependencies and verifies the wheels against the Pyodide lock file.

The [public demo](https://eliasdow.github.io/diamyn-public/) serves the same build from GitHub Pages. A [web worker](../frontend/src/playground.worker.ts) runs the [Python workflow](../tools/playground.py) in Pyodide. It creates a CSV from the two source inputs, searches it and returns a proposal to the task pane’s review component. The [file writer](../tools/demo_deck.py) replaces text runs in the bundled slide after approval. It supports only this fixture.

To repeat the CI browser check locally, run these commands from the repo root.

```sh
npm run build:demo --prefix frontend
(cd frontend && npx playwright install --only-shell chromium)
npm run check:demo --prefix frontend
```

## Live task pane

The API reads process environment variables. [backend/.env.example](../backend/.env.example) lists the settings. The server does not load this file automatically.

1. Set up a Firebase project with email and password authentication. Use the same project for the server and the web app. Configure application default credentials for the server. If using a credentials file, keep it outside the repository and set `GOOGLE_APPLICATION_CREDENTIALS` to its path.
2. Set `GEMINI_API_KEY` in the server environment. Set `GEMINI_MODEL` to a model available to that account. Without a key, authenticated workspace and file operations remain available. A search request can make up to three billable calls. Use synthetic files for testing.
3. Copy [frontend/.env.example](../frontend/.env.example) to `frontend/.env.local` and fill in the Firebase web app values. Keep server credentials out of `VITE_*` variables. Vite includes those values in client code.
4. Start the API in the activated environment. Start Vite in a second terminal.

```sh
python -m flask --app 'diamyn.app:create_app()' run --host 127.0.0.1 --port 8080
```

```sh
npm run dev --prefix frontend
```

Open [localhost:3000](http://localhost:3000) for sign-in and workspace management. A standalone browser uses a default workspace. Tagging a selection and updating the active presentation require the Windows host. For a different origin, update `DIAMYN_ORIGINS` on the server and `VITE_API_BASE_URL` in the frontend. The production build expects the task pane at `/ppt/`.

### PowerPoint for Windows

Install Visual Studio 2022 with Office development tools, the .NET Framework 4.7.2 targeting pack, the VSTO runtime, WebView2, and desktop PowerPoint. Embedded chart updates also require Excel.

1. Open [DiamynPowerPointAddIn.sln](../addin/DiamynPowerPointAddIn.sln) and restore its NuGet packages. Select a local test certificate under the project's signing settings. CI creates its own temporary certificate in the [Windows build](../.github/workflows/quality.yml).
2. Start the API and Vite. The host defaults to `http://localhost:3000`. Set `DIAMYN_APP_URL` before starting PowerPoint to use a different trusted HTTPS origin or an HTTP loopback address.
3. Start debugging with F5. Open a saved copy of the example deck in Normal view. Choose **Home → Open Diamyn** and sign in.
4. Select the table and choose **Content → Create Tag**. Upload the CSV, check its box, then choose **Link selected** on the tag. You can also drag the file onto a tag. Open the tag and choose **Unlink** to remove a link while keeping the file in the workspace.
5. Attach the tag in chat and ask “Update revenue from the report.” Check the amount and reference, then select **Update in PowerPoint**.

Saved presentations use a workspace key derived from the full path. Moving or renaming a file, saving an unsaved deck, or upgrading from an older filename-based key can open a new workspace. Reopen the pane and tag the selection again. Existing workspace records stay in the database. There is no automatic migration from the retired hosted product.

## API-only development

For a local single-user API without Firebase, set the following variables in a private shell before starting Flask. Keep the service on loopback. Send the token in the `Authorization` header using the Bearer scheme. Live proposal generation still requires the model key.

```sh
export DIAMYN_AUTH_MODE=development
export DIAMYN_DEV_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
```

Upload a multipart `file` to `POST /sources`. The [parser](../backend/src/diamyn/sources/ingest.py) accepts CSV, XLSX, UTF-8 text or Markdown, and PDFs with extractable text. It uses cached workbook values and has no OCR or formula calculation engine.

Use the returned source ID in `POST /proposals`. Add `?stream=true` for server-sent progress events. The following request matches the example slide.

```json
{
  "presentation_id": "quarterly",
  "revision": "first-review",
  "instruction": "Update revenue from the report.",
  "source_mode": "search",
  "source_ids": ["source-id-from-upload"],
  "shapes": [{
    "slide_id": 256,
    "shape_id": 2,
    "kind": "table",
    "cells": [["Metric", "2025"], ["Revenue", "$100.00"], ["Operating margin", "18%"]]
  }]
}
```

Use `GET /sources/<id>` and `GET /proposals/<id>` to inspect stored records. A shape can supply its own `source_ids` subset. An empty list explicitly excludes all documents for that shape.

## Storage and container

SQLite stores extracted passages and account-scoped records in `.diamyn-data/` by default. Raw uploads are parsed in memory. Deleting a workspace file removes its tag links. Saved proposals and immutable source versions remain available for review.

```sh
docker build -t diamyn-api backend
docker run --rm -p 127.0.0.1:8080:8080 -v diamyn-data:/data diamyn-api
```

Check `GET /health` for startup. The container needs the same runtime credentials as Flask for authenticated use. Keep one server process because upload reservations and proposal slots live in memory. The default limit is four proposal workers. Restarting the process loses in-flight jobs.
