---
name: esports-quality-gate
description: Review code, fix regressions, verify security and domain invariants, or prepare milestone acceptance.
---
# esports-quality-gate

Read AGENTS review priorities and target acceptance cases. Inspect actual diff and test gaps. Test positive/negative cases and isolated DB ownership; check secret handling, migration and concurrency. Run actual lint/typecheck/unit/integration/build/E2E where applicable; capture commands and failures. Fix root cause, never weaken tests. Separate mocked/fixture verification from live validation. Return prioritized defects with file/line and evidence, then update progress only for verified work.

## Completion
Report changed files, actual verification, limitations and next action. Follow repository AGENTS.md and update PROGRESS.md when implementing a milestone.
