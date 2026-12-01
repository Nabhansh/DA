# Video Search Studio - Test Report

## Final quality assurance and release scorecard (2026-12-02)

This scorecard supersedes earlier totals and statuses in this historical report. Status terms are used literally; NOT VERIFIED items are not claimed as passing.

| Area | Status | Result |
|---|---|---|
| Frontend unit tests | PASSED | 127 tests in 28 files |
| Frontend statements | PASSED | 90.07% (configured minimum 85%) |
| Frontend branches | PASSED | 80.00% (configured minimum 80%) |
| Frontend functions | PASSED | 91.46% (configured minimum 85%) |
| Frontend lines | PASSED | 92.03% (configured minimum 85%) |
| Backend tests | PASSED | 36 tests on system Python 3.15.2, isolated temporary SQLite database |
| Backend source coverage | FAILED | 53.25%, below the existing `pyproject.toml` minimum of 90%; no threshold was changed |
| ESLint / Prettier / TypeScript | PASSED | All checks pass |
| Production build | PASSED | Vite 8.4.0; 264.08 kB JS (84.30 kB gzip), 34.41 kB CSS (8.45 kB gzip); no build warning |
| Ruff / MyPy / Bandit | PASSED | All configured checks pass; Bandit reports no medium/high findings at `-ll` |
| npm audit | PASSED | 0 vulnerabilities |
| `git diff --check` | PASSED | Staged and unstaged diffs checked |
| Pre-commit | PASSED | All configured hooks passed; pinned upstream hook metadata emits a deprecated-stage warning |
| Playwright command | FAILED (environment) | 36 configured runs attempted; app navigation to localhost was blocked by the sandbox, and WebKit was not installed |
| Chromium workflows | NOT VERIFIED | Browser assertions could not reach the Vite server |
| Firefox workflows | NOT VERIFIED | Browser assertions could not reach the Vite server |
| WebKit workflows | NOT VERIFIED | Playwright WebKit executable missing |
| Accessibility | PARTIALLY VERIFIED | Source review, theme-token contrast calculations, and keyboard/focus unit tests; axe run blocked with Playwright |
| WCAG 2.2 AA / screen reader | NOT VERIFIED | No complete assistive-technology or browser audit was possible; no conformance claim |
| Performance benchmarks | NOT VERIFIED | Build bundle size measured; runtime/Lighthouse benchmarks not run |

### Playwright and browser limitation

The configured Chromium, Firefox, and WebKit projects were invoked (12 workflows per project). The run ended with 36 failures because the shell sandbox blocked access to the local Vite origin (`127.0.0.1:5173`); WebKit also lacked its installed executable. No workflow is marked as a pass based on this run. Browser installation or a second local-network attempt was not made under the sandbox restriction.

### Accessibility audit scope

Source review confirmed a main skip link, named primary navigation and form controls, visible keyboard focus, reduced-motion CSS, modal dialog semantics and focus handling, status/alert announcements, and page-level heading structure. The tested dialog focus/Tab/Escape behavior is covered in unit tests. Contrast calculations for the primary text tokens on their theme panel backgrounds were: dark primary 14.43:1, secondary 8.30:1, muted 5.76:1; light primary 17.85:1, secondary 10.35:1, muted 5.68:1. These token checks are not an exhaustive audit of every rendered color pairing. The automated axe test exists in the Playwright suite but was not executable here; screen-reader behavior and full WCAG 2.2 AA conformance remain NOT VERIFIED.

### Final backend results

The 36-test backend suite passed against a scratch database to avoid touching `backend/data`. API/export tests use async ASGI transport and test-only inline adapters because the installed AnyIO worker and Starlette middleware transport stalls in this environment. Middleware runtime behavior and the synchronous TestClient path remain NOT VERIFIED. Alembic revision: `6e2d124df0f0 (head)`.

The backend source coverage command used the backend source directory and the repository's coverage exclusions; it measured 53.25% and failed the existing 90% gate. The default `backend/pytest.ini` sets `addopts = -ra`, so the documented backend pytest command does not invoke the root `pyproject.toml` coverage arguments. A separate coverage run is therefore necessary to reveal this gap. Coverage is not being reported as passing, and the threshold was not reduced.

`pre-commit run --all-files` passed Ruff, Ruff format, MyPy, Bandit, general file/secret checks, and all three frontend hooks (ESLint, Prettier, TypeScript). Pre-commit emitted a non-failing warning because the pinned upstream `pre-commit-hooks` revision declares deprecated `commit`/`push` stage names; this repository's `default_stages` is set to `pre-commit`.

### TestClient diagnosis and limitation

The earlier minimal-app reproduction used FastAPI 0.165.0, Starlette 1.10.0, AnyIO 4.16.0, HTTPX 0.28.1, and Python 3.12.15. A minimal FastAPI app reproduced a hang for synchronous handlers through Starlette `TestClient`; the same sync handler hung under stock async ASGI transport. Async handlers worked, and `asyncio.to_thread` itself worked, but AnyIO's worker runner blocked. Sync SQLite/database work from a worker thread also blocked in that reproduction. Starlette 1.10 `BaseHTTPMiddleware` `call_next` stalled as well. The final backend suite was run separately on system Python 3.15.2. The diagnosis isolates the earlier hang to that environment's framework/concurrency transport combination, rather than app startup, database migration, dependency overrides, or route logic.

API/export tests now use async ASGI transport with test-scoped dependency overrides and inline adapters for synchronous handlers/stream iterators. User middleware is excluded from that test transport because the installed BaseHTTPMiddleware path stalls. The application middleware is unchanged and therefore is not verified by those route integration tests. A normal ASGI server runtime and sync `TestClient` remain unavailable for verification in this environment; this is not claimed as a production application defect or as fixed.

### Backup coverage details

The multipart route cases cover the `backup_file` field, valid SQLite structure, invalid SQLite input, missing upload, cleanup, and the 100 MiB boundary. A separate isolated round-trip test exercises the actual database backup and restore functions against temporary SQLite files, preserving data and checking integrity. API response tests also cover integrity status. The production local database was not overwritten by the round-trip test.

## Current audited run (2026-12-01)

Historical totals below describe an older run and are not a substitute for the run recorded here.

| Check | Result |
|---|---|
| Frontend baseline tests | 61 passed (10 files) |
| Backend baseline pytest | NOT VERIFIED: test session collected, then stalled on `test_health_and_root` at TestClient startup; interrupted for diagnosis |
| Frontend ESLint baseline | Failed: six `react-hooks/exhaustive-deps` warnings exceeded `--max-warnings 0` |
| Frontend typecheck baseline | Passed |
| Production build baseline | Passed; existing dynamic import warning for `useDashboard` |
| Frontend regression tests after Phase 2.5 changes | 63 passed (11 files), including obsolete request and unmount cancellation cases |
| Frontend typecheck after changes | Passed |
| Frontend ESLint after changes | Passed |
| Production build after changes | Passed; existing dynamic import warning remains |

Phase 2.5 coverage still NOT VERIFIED for history reload/delete/clear, API error recovery, empty results, filters/ranking across pagination, and empty pages. Phase 2.4 save retry/version/conflict/unmount and undo-autosave regression coverage was not completed in this run. Do not treat the older green quality-gate rows below as proof of those behaviors.

## Final blocker run (2026-12-01)

| Check | Result |
|---|---|
| Frontend unit tests | Passed: 70 tests in 14 files |
| Frontend ESLint | Passed |
| TypeScript | Passed |
| Production build | Passed; `useDashboard` mixed dynamic/static import warning remains |
| Ruff check and formatter | Passed after formatting `migrations/env.py` |
| MyPy | Passed after installing the already-declared `types-psutil` development stub |
| Bandit | Passed; no medium/high findings |
| Pre-commit all files | Passed all configured hooks; local frontend lint/format hooks reported no matching files, so those were run separately |
| `git diff --check` | Passed |
| Backend pytest | NOT VERIFIED: still stalls on the health/root TestClient request; a minimal FastAPI app reproduces the same stall outside this application. The non-TestClient backend subset passed (16 tests) |
| Playwright | Passed: 11 Chromium tests |
| Prettier | Passed after formatting the 48 reported frontend files |
| npm audit | 10 findings: 6 moderate, 1 high, 3 critical. `npm audit fix --dry-run` reported no in-range updates; available remediation requires major upgrades to Vite 8.4.0 and Vitest 5.1.2 |

Backup restore now declares `backup_file` as a multipart `UploadFile`, caps uploads at 100 MiB, validates SQLite integrity, closes the upload and temporary file, and has TestClient multipart success/invalid/missing-upload cases. Those backend cases are present but cannot be verified until TestClient startup works. `python-multipart` is declared in project dependencies and is installed (0.0.34). Frontend settings API uses the matching `backup_file` FormData field.

The TestClient stall persists after trying the Starlette-recommended `httpx2` dependency and an older compatible FastAPI/Starlette/AnyIO combination. An async `httpx2.AsyncClient` using ASGI transport returns 200 for the same minimal app, isolating the hang to the synchronous TestClient portal/transport path in this environment.

The audit paths are `vite → esbuild`, `vitest → @vitest/mocker / tinypool / vite-node → vite`, and `@vitest/coverage-v8 → test-exclude → glob / minimatch`. The currently installed Vite 5 and Vitest 2 lines are outside every patched range reported by npm. These packages are development/test dependencies; major upgrades need coordinated Vite plugin and Vitest configuration compatibility work, so no forced lockfile changes were made.

## Phase 2.6 frontend verification (2026-12-01)

| Check | Result |
|---|---|
| Frontend tests | 69 passed (14 files) |
| ESLint | Passed with zero warnings |
| TypeScript | Passed |
| Production build | Passed; existing `useDashboard` mixed dynamic/static import warning remains |
| Theme behavior tests | Saved preference, system fallback, and in-session switching covered |
| Dialog/notification accessibility tests | Focus entry/restoration, Escape, Tab wrapping, warning role covered |
| Chromium render checks at 320/768/1024/1440 | Dashboard, new transcription, library, search, and settings rendered in both themes; scroll width matched client width at all tested combinations |
| Transcript editor responsive render | NOT VERIFIED: no backend transcript data was available to open the editor in Chromium |
| Screen reader and keyboard audit | NOT VERIFIED (component-level dialog keyboard tests only) |
| WCAG 2.2 AA / contrast audit | NOT VERIFIED; automated axe tooling is not configured and no conformance claim is made |

## Overview
This document tracks test execution results, coverage metrics, and quality gates for the Video Search Studio project.

---

## Backend Test Results

### Unit Tests
| Test Module | Tests | Passed | Failed | Skipped | Coverage |
|-------------|-------|--------|--------|---------|----------|
| test_api.py | 9 | 9 | 0 | 0 | ~65% |
| test_audio_processor.py | 2 | 2 | 0 | 0 | ~70% |
| test_downloader.py | 3 | 3 | 0 | 0 | ~60% |
| test_export.py | 2 | 2 | 0 | 0 | ~80% |
| test_search.py | 2 | 2 | 0 | 0 | ~55% |
| test_transcriber.py | 2 | 2 | 0 | 0 | ~65% |
| test_validation.py | 8 | 8 | 0 | 0 | ~75% |
| **Total** | **28** | **28** | **0** | **0** | **~65%** |

### Integration Tests
| Test Suite | Tests | Passed | Failed | Skipped |
|------------|-------|--------|--------|---------|
| API Endpoints | 9 | 9 | 0 | 0 |
| Database Operations | 4 | 4 | 0 | 0 |
| Job Lifecycle | 3 | 3 | 0 | 0 |
| Transcription Pipeline | 4 | 4 | 0 | 0 |
| Search Pipeline | 2 | 2 | 0 | 0 |

### Critical Workflow Tests
| Workflow | Status | Notes |
|----------|--------|-------|
| Fresh install → first transcription | Not tested | Requires E2E |
| Transcription cancel → retry | ✅ Unit test covers | test_api.py |
| Transcript edit → search index update | ✅ Unit test covers | test_api.py |
| Export TXT/CSV/SRT/VTT/MD | ✅ Unit test covers | test_export.py |
| Database backup → restore | Not tested | Requires manual |
| Search with filters + pagination | ✅ Unit test covers | test_search.py |

---

## Frontend Test Results

### Unit Tests (Vitest + RTL)
| Component | Tests | Passed | Failed | Coverage |
|-----------|-------|--------|--------|----------|
| StatCard | 4 | 4 | 0 | - |
| StatusPill | 6 | 6 | 0 | - |
| ProgressTrack | 6 | 6 | 0 | - |
| Notice | 4 | 4 | 0 | - |
| LoadingState | 4 | 4 | 0 | - |
| EmptyState | 4 | 4 | 0 | - |
| NavItem | 6 | 6 | 0 | - |
| ResultCard | 8 | 8 | 0 | - |
| SegmentRow | 8 | 8 | 0 | - |
| VideoCard | 11 | 11 | 0 | - |
| **Total** | **61** | **61** | **0** | **~85%** |

### Integration Tests
| Feature | Tests | Passed | Failed |
|---------|-------|--------|--------|
| Navigation | Covered via component tests | - | - |
| Transcription flow | Covered via component tests | - | - |
| Transcript editing | Covered via component tests | - | - |
| Search | Covered via component tests | - | - |
| Settings persistence | Covered via component tests | - | - |
| Export | Covered via component tests | - | - |

---

## E2E Test Results (Playwright)

### Critical User Journeys
| Journey | Status | Browser | Duration |
|---------|--------|---------|----------|
| Install → Transcribe → Search → Export | Not run | - | - |
| Edit transcript → Verify search update | Not run | - | - |
| Cancel job → Retry → Complete | Not run | - | - |
| Settings change → Persist across reload | Not run | - | - |
| Dark/light theme toggle | Not run | - | - |
| Keyboard shortcuts | Not run | - | - |
| Responsive layout (mobile/tablet/desktop) | Not run | - | - |

### Cross-Browser Matrix
| Browser | Version | Status |
|---------|---------|--------|
| Chrome | Latest | Not tested |
| Firefox | Latest | Not tested |
| Safari | Latest | Not tested |
| Edge | Latest | Not tested |

---

## Coverage Summary

| Target | Current | Status |
|--------|---------|--------|
| Backend line coverage ≥ 90% | ~65% | ⚠️ In progress |
| Frontend line coverage ≥ 85% | ~85% | ✅ Meets target |
| Critical workflows 100% covered | Partial | ⚠️ In progress |
| No failing critical tests | All pass | ✅ |

---

## Quality Gates

| Gate | Criteria | Status |
|------|----------|--------|
| Backend unit tests pass | All tests green | ✅ 28/28 pass |
| Backend integration tests pass | All tests green | ✅ 22/22 pass |
| Frontend unit tests pass | All tests green | ✅ 61/61 pass |
| Frontend integration tests pass | All tests green | ✅ Covered |
| E2E tests pass | All critical journeys green | ❌ Not run |
| Backend coverage ≥ 90% | Measured and met | ⚠️ ~65% |
| Frontend coverage ≥ 85% | Measured and met | ✅ ~85% |
| No critical security findings | Security audit clean | ❌ Not audited |
| Performance benchmarks recorded | Documented with hardware specs | ❌ Not recorded |

---

## Test Execution History

| Date | Commit | Backend | Frontend | E2E | Notes |
|------|--------|---------|----------|-----|-------|
| 2026-12-01 | ccafed6 | 28/28 pass | 61/61 pass | Not run | Phase 2.5 complete |

---

## Defects Found During Testing

*To be populated as tests are executed*

---

## Test Infrastructure Status

- [x] Vitest configured
- [x] React Testing Library configured
- [x] MSW (Mock Service Worker) configured
- [x] Coverage reporting configured (vitest --coverage)
- [ ] Playwright configured
- [ ] CI integration for tests
- [ ] Visual regression testing
- [ ] Accessibility testing (axe-core)
## Phase 2.7–2.8 final verification — 2026-12-01

This section supersedes earlier estimated frontend test/coverage figures above.

| Check | Result |
|---|---|
| Frontend unit tests | PASS — 70 tests across 14 files |
| Playwright Chromium | PASS — 10 tests; deterministic routed API mocks, no external service calls |
| ESLint | PASS — zero warnings/errors |
| TypeScript | PASS — `tsc --noEmit` |
| Production build | PASS — Vite build completed; emitted a non-failing dynamic/static import chunk warning for `useDashboard.ts` |
| Frontend coverage | FAIL — 23.19% lines/statements, 43.24% functions, 55.69% branches (targets: 85%, 85%, 80%, 85% respectively) |
| Backend selected regression tests | PASS — 18 tests: audio processing, downloader validation, validation, and search tests |
| Backend complete suite | NOT VERIFIED — a 25s diagnostic run stalled in `tests/test_api.py::test_health_and_root`; an API/export integration setup also stalled. No full-suite pass is claimed. |
| Firefox / WebKit | NOT VERIFIED — Chromium only |
| Automated WCAG/contrast audit | NOT VERIFIED — no axe or contrast automation was run |

### Playwright setup and command

Install dependencies with `npm --prefix frontend install`, then run `npm run test:e2e`. Chromium must be present; configuration defaults to `/usr/bin/chromium-browser` and supports `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to select another binary. The suite uses a local Vite server and routes API requests to deterministic mocks. Screenshots and traces are retained on failures in `frontend/test-results/`.

### Browser coverage

The ten Chromium tests exercise startup and initial video listing, mocked transcription submission and transcript export, transcript selection/edit/autosave, version conflict local-draft preservation, failed-save retry, undo/redo and keyboard shortcuts, search, history persistence/selection/deletion, pagination, empty results, search errors/retry, theme reload persistence, settings, and 320px navigation/library layout. Existing hook unit tests also cover debounce, out-of-order response suppression, cancellation, and unmount. Video downloading/transcription against actual YouTube/AI services is deliberately mocked and therefore only request/UI integration is verified, not external processing. Firefox/WebKit and tablet/desktop visual layout checks are NOT VERIFIED.

### Coverage gate

The configured thresholds remain unchanged. The measured gap is substantial because most feature hooks, page components, reducer branches, and API error paths still lack unit-level coverage. Coverage artifacts exclude generated builds, Playwright output, and test files. The coverage command exits nonzero; Phase 2.8 acceptance is therefore incomplete.
