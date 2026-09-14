# Development

## Requirements

- Python 3.12.
- Node.js 22 and npm.
- For native integration: Windows, desktop PowerPoint, Visual Studio with Office/VSTO development tools, and the WebView2 runtime.
- For live API work: your own Firebase, Google Cloud storage/Firestore configuration, and model-provider credentials. OAuth integrations require your own application registrations.

## Credential-free walkthrough

From the repository root:

```sh
python3 tools/demo.py
python3 tools/check_publication.py
```

The demo invokes pure application modules with synthetic data. It requires neither a model call nor PowerPoint.

## Frontend

```sh
cd frontend
npm ci --ignore-scripts
cp .env.example .env
npm run dev
```

Supply your own Firebase settings in `.env` for authentication. The dev server uses `http://localhost:3000`; API requests default to `http://localhost:8080`. Browser mode provides fallback/demo host behavior and does not grant access to an actual presentation.

```sh
npm run typecheck
npm run test:run
npm run format:check
npm run build
```

Production output is in `frontend/dist/ppt`, using `/ppt/` as its asset base. `npm run build:dev` uses the development base. The Office.js script in the HTML entry points loads from Microsoft's hosted library.

## Backend

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.lock.txt
cd backend
cp .env.example .env
python -m pytest
python -m ruff check .
python -m ruff format --check .
```

`requirements.lock.txt` records the exact runtime and test dependency versions checked for this snapshot. The shorter requirements files describe direct dependencies for future updates.

Run pytest from `backend/` so its configuration and import roots apply. Tests use mocks and explicit local test credentials; they do not validate a live provider or cloud account. Some historical integration cases remain skipped and report their reasons.

For a configured local API:

```sh
flask --app app run --port 8080
```

Normal requests use Firebase Bearer authentication. `ENVIRONMENT=ephemeral` additionally permits configured Basic credentials for legacy testing; it does not permit anonymous requests. Do not use that setting for a public service. Credentials and provider configuration belong in ignored environment files, not source.

## Windows host

Restore the NuGet packages from `addin/packages.config`, then open `addin/DiamynPowerPointAddIn.csproj` in Visual Studio. Start the frontend on the same Windows machine, set `DIAMYN_APP_URL=http://localhost:3000`, and start PowerPoint through the VSTO project. HTTPS is required for non-loopback application URLs.

Signing keys and installers are intentionally absent. Manifest signing is disabled when no `ManifestKeyFile` is supplied; distribution requires your own signing configuration. Host source changes need a Windows build and manual integration pass: select shapes, inspect content, request a proposal, apply to the intended target, revert where supported, and exercise simultaneous requests and a closed presentation.

The macOS cleanup validates TypeScript, Python, and protocol behavior with test doubles. It does not compile VSTO or exercise COM.

## Quality commands

With the Python virtual environment active and frontend dependencies installed, run `make check` at the root. `make format` applies Prettier and Ruff. GitHub Actions repeats frontend and backend checks; it does not deploy the product.
