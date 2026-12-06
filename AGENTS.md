# Esports Coach Platform — repository instructions (V1.1)

## Scope and authority
Build a pre-match decision-support web app for League of Legends PC only. One home roster of six active players; each lineup has five unique starters covering TOP, JUNGLE, MID, ADC, SUPPORT and one bench player. Support player profiles by role, scouting, synergy, lineup optimization, four-layer tactics, Standard and Fearless draft. No Wild Rift, post-match review, live-game assistance, ML, or automated gameplay. Historical matches are still required for analytics. Do not add out-of-scope features.
Read `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, the relevant sections of `docs/ALGORITHMS.md` and `ROADMAP.md`; check `PROGRESS.md` and `docs/DECISIONS.md`. Current explicit user decisions override proposals in this kit. Resolve contradictions before coding, and record material choices in DECISIONS. Treat scoring weights and tactical tags as provisional, versioned heuristics, not validated predictions.

## Work protocol
1. Inspect the repo, git status, package manager/lockfile, existing instructions, versions, and applicable tests. Never overwrite existing user work. For a new repo, implement M00 first.
2. Implement only the requested milestone or the next unblocked task. Read its plan in `plans/`. For complex changes use `PLANS.md`; list dependencies, files, acceptance tests, risks. Ask before destructive migration, public deployment, changing scope or installing risky new services. Resolve ordinary reversible implementation choices and document them.
3. Implement a small end-to-end slice; test domain logic before wiring UI. Use relevant repo-local skills in `.agents/skills/`. Keep diffs focused; do not mass-refactor, bypass validation, disable tests, or insert fake production values.
4. Run relevant checks (lint, typecheck, unit/integration, build and E2E as appropriate); fix failures caused by your changes. Record actual commands and results, including checks not run and why. Never mark a task complete based only on code creation.
5. Update `PROGRESS.md` with task IDs, evidence, blockers and next task; update docs/contracts and decisions if necessary. Summarize changed files, verification, known limitations and next step in Vietnamese. Do not commit/push unless the user requests it.

## Architecture and code quality
- Next.js App Router, TypeScript strict, PostgreSQL 16, Prisma, Zod, Tailwind/shadcn, Recharts. Use existing package manager; for a fresh repo default to npm. Pin compatible versions and use a lockfile. Verify current library docs before using version-specific APIs.
- Modular monolith: server route -> application service -> repository/Prisma; pure deterministic TypeScript engines take typed inputs and return typed outputs. Engines do not access DB, network, UI or implicit clock. Keep Riot client/server secrets server-only. Prefer server components except real client interactions. Use Zustand only if Draft state complexity warrants; use polling/query library only as needed.
- Canonical roles TOP/JUNGLE/MID/ADC/SUPPORT. Convert Riot positions at ingestion; UNKNOWN stays unknown. Never infer eligibility from missing history. Use UTC timestamps, explicit duration units, canonical champion ID and patch. Distinguish null from zero and unavailable from low scores.
- Every private resource is checked against authenticated owner/team in the backend, including nested IDs. Validate all external input and JSONB. Use DB uniqueness and transactions; handle concurrent requests. No raw SQL interpolation, public DB port or secrets in source/logs. Never use production DB for tests or destructive resets.
- Riot API: use documented regional/platform routing, respect policy and rate-limit headers/Retry-After; no hidden player lookup or live assistance. Deduplicate matches across accounts, separate observed team data from individual SoloQ tendencies. Seed/demo fixtures explicitly labeled; never silently substitute demo data for real data.
- Draft: authoritative state machine on server; enforce action/side/availability, handle revision conflict and legal undo/reset. Pick order != assigned role. Fearless locks come from confirmed actual prior-game picks, not hypothetical plans.
- Analytics outputs expose sample size, coverage, evidence, confidence, version, filters and timestamp. No probability-of-win claims. Missing data is not zero. HLV makes final decisions.

## Verification conventions
Establish scripts in M00: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run test:integration`, `npm run test:e2e` (when configured); follow actual scripts if repo differs. Isolated test DB and deterministic fixtures. Run real Riot smoke test only when explicitly configured and authorized; lack of key is a blocker for live validation, not for fixture tests.

## Review priorities
Flag scope creep, secret leakage, IDOR, race conditions, illegal roster/draft states, cross-team data leaks, wrong routing, unbounded retries, sample bias, missing-vs-zero errors, future data leakage and changes to confirmed snapshots. Fix root cause with regression test.
