# Cleanup and verification record

Verified on 2026-09-06 using Node.js 22 and Python 3.12 on macOS.

## Outcome

A curated source archive with substantial code refactoring, a product and engineering walkthrough, a synthetic runnable example, reproducible dependency snapshots, and CI. The original repositories were left unchanged. This directory is initialized as a fresh Git repository, with files staged for review and no commit or remote configured. See [SOURCE-MANIFEST.json](../SOURCE-MANIFEST.json) for provenance and major modifications.

## Validation

| Check | Result |
| --- | --- |
| Root `make check` | Passed |
| Strict TypeScript | Passed; production build includes it |
| Frontend tests | 219 passed across 20 files |
| Backend tests in a fresh virtual environment | 403 passed, 7 historical cases skipped |
| Prettier | Passed |
| Ruff lint and formatting | Passed |
| Production frontend build | Passed |
| Python dependency consistency | No broken requirements |
| npm dependency audit after updates | No known vulnerabilities reported |
| pip-audit of pinned backend dependencies | No known vulnerabilities reported |
| Source publication scan | No findings |
| Local documentation links | No broken links |
| C# project source/resource references | No missing included files |
| Showcase artwork | Inspected in the browser |

The test suites use mocks for providers, cloud services, and host operations. Passing tests do not establish live extraction accuracy or native PowerPoint correctness. CI is supplied but has not been run on GitHub as part of this local work.

## Remaining archive limitations

- VSTO compilation and COM apply/revert behavior require Windows with PowerPoint. They were not executed on macOS.
- Live Firebase, Google Cloud, OAuth, and provider flows require the owner's infrastructure and credentials.
- The production build reports a large shared bundle; lazy loading and further UI decomposition remain potential performance work.
- The backend suite reports legacy `datetime.utcnow()` deprecations. They do not fail these checks; timestamp migration should preserve compatibility with existing stored dates.
- Seven pre-existing cases remain skipped with reasons in their decorators. The five route authorization tests previously skipped due to anonymous test access now run and pass.
- Model proposals and source labels still require human review. The application is not presented as an autonomous PowerPoint agent.
- No public deployment, repository visibility change, or new license grant was made.

## Notable fixes

The cleanup removed a TypeScript build bypass, stale APIs and unused code, duplicate transport logic, uncorrelated native responses, truncated-JSON repair, fabricated default citations, whole-job retries after async failure, anonymous test-environment access, cross-user storage reads, inconsistent upload paths, old hosted-app fallbacks, unused dependencies, and verbose content logging. Regression tests cover the new boundaries and transformations.
