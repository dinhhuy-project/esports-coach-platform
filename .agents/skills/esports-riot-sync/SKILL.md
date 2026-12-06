---
name: esports-riot-sync
description: Integrate Riot Account/Match/Timeline/League APIs, Data Dragon, sync jobs, routing, rate limits or retries.
---
# esports-riot-sync

Read ARCHITECTURE.md Riot contract. Verify current official Riot docs and target region; if network blocked, note unverified endpoint. Build server-only typed transport, adapter and fixtures; separate response validation from persistence. Deduplicate by owner+match ID, retain all participants; use durable job checkpoints/lease and host/app/method rate limit, Retry-After and bounded retries. Show partial/paused/error states. Test 401/403/404/429/5xx, duplicate matches, missing timeline and resume. Live smoke only with authorized key; never log secret or fetch hidden identities.

## Completion
Report changed files, actual verification, limitations and next action. Follow repository AGENTS.md and update PROGRESS.md when implementing a milestone.
