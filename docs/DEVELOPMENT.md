# Development

Use Python 3.12 and Node.js 22. The backend runs without a cloud database. The browser task pane still uses Firebase Authentication; the native add-in requires Windows and desktop PowerPoint.

## Install and test

From the repository root:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.lock.txt
python -m pip install --no-deps -e backend
cd frontend
npm ci --ignore-scripts
cd ..
make check
python tools/demo.py
```

The dependency snapshot includes test tools. To resolve dependencies from the package declarations instead, use `python -m pip install -e './backend[dev]'`. The demo exercises real HTTP handlers, parsing, validation, and SQLite through Flask's test client with a scripted model. Its temporary data is removed on exit. It does not call Gemini or open PowerPoint.

## Run the backend

Copy values from [`backend/.env.example`](../backend/.env.example) into your shell or environment manager. Configuration is read from environment variables; the backend does not implicitly load a `.env` file.

For a local API-only session:

```sh
export DIAMYN_AUTH_MODE=development
export DIAMYN_DEV_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
export GEMINI_API_KEY='your-provider-key'
export GEMINI_MODEL='a-model-available-in-your-account'
flask --app 'diamyn.app:create_app()' run --port 8080
```

Send `Authorization: Bearer $DIAMYN_DEV_TOKEN`. Development authentication uses one local owner; it is not a user-account system. The default mode is Firebase: configure application default credentials and send a valid Firebase ID token. Missing credentials never grant anonymous access. Without a model key, source/workspace operations still work and proposal generation returns an unavailable error.

Data defaults to `.diamyn-data/`, which Git ignores. Set `DIAMYN_DATA_DIR` for another location. Back up the SQLite database if you need to retain uploaded evidence or proposals.

## API

| Endpoint | Purpose |
| --- | --- |
| `POST /sources` | Upload a multipart `file`; returns immutable passages and a source ID |
| `GET /sources/:id` | Read your extracted source |
| `POST /proposals` | Generate and save a validated proposal |
| `POST /proposals?stream=true` | Same workflow with SSE progress and a terminal result |
| `GET /proposals/:id` | Read your saved proposal |
| `/userWorkspaces/...` | Task-pane workspace, file-link, tag, and conversation associations |
| `/conversations/...` | Conversation and message persistence |

`POST /proposals` accepts:

```json
{
  "presentation_id": "deck-1",
  "revision": "snapshot-1",
  "instruction": "Update revenue from the attached source.",
  "source_ids": ["source-id-returned-by-upload"],
  "shapes": [{
    "slide_id": 256,
    "shape_id": 2,
    "kind": "table",
    "cells": [["Metric", "2025"], ["Revenue", "100"]]
  }]
}
```

A shape may include `source_ids` to restrict it to a subset of the request's sources. Responses contain cell/text edits, authoritative old values from the request snapshot, source references, questions, and review warnings. Source IDs and proposal IDs are scoped to the authenticated owner.

The task pane's `/tag-chat`, `/tag-chat/stream`, `/autocomplete`, `/text-refine`, and two-step upload routes are compatibility adapters. They do not select alternate generation engines. For follow-up questions, send a new request with the selected shapes, sources, and answer in the instruction; the old continuation cache is retired.

## Frontend and native host

Copy [`frontend/.env.example`](../frontend/.env.example) to `frontend/.env`, supply your Firebase web-app configuration, and set the API URL to this backend. Run `npm run dev` in `frontend/`. Browser and Office.js adapters have fewer capabilities than the Windows COM host.

Build the C# solution in [`addin/`](../addin/) on Windows with the VSTO and WebView2 prerequisites installed. Configure the allowed task-pane origin as described in the add-in source. Verify selecting shapes, reviewing proposals, and applying table/chart/text changes in desktop PowerPoint. No native build or COM verification was performed on macOS.

## Container

```sh
docker build -t diamyn-api backend
docker run --rm -p 8080:8080 --env-file backend.env -v diamyn-data:/data diamyn-api
```

The image uses one Gunicorn process with eight request threads and up to four proposal workers by default. Upload reservations and jobs are in-process; do not increase Gunicorn workers without replacing those components with shared state. Jobs are not durable across restarts. The Dockerfile is provided for local packaging; this rewrite was not deployed to a hosted service.
