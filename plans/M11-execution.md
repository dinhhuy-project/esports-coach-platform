# M11 implementation / evidence plan
Prerequisites: checkout 6e9fce1 clean, M00–M10 VERIFIED in PROGRESS; Docker Engine 29.9.2, Compose 5.6.1 available. Existing PostgreSQL dev/test remain untouched. M11 only; no public hosting approval.

1. Baseline full lint/typecheck/unit/integration/build/E2E and security review with evidence.
2. Isolated compose.release.yaml: pinned Node/Postgres, private DB, loopback web, non-root app/worker, migration one-shot, server-only worker with bounded lease-aware sync.
3. Offline complete DEMO seed, deterministic baseline report, operator/defense docs.
4. Custom-format backup and restore into a separately named disposable DB only; compare all table contents and saved preparation.
5. Docker build, fresh migrations, repeat seed, smoke/auth/worker/restore. Re-run relevant regressions.
6. Document actual evidence, known limits and unrun external HTTPS checks. No external deployment, reset or secret output.

Rollback: stop only the release project without deleting volumes; revert own files if needed. Restore to a new DB first, never overwrite current data. Public HTTPS/tunnel startup requires future explicit authorization.

Evidence: PROGRESS.md nhật ký M11; docs/M11-REVIEW.md. Local gates completed, including default integration 59/59 after bounded file scheduling. Public HTTPS gate pending external approval/configuration; M11 remains IN_PROGRESS, no next milestone.
