---
name: esports-data-model
description: Design or migrate PostgreSQL/Prisma models, ownership, roster constraints, or transactional persistence.
---
# esports-data-model

Read ARCHITECTURE.md and PROJECT_SPEC.md. Map required entities to existing schema; write additive reviewed migrations. Enforce ownership, uniqueness, FKs and six-player cap with appropriate transaction locking. Validate JSONB using Zod, retain immutable snapshots, index access paths. Test fresh DB, migration on disposable existing DB, duplicate and concurrent writes, cross-owner access. Never reset a real DB; report migration and rollback strategy.

## Completion
Report changed files, actual verification, limitations and next action. Follow repository AGENTS.md and update PROGRESS.md when implementing a milestone.
