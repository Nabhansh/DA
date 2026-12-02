# Video Search Studio - Security Audit

## Final security review — 2026-12-02

### Findings

The focused review of the current code changes found no substantiated exploitable vulnerability. No dependency upgrade was indicated by the audit results. This is not a penetration test or a claim that the complete application is vulnerability-free.

| Check | Status | Evidence |
|---|---|---|
| Frontend dependency audit | PASSED | `npm --prefix frontend audit`: 0 known vulnerabilities |
| Python dependency audit | PASSED | `pip-audit -r requirements.txt`: no known advisories in the declared dependency resolution |
| Bandit configured scan | PASSED | `.venv/bin/bandit -ll -c pyproject.toml -r backend`: no medium/high findings |
| Focused security review | PASSED | No substantiated exploitable vulnerability found in reviewed changes |
| Secret detection | PASSED | `pre-commit run --all-files` private-key detection hook passed |

### Python dependency details

`requirements.txt` uses version ranges rather than exact pins, and the repository does not have a Python lockfile. The pip-audit result therefore applies to the dependency resolution checked at audit time, not every future install or a cryptographically locked environment. The scan found no vulnerable package/version pair, so no patched version or compatibility-risk upgrade was required. Re-run pip-audit against the deployment's resolved environment before release.

The runtime versions exercised by middleware tests were FastAPI 0.165.0, Starlette 1.10.0, AnyIO 4.16.0, HTTPX 0.28.1, and Python 3.12.15. These are environment observations, not a declaration that all are pinned in requirements.

### Bandit low-severity heuristics

An unfiltered Bandit scan reports four low-severity observations in `backend/services/audio_processor.py`: importing `subprocess` (B404, line 5), partial executable paths (B607, line 24), and `subprocess` calls (B603, lines 24 and 113). The calls use argument arrays and do not request a shell; the focused review did not identify shell interpolation or an exploitable command-injection path. These remain documented static-analysis heuristics rather than confirmed vulnerabilities. They were not hidden with suppressions. The project's configured `-ll` scan passes.

### Remediation and remaining scope

- The previous npm audit had 10 findings in the Vite/Vitest development toolchain. Vite, Vitest, the React plugin, and coverage tooling were upgraded compatibly; the final audit reports zero findings. No `npm audit fix --force` was used.
- Python dependency audit produced no known advisories; no Python package was force-upgraded.
- `pre-commit run --all-files` passed, including private-key detection.
- No complete penetration test, exhaustive SSRF/path traversal assessment, or production-environment secrets review was performed.

The appropriate release status is **PARTIALLY VERIFIED** for overall security assurance: configured static/dependency checks pass, but exact Python dependency locking and broader production security testing remain out of scope.
