# Project specification — V1.1

## Product
Vietnamese-language, desktop-first pre-match coaching decision-support system for semi-pro/community League of Legends teams. English technical identifiers and optional English labels. Coach owns final decisions. Based on the user's V1 idea and subsequent V1.1 scope reduction; detailed scoring and technical defaults below are proposals, not experimentally validated requirements.

## Scope
- Authentication: single coach owner per workspace/team (proposed simplified model). No registration workflow necessary for demo; seeded account/password setup must be safe.
- Team management: home team, opponents, roster history, Riot ID/PUUID, primary/eligible secondary roles. Public creation verifies Riot ID and the selected LoL PC platform, and saves profile icon, account level and both ranked snapshots before success; unranked accounts are allowed. Explicit seed/demo fixtures remain separate. Home team may be incomplete during setup, max six active, exactly six before generation. No fixed bench flag on player. Opponents may have incomplete/variable rosters; selected opponent lineup has five unique roles if known.
- Historical data: recent Ranked Solo/Duo by default (configurable documented filter; exclude remakes/unknown positions from role aggregation). Collect Riot account, match IDs, details, timeline, rank, Data Dragon champion catalog. Default 50 matches/player, configurable 30–50. Separate genuine team games from individual history. Keep source, patch, sampling window, missing fields. No post-match module. Optional manual entry only for Fearless confirmed prior picks; not full match import.
- Player analytics: role-specific Performance, Consistency, Early/Mid/Late scores, five radar axes, champion pool categories, rank, match history, sample/confidence, calculation trace. Independent role profiles for Ranked Solo/Duo (420) and Ranked Flex (440). Show account-wide level and champion mastery separately from queue-specific results. Role eligibility from coach, not inferred from a few games.
- Synergy: six-by-six pair view with role selectors; observed same-team joint games and predicted stylistic compatibility labeled separately. Team synergy recalculated for every five-player assignment.
- Lineup: exhaustive search (<=720 assignments), constraints, locked role/player slots, Default / Early Aggression / Map Control objectives, alternatives and comparison. Same lineup may win several objectives. Infeasible returns reasons; coach can adjust and confirm.
- Scouting: collect opponent profiles via known Riot IDs; champion threats, early deaths, lane deficits, phase strengths, carry/weak-side hypotheses. Team tendencies only with evidence of actual team games; avoid confident inference from separate SoloQ matches. Support uncertain opponent roles and incomplete history.
- Four-layer strategy: own selected lineup; opponent evidence; matched/conflict-resolved rules; role-specific tasks with prerequisites and fallback. Before draft, composition is potential; after draft, recompute using confirmed champion assignment. Preserve previous snapshots. Editable by coach, mark manual overrides.
- Draft Studio: standard competitive 20 actions, configurable ruleset and side; BO1/3/5; hard Fearless variant as default proposal (both teams' prior confirmed picks unavailable to both sides); draft state machine, search/filter, undo/reset/clone, role assignment, Must-Ban and Smart Pick, composition analysis, saved scenarios. Confirm previous real-game pick list manually without post-match analytics. Separate simulated branches from actual series history.
- Deliverable: saved, printable via browser pre-match preparation with selected lineup, scouting, tactical layers, draft scenario and evidence timestamps. No new PDF library required.

## Non-goals
Wild Rift, live-game tools, in-game overlay, scouting hidden identities, auto-playing, post-match review/Execution Score/Lesson Tags, training ML or LLM dependency, microservices, native mobile app, broad organization permissions. Do not claim measured esports performance improvement without evidence.

## Core use case
Coach logs in -> creates roster of six -> syncs histories -> views independent role profiles and pair evidence -> adds opponent -> runs scouting -> generates three lineup objectives -> confirms a lineup -> generates tactical layers -> simulates and saves draft -> optionally records confirmed actual picks from earlier series games -> validates next draft -> saves final preparation. Refreshing current profiles never silently changes confirmed plan evidence.

## UI acceptance
Dark tactical layout: slate-950/900, blue side sky-500, red side rose-500, positive emerald-500, warning/flex amber-500, tabular numbers. Sidebar: Dashboard, My Team, Players, Analytics/Synergy, Lineups, Opponents, Preparations, Draft, Sync, Settings. Use responsive tables, accessible labels/focus/contrast, non-color status cues, loading/empty/error/partial states. Desktop Draft supports 1280px width; mobile fallback readable, no overlapping controls. Demo data visible as DEMO.

## Definition of product done
All required flows work with a seeded fixture dataset and persist across reload. Tests cover business constraints, missing data and ownership. Real Riot smoke test with valid key documented separately; if not possible, report limitation. Deployment has TLS, no public DB, backups/restoration instructions. Reports clearly disclose heuristic weights, dataset limitations, confidence and source. No out-of-scope modules.
