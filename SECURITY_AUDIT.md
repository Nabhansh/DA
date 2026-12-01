# Video Search Studio - Security Audit

## Final dependency, static-analysis, and release audit — 2026-12-02

### npm dependency audit

`npm audit` before remediation reported 10 findings: 3 critical, 1 high, and 6 moderate. The affected dependency paths were concentrated in the Vite/Vitest development toolchain, including Vite/esbuild, Vitest's mocker and worker packages, the Vite node runtime, and the coverage provider's `test-exclude`/glob/minimatch dependencies.

Remediations:

- Vite upgraded from 5.x to 8.4.0.
- Vitest and `@vitest/coverage-v8` upgraded from 2.x to 5.1.2.
- `@vitejs/plugin-react` upgraded from 4.x to 6.3.0 for Vite 8 compatibility.
- `@testing-library/dom` made an explicit dev dependency so existing React Testing Library tests resolve their required peer package.
- Vitest config now imports `defineConfig` from `vitest/config`, and the jest-dom setup uses the Vitest entry point. React 18 runtime dependencies were retained.

Node.js 22.23.1 satisfies Vite 8's `^20.19.0 || >=22.12.0` requirement and Vitest 5's `^22.12.0 || ^24.0.0 || >=26.0.0` requirement. The React plugin peer range was checked against Vite 8; the final frontend suite and production build pass.

Post-upgrade `npm audit`: **0 vulnerabilities**. No npm vulnerability remains to document by package/severity. The initial major upgrade attempt was rejected by npm's stale installed-tree peer resolution; package metadata confirmed Vite 8 / plugin-react 6 / Vitest 5 compatibility before using legacy peer resolution to regenerate the tree. No `npm audit fix --force` was used.

### Python static security check

Bandit (`.venv/bin/bandit -ll -c pyproject.toml -r backend`) completed successfully with no medium or high findings. It reported four low-severity issues; the configured threshold is `-ll`, and no Bandit suppressions or quality rules were added during this work.

### Final verification status

- `npm audit` — PASSED, 0 vulnerabilities.
- Frontend unit tests — PASSED, 127 tests in 28 files; coverage: 90.07% statements, 80.00% branches, 91.46% functions, 92.03% lines.
- Backend pytest — PASSED, 36 tests with isolated SQLite storage.
- Backend source coverage — FAILED, 53.25% against the existing 90% project threshold; this remains a release blocker and no commit will be created.
- ESLint, Prettier, TypeScript, production build, Ruff, MyPy, and Bandit — PASSED.
- Playwright — attempted across Chromium, Firefox, and WebKit; cross-browser validation is NOT VERIFIED because localhost navigation was blocked by the shell sandbox and WebKit was not installed.
- Accessibility — PARTIALLY VERIFIED. Source checks, primary text-token contrast calculations, and dialog keyboard/focus unit tests were performed; axe and screen-reader testing are NOT VERIFIED.
- `pre-commit run --all-files` — PASSED, including private-key detection and frontend checks; upstream stage-name warning is documented in `TEST_REPORT.md`.
- No complete penetration test or exhaustive secret audit was performed; see the scope and limitations below.

### Remaining limitations

- The automated npm audit covers the JavaScript dependency tree; a Python package vulnerability scan (`pip-audit`) was not run as part of this requested dependency audit.
- Chromium, Firefox, and WebKit E2E were attempted, but no browser workflow completed because the local application origin was inaccessible in the shell sandbox. WebKit's executable was also missing.
- Backend API integration tests require a test-only ASGI compatibility adapter because this environment's AnyIO 4.16.0 worker path and Starlette 1.10 `BaseHTTPMiddleware` stall. The test adapter excludes user middleware, so middleware behavior and the synchronous `TestClient` transport remain unverified here. Details are in `TEST_REPORT.md`.
- No penetration test, formal SSRF/path traversal review, exhaustive rendered-page contrast check, or real screen-reader test was run in this phase. No full WCAG conformance claim is made.
