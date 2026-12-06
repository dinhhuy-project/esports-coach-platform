---
name: esports-release
description: Prepare Docker/HTTPS deployment, seed demo, backup/restore, release runbook or defense demo.
---
# esports-release

Read deployment contract and decision log. Verify current dependency/platform docs, build reproducibly, use private DB and secrets, non-root process if feasible, health checks and safe migrations. Verify backup restore on disposable DB; test seed demo offline and complete pre-match flow. Document live Riot key/policy dependencies and production limitations. Never publish database port, disable public TLS, deploy to external account or incur cost without approval. Record actual checks and pending user actions.

## Completion
Report changed files, actual verification, limitations and next action. Follow repository AGENTS.md and update PROGRESS.md when implementing a milestone.
