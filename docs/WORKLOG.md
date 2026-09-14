# Backend rewrite and verification

Verified on 2026-09-13 with Python 3.12 and Node.js 22 on macOS.

The backend now has one typed proposal workflow, immutable extracted source versions, local SQLite storage, and bounded streaming. The old tag coordinator, competing generation engines, cloud file-service variants, admin/access-code routes, and cloud-drive integrations were removed. Original repositories outside this showcase were left unchanged.

The frontend's active upload, workspace, tag, conversation, autocomplete, and text-refinement contracts are retained through adapters. Direct Firestore profile writes and unused API wrappers were removed. The source picker reflects the supported formats. The README and architecture diagram describe the replacement implementation.

| Check | Result |
| --- | --- |
| Backend tests in a clean dependency environment | 67 passed |
| Frontend tests | 219 passed across 20 files |
| Strict TypeScript | Passed |
| Ruff and Prettier | Passed |
| Production frontend build | Passed |
| Installed Python dependency consistency | No broken requirements |
| Synthetic API demo | Upload, generate, validate, persist, and retrieve passed |
| Gunicorn application configuration | Passed |
| Local documentation links | All targets exist |
| Source publication scan | No findings |

Backend tests run the actual parsers, SQLite store, request handlers, and validator. Gemini is replaced by a scripted model for workflow tests; a separate transport test exercises the installed SDK's request serialization without a network call. Validation cases include a known limitation where a cited number belongs to the wrong metric.

The retired backend's 403-test suite primarily exercised removed modules and was replaced by tests of the new contracts. Test counts do not imply equivalent feature coverage: cloud-drive import, access-code administration, legacy continuation state, and the old update engines are intentionally absent.

The native Windows add-in was not compiled or exercised on macOS. Live Firebase authentication, Gemini output quality, PowerPoint application, and Docker execution were not verified. The frontend build still reports a large shared bundle. Source references require review, and the input revision is not a complete host-side stale-edit check.

This change publishes source; it does not deploy a hosted product. No autonomous agent loop or repository-wide license grant was added.
