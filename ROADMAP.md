# Roadmap — milestone order

Implement in dependency order; each milestone ends with verified behavior, not a time estimate. Use one Codex task per milestone or smaller subtask. M06 can begin after analytics if preparation contracts stable, but default is sequential.

| ID | Milestone | Dependencies | Plan |
|---|---|---|---|
| M00 | Repository foundation | None | [Plan](plans/M00.md) |
| M01 | Authentication and data foundation | M00 | [Plan](plans/M01.md) |
| M02 | Team roster and player management | M01 | [Plan](plans/M02.md) |
| M03 | Riot sync and champion catalog | M02 | [Plan](plans/M03.md) |
| M04 | Player analytics | M03 | [Plan](plans/M04.md) |
| M05 | Synergy and lineup generator | M04 | [Plan](plans/M05.md) |
| M06 | Opponent scouting | M04, M05 | [Plan](plans/M06.md) |
| M07 | Four-layer Tactical Engine | M05, M06 | [Plan](plans/M07.md) |
| M08 | Standard Draft Studio | M07 | [Plan](plans/M08.md) |
| M09 | Fearless and Series | M08 | [Plan](plans/M09.md) |
| M10 | Smart Pick, Must-Ban and final preparation | M07, M08, M09 | [Plan](plans/M10.md) |
| M11 | Verification, deployment and defense | M00–M10 | [Plan](plans/M11.md) |
| R02 | User-requested one-to-one coach/team assignment | R01 | [Plan](plans/TEAM-ASSIGNMENT.md) |
| R01 | User-requested Admin/HLV and tournament preparation | M01, M02, M05–M09 | [Plan](plans/TOURNAMENTS.md) |

See [PROGRESS.md](PROGRESS.md) for each milestone's verification status. Critical path: data -> analytics -> synergy/lineup + scouting -> tactics -> draft -> acceptance. Do not parallelize conflicting schema changes. Optional independent UI polish/test work can occur in separate worktrees after contracts stabilize.
