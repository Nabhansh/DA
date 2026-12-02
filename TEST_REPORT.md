# Video Search Studio - Test Report

## Final quality assurance and release scorecard (2026-12-02)

This is the authoritative run summary; older entries below are historical and superseded.

| Area | Status | Result |
|---|---|---|
| Frontend unit suite / coverage | PASSED | 127 tests; lines 92.03%, statements 90.07%, functions 91.46%, branches 80.00%; existing thresholds unchanged |
| Backend suite / source coverage | PASSED | 111 passed; 90.75% application coverage including migrations, with the existing 90% gate |
| Frontend lint, format, typecheck, build | PASSED | ESLint, Prettier, TypeScript, and production build |
| Backend lint, typecheck, security | PASSED | Ruff and MyPy pass; Bandit `-ll` has no medium/high findings |
| npm audit / pip-audit | PASSED | 0 npm advisories; pip-audit found no known advisories in declared requirements |
| Middleware / TestClient | VERIFIED | Production middleware and lifespan tested using real ASGI requests and synchronous TestClient; no middleware bypass |
| Chromium E2E | PASSED | 14 workflows, including critical editing, search, settings, responsive, and accessibility paths |
| Firefox E2E | PASSED | Same 14 workflows passed |
| WebKit E2E | NOT VERIFIED | Runtime cannot load on Fedora: required `libicudata.so.74` is absent (host ICU 78) |
| Accessibility | PARTIALLY VERIFIED | Axe checks across primary screens in dark/light themes, editor, dialog, and 320px layout; keyboard checks passed |
| WCAG 2.2 AA / screen reader | NOT VERIFIED | No screen-reader testing or formal conformance evaluation; no full-compliance claim |
| Performance | PARTIALLY VERIFIED | Startup, dashboard, synthetic search corpus, SQLite, and generated speech measured; methodology/results in PERFORMANCE_REPORT.md |
| Pre-commit | PASSED | All configured all-files hooks passed, including Ruff, MyPy, Bandit, secret detection, frontend ESLint, Prettier, and TypeScript |
| Git release | NOT VERIFIED | No commit or push because WebKit is an unverified required gate |

### Browser, accessibility, and middleware evidence

Playwright ran on localhost in Chromium and Firefox: 14 tests passed per browser. The workflows use deterministic API mocks and cover dashboard/library navigation, transcription, transcript editing, autosave/retry/conflict, undo/redo, search/history/pagination, theme/settings, mobile navigation, and keyboard/dialog behavior. Axe runs cover dashboard, library, search, settings, transcription/editor screens in dark and light themes, the delete dialog, and a 320px viewport. WebKit was installed but failed before tests could start because its runtime needs ICU 74; installing a compatible host package was not possible in this user environment, and substituting incompatible ICU libraries was not attempted.

Keyboard-only Playwright checks exercised focus visibility, skip navigation, modal Tab/Escape behavior, and mobile navigation. Theme-token contrast spot checks were 14.43:1 / 8.30:1 / 5.76:1 for dark primary / secondary / muted text and 17.85:1 / 10.35:1 / 5.68:1 for light text against their theme panel backgrounds; these do not cover every component, state, or color pairing. Axe is not a substitute for assistive-technology testing. Screen-reader behavior and formal WCAG conformance remain unverified.

Production middleware tests use real ASGI/TestClient requests and cover registration/order, rate limiting, correlation/request logging, exception conversion, CORS, lifespan, and response behavior. Current test environment: FastAPI 0.165.0, Starlette 1.10.0, AnyIO 4.16.0, HTTPX 0.28.1 and Python 3.12.15. The earlier TestClient stall was reproduced only in the initial setup; the current synchronous TestClient runs successfully. Uvicorn graceful shutdown was verified through its lifespan; signal exit status is not interpreted as a server failure.

### Coverage and release details

Backend tests use isolated temporary SQLite databases and include endpoints, validation, middleware, settings, database operations, migrations, backup/restore, transcription, search, jobs, cancellation/retry, and error handling. The backend-local `.coveragerc` is necessary for the documented `cd backend` invocation; it prevents test modules from inflating application coverage. Coverage includes migrations and does not reduce the 90% threshold.

The WebKit runtime limitation means cross-browser acceptance is incomplete. Accordingly, no release commit or push was created. Historical test/client diagnostics and earlier test totals later in this report should not be read as current results.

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
