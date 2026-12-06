# Prompt library — copy one prompt into Codex per task

## First session (read-only discovery)
```text
Read AGENTS.md, docs/PROJECT_SPEC.md, docs/ARCHITECTURE.md, docs/ALGORITHMS.md, ROADMAP.md and PROGRESS.md. List available esports skills. Inspect git status, existing code, dependency versions and scripts without changing files. Compare existing implementation with V1.1. Identify the first unblocked milestone, any incompatible assumptions, and a concrete plan. Do not create files yet. Reply in Vietnamese.
```

## Implement milestones
### M00 — Repository foundation
```text
Use $esports-milestone and $esports-quality-gate. Read AGENTS.md, PROGRESS.md, docs and plans/M00.md. Implement only M00 (Repository foundation), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M01 — Authentication and data foundation
```text
Use $esports-milestone and $esports-data-model, $esports-quality-gate. Read AGENTS.md, PROGRESS.md, docs and plans/M01.md. Implement only M01 (Authentication and data foundation), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M02 — Team roster and player management
```text
Use $esports-milestone and $esports-data-model, $esports-tactical-ui. Read AGENTS.md, PROGRESS.md, docs and plans/M02.md. Implement only M02 (Team roster and player management), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M03 — Riot sync and champion catalog
```text
Use $esports-milestone and $esports-riot-sync. Read AGENTS.md, PROGRESS.md, docs and plans/M03.md. Implement only M03 (Riot sync and champion catalog), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M04 — Player analytics
```text
Use $esports-milestone and $esports-player-analytics, $esports-tactical-ui. Read AGENTS.md, PROGRESS.md, docs and plans/M04.md. Implement only M04 (Player analytics), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M05 — Synergy and lineup generator
```text
Use $esports-milestone and $esports-lineup-synergy, $esports-data-model. Read AGENTS.md, PROGRESS.md, docs and plans/M05.md. Implement only M05 (Synergy and lineup generator), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M06 — Opponent scouting
```text
Use $esports-milestone and $esports-scouting-tactics, $esports-riot-sync. Read AGENTS.md, PROGRESS.md, docs and plans/M06.md. Implement only M06 (Opponent scouting), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M07 — Four-layer Tactical Engine
```text
Use $esports-milestone and $esports-scouting-tactics, $esports-data-model. Read AGENTS.md, PROGRESS.md, docs and plans/M07.md. Implement only M07 (Four-layer Tactical Engine), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M08 — Standard Draft Studio
```text
Use $esports-milestone and $esports-draft-studio, $esports-tactical-ui. Read AGENTS.md, PROGRESS.md, docs and plans/M08.md. Implement only M08 (Standard Draft Studio), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M09 — Fearless and Series
```text
Use $esports-milestone and $esports-draft-studio, $esports-data-model. Read AGENTS.md, PROGRESS.md, docs and plans/M09.md. Implement only M09 (Fearless and Series), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M10 — Smart Pick, Must-Ban and final preparation
```text
Use $esports-milestone and $esports-draft-studio, $esports-scouting-tactics, $esports-tactical-ui. Read AGENTS.md, PROGRESS.md, docs and plans/M10.md. Implement only M10 (Smart Pick, Must-Ban and final preparation), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

### M11 — Verification, deployment and defense
```text
Use $esports-milestone and $esports-quality-gate, $esports-release. Read AGENTS.md, PROGRESS.md, docs and plans/M11.md. Implement only M11 (Verification, deployment and defense), checking prerequisites first. Follow the acceptance gates; execute relevant tests, fix regressions, update PROGRESS.md with actual evidence and document decisions. Do not proceed to the next milestone, deploy publicly, reset real data, or claim unrun checks passed. Reply in Vietnamese.
```

## Resume after a new session
```text
Use $esports-milestone. Read AGENTS.md, PROGRESS.md, ROADMAP.md and the current plan. Inspect the working tree and actual verification evidence. Resume the first unfinished, unblocked task; don't redo verified work. If an external dependency blocks it, document the blocker and do only independently valid work. Run acceptance checks and stop at the current milestone boundary.
```
## Review independently
```text
Use $esports-quality-gate. Review the diff for the current milestone against its plan and AGENTS.md, prioritizing ownership/security, domain invariants, missing data, invalid draft state and fixture-only claims. First report findings by severity with file/line and reproduction; do not edit until I ask. Then propose regression tests.
```
## Fix review findings
```text
Fix the verified findings from the review, smallest safe diff. Add regression tests, rerun relevant quality gates and update PROGRESS.md. Do not change scope or silence failing tests.
```
## Final release audit
```text
Use $esports-release and $esports-quality-gate. Verify the full V1.1 workflow, demo without Riot key, safe migrations, backup/restore and approved deployment topology. Report actual evidence, blockers, remaining security or data limitations. Do not deploy externally without my approval.
```
