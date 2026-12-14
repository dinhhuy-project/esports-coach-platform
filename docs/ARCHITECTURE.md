# Architecture and data contract

## Defaults and boundaries
Use Next.js App Router + TypeScript strict + PostgreSQL 16 + Prisma + Zod. Tailwind/shadcn, Recharts, Vitest, Playwright. Default local Docker Compose for development. Choose compatible Node LTS and dependency versions at M00, document versions; do not blindly install latest. Runtime Node for Prisma/Riot endpoints. Use a local worker or explicitly resumed bounded batches for sync; no promise of background processing without a running worker. Default release topology: app + worker + private DB in local Docker, HTTPS tunnel to web app only; Vercel + managed DB is alternative. Final topology needs user approval; never publish PostgreSQL directly or disable TLS over public networks.

## Directory ownership
`src/app/` pages, thin route handlers; `src/modules/<domain>/` application services, typed repositories and validation; `src/engines/` pure scoring, synergy, lineup, tactical, draft; `src/integrations/riot/`, `src/integrations/data-dragon/` transport/adapters; `src/config/` versioned weights/rules; `src/lib/` auth/db/errors; `src/jobs/` sync runner; `src/components/` UI; `tests/fixtures/`, `tests/unit/`, `tests/integration/`, `tests/e2e/`; `prisma/` schema/migrations/seed. Avoid duplicate business logic in client and server. Engines may share types but do not import Next.js, Prisma or fetch.

## Logical relational model (17 proposed tables)
| Table | Core fields / keys |
|---|---|
| users | id, unique email, auth data/timestamps; auth adapter may need extra tables |
| teams | id, owner_id, name, kind HOME/OPPONENT, region; max one home team per owner in simplified V1 |
| players | id, owner_id, display_name, game_name, tag_line, puuid nullable, platform, rank metadata; unique owner+puuid where non-null |
| team_rosters | team_id, player_id, primary_role, eligible_roles, active_from, active_to; unique active team+player; transactional six-player cap on HOME |
| player_role_profiles | player_id, role, performance, consistency, phase ratings, radar, champion_pool JSONB, sample_size, evidence/coverage, confidence, algorithm_version, computed_at; unique player+role+source+queue for current view |
| player_synergies | canonical ordered player A/B, roles A/B, games_together, observed, predicted, combined, evidence, confidence, version; unique canonical pair+roles |
| champions | canonical numeric Riot champion key, slug/name, catalog version, tactical_profiles JSONB versioned by patch/source; missing tags nullable |
| matches | id, owner_id, external_match_id, source, queue_id, patch, duration_seconds, played_at, winning_side; unique owner+external_match_id for Riot data |
| match_participants | match_id, participant_slot, player_id nullable, external_puuid, side, role nullable, champion_id, raw/normalized stats, phase_metrics JSONB; unique match+slot; keep all 10 participants |
| match_timelines | unique match_id, raw JSONB or bounded normalized frames/events, fetched_at, status; distinguish absent and failed |
| sync_jobs | owner_id, player_id, status, cursor, counters, retry_at, lease_until, attempts, error_code, timestamps; durable match-level checkpoint in JSONB or child table if justified |
| matchup_preparations | owner_id, own_team_id, opponent_team_id, series_id nullable, selected_lineup_id nullable, layers1–4 JSONB, evidence snapshot, status, revision, created/updated |
| lineup_options | preparation_id, objective, scores JSONB, confidence, explanation, status, revision, snapshot |
| lineup_members | lineup_id, player_id, assigned_role nullable for bench, is_starter; unique lineup+player and starter role per lineup |
| match_series | owner_id, own_team_id, opponent_team_id, best_of, ruleset_version, confirmed_game_picks JSONB with game index/side/10 champion IDs/provenance/revision |
| draft_plans | preparation_id, series_id nullable, lineup_id, game_number, own_side, mode, status, revision, assignments JSONB, locked_snapshot, analysis snapshot |
| draft_actions | draft_id, sequence_number, action_type, side, champion_id; unique draft+sequence; enforce rules in transaction |

Use owner-scoped data consistently (including cached match data). Foreign keys must not enable cross-owner access; service checks nested IDs, plus compound FKs where practical. Matchup.selected_lineup must belong to matchup. Avoid cascade deletion of confirmed snapshots: archive or restrict. Add DB checks for score/duration ranges where meaningful. Partial unique constraints/transaction locks can be implemented by explicit SQL migrations if Prisma schema cannot represent them; document and test. Index match history (owner,played_at), participants (player,role), rosters (team,active_to), jobs (status,retry_at), preparations (owner,created_at), drafts (series,game_number). Use migrations, not production db push. Test concurrency for roster cap and draft revision. Confirmed snapshot includes input IDs, scores, source/filter/time, champion rules version and algorithm version; changes create new revision/clone.

## API contract (proposed paths; align to existing app if needed)
Prefix `/api/v1`; private by default. JSON error `{error:{code,message,details?},requestId}`. Status 400/422 validation, 401 unauthenticated, 403/404 unauthorized, 409 conflict, 429 throttled, 503 external unavailable. Avoid exposing raw upstream errors or credentials. Paginate histories, cap batch size. Mutations validate owner, input and state.
| Method | Path | Contract |
|---|---|---|
| GET/POST | /teams | list/create owned teams |
| GET/PATCH | /teams/:id | detail/update |
| GET/POST | /teams/:id/roster | list/add player with eligible roles; enforce cap |
| PATCH/DELETE | /teams/:id/roster/:playerId | edit eligibility/archive membership |
| GET/PATCH | /players/:id | owned profile |
| GET | /players/:id/profiles | current per-role aggregates with evidence |
| GET | /players/:id/matches | paginated filtered history |
| POST | /sync/jobs | player id, bounded count; idempotent active job |
| GET | /sync/jobs/:id | status/progress/partial error |
| POST | /sync/jobs/:id/run | claim and run bounded batch, if client-driven |
| POST | /sync/jobs/:id/retry | retry due failures, no duplicate ingestion |
| GET | /champions | patch/version/catalog, filter |
| GET | /teams/:id/synergy | role-aware pair matrix/evidence |
| POST | /preparations | own/opponent/series context |
| GET/PATCH | /preparations/:id | snapshot, coach edits/revision |
| POST | /preparations/:id/lineups | constraints, three objective results |
| POST | /lineups/:id/confirm | validate complete roster and revision |
| POST | /opponents/:id/scout | evidence report, filters |
| POST | /preparations/:id/generate | selected lineup, scouting and four layers |
| POST | /series | bestOf, teams, ruleset |
| PUT | /series/:id/games/:index/picks | confirmed actual picks, expected revision, validate prior sequence |
| POST | /drafts | series/game, lineup, side, mode |
| GET | /drafts/:id | authoritative state/revision |
| POST | /drafts/:id/actions | action, championId, expectedRevision |
| POST | /drafts/:id/undo or /reset or /clone | validated state mutation |
| PATCH | /drafts/:id/assignments | final role assignment, expected revision |
| GET | /drafts/:id/recommendations | legal candidates, reasons and evidence |
| POST | /drafts/:id/confirm | completed draft, complete assignments; refresh tactical composition |

## Riot integration contract
Verify current endpoints, key rules and region mappings in official docs before implementation: https://developer.riotgames.com/apis and https://developer.riotgames.com/docs/lol . Candidate Vietnam hosts from original plan: `sea.api.riotgames.com` regional and `vn2.api.riotgames.com` platform; verify ACCOUNT and MATCH routing separately, never guess/fallback by blindly trying regions. Account-V1 by Riot ID -> PUUID; Match-V5 IDs/details/timeline; League-V4 rank via current PUUID-compatible endpoint; Data Dragon versions/catalog. Parse and validate response. Retry 429 respecting Retry-After, bounded 5xx/network retry with jitter, do not retry auth/invalid inputs endlessly. Global job concurrency/rate limiter accounts for host/app/method quotas; p-limit alone is not rate limiting. Use lease/transaction to prevent duplicate workers. No API key in frontend or logs. Seed and fixture paths never make live requests.

## Hợp đồng đã triển khai ở M01

Trang `/coach` hiển thị form đăng nhập hoặc email HLV, tên đội nhà và nhãn DEMO theo phiên hiện tại. Mỗi request riêng tư lấy HLV từ cookie `coach_session`. Server đặt cookie HttpOnly, SameSite=Lax, Path=/, Secure trong bản production. Phiên hết hạn sau 12 giờ. Đăng xuất thu hồi ngay phiên hiện hành trong DB.

| Phương thức và đường dẫn | Đầu vào | Phản hồi 200 |
|---|---|---|
| POST `/api/v1/auth/login` | `{email,password}`, email được trim và chuyển chữ thường, mật khẩu giữ nguyên | `{authenticated:true}` và Set-Cookie |
| GET `/api/v1/auth/session` | Cookie phiên | `{coach:{id,email,isDemo}}` |
| POST `/api/v1/auth/logout` | Cookie phiên và `{}` | `{authenticated:false}` và cookie hết hạn |
| GET `/api/v1/teams/:id` | Cookie phiên và UUID của đội | `{team:{id,name,kind,region}}` |
| PATCH `/api/v1/teams/:id` | Cookie phiên, UUID và `{name}`, tên dài 1–80 ký tự sau trim | Cùng cấu trúc với GET, mang tên mới đã lưu |

POST và PATCH yêu cầu JSON tối đa 4.096 byte, trường đúng schema và header `Origin` cùng giao thức, host, cổng với ứng dụng. Trình duyệt tự gửi Origin. Client HTTP khác cần đặt header này. Kết quả thành công và lỗi đều có `Cache-Control: no-store`. Mọi lỗi có dạng `{error:{code,message},requestId}` với UUID cho từng phản hồi.

| HTTP | Mã | Ý nghĩa |
|---|---|---|
| 400 / 413 / 415 / 422 | INVALID_JSON / BODY_TOO_LARGE / EXPECTED_JSON / INVALID_INPUT | JSON hỏng hoặc thiếu, vượt giới hạn, sai content type hoặc vi phạm schema |
| 401 | UNAUTHENTICATED / INVALID_CREDENTIALS | Phiên thiếu, hết hạn, đã thu hồi hoặc thông tin đăng nhập sai |
| 403 | INVALID_ORIGIN | Origin thiếu hoặc khác nguồn |
| 404 | TEAM_NOT_FOUND | ID hợp lệ nhưng HLV không có đội tương ứng |
| 429 | LOGIN_LIMIT | Đạt giới hạn lượt đăng nhập hoặc đang xử lý tối đa số phép xác minh đồng thời |
| 500 / 503 | INTERNAL_ERROR / DATABASE_UNAVAILABLE | Lỗi nội bộ đã lược bỏ chi tiết hoặc probe DB thất bại |

### Lược đồ và ranh giới dữ liệu

| Bảng | Ràng buộc và cách truy cập |
|---|---|
| `users`, `sessions`, `login_buckets` | Email chuẩn hóa duy nhất, cờ `is_demo`, hash mật khẩu có salt. Phiên liên kết tới HLV bằng FK và chỉ lưu SHA-256 của token. Bộ đếm đăng nhập có tối đa 4.096 dòng. |
| `teams`, `players` | FK đến chủ sở hữu, một HOME mỗi HLV, duy nhất `(owner_id, puuid)` khi đã biết PUUID. Cùng tài khoản Riot có thể xuất hiện ở hai workspace độc lập. |
| `team_rosters` | Hai FK ghép kiểm tra cùng owner và đúng loại đội. Vai trò chính nằm trong danh sách 1–5 vai trò phân biệt. `active_to IS NULL` là đang hoạt động. Duy nhất cầu thủ đang hoạt động trong từng đội. HOME có sáu vị trí nội bộ 1–6, OPPONENT có `home_slot = NULL`. Index duy nhất có điều kiện bảo vệ từng vị trí kể cả khi ghi đồng thời. |
| `champions` | Danh mục chung theo ID số của Riot, slug, tên, phiên bản catalog. |
| `matches`, `match_participants`, `match_timelines` | Trận duy nhất theo owner và ID ngoài. Có nguồn RIOT/DEMO, patch, thời điểm UTC, thời lượng giây. Slot 1–10 duy nhất trong trận. FK ghép ngăn gắn cầu thủ khác owner. Cầu thủ chưa liên kết, PUUID, vai trò hoặc kết quả chưa biết có thể là null. Timeline thuộc đúng một trận, quyền đọc kế thừa từ trận. |
| `sync_jobs` | FK ghép theo player và owner, trạng thái, cursor, số lần thử, thời điểm thử lại, hạn lease, mã lỗi và mốc UTC. Index phục vụ tra theo HLV/cầu thủ và trạng thái/thời điểm thử lại. |

Các API M01 chỉ ghi dữ liệu có kiểu. Payload Riot, thống kê trận, JSONB timeline/checkpoint và schema Zod của chúng sẽ được định nghĩa cùng adapter ở M03. Tên bảng, kiểu cột và index đầy đủ nằm trong [schema Prisma](../prisma/schema.prisma) và [migration M01](../prisma/migrations/20261207000000_auth_data/migration.sql).

## Hợp đồng M02

Tất cả endpoint dưới đây dùng tiền tố `/api/v1`, kiểm tra phiên HLV và lọc theo owner. POST, PATCH và DELETE dùng quy tắc Origin, JSON, giới hạn 4.096 byte và cấu trúc lỗi của M01. ID trên đường dẫn là UUID. HTTP 201 cho bản ghi mới, 200 cho đọc, cập nhật và xóa thành công.

| Phương thức, đường dẫn | Đầu vào và phản hồi |
|---|---|
| GET / POST `/teams` | Trả `{teams}` hoặc tạo từ `{name,kind,region}` và trả `{team}`. Mỗi HLV có tối đa một HOME. |
| GET / PATCH / DELETE `/teams/:id` | Trả `{team}`, cập nhật ít nhất một trong hai trường name/region, hoặc nhận `{}` để xóa đội chưa có liên kết. Loại đội cố định sau khi tạo. |
| GET / POST `/players` | Trả `{players}` hoặc tạo hồ sơ từ `{displayName,gameName,tagLine,platform,puuid?}`, phản hồi `{player}`. PUUID chưa biết có giá trị null. |
| GET / PATCH / DELETE `/players/:id` | GET trả `{player}` kèm đội và vai trò đang hoạt động. PATCH nhận một phần các trường hồ sơ và trả `{player}`. DELETE nhận `{}`. Xóa đội/cầu thủ trả `{deleted:true}` hoặc 409 `RESOURCE_IN_USE` nếu có liên kết bảo vệ lịch sử. Với cầu thủ, cả slot đã liên kết bằng player ID và slot chưa gắn nhưng cùng PUUID trong tài khoản HLV đều bảo vệ hồ sơ khỏi xóa hoặc đổi sang PUUID khác sau khi có trận. |
| GET `/teams/:id/roster` | Trả `{team,active,activeCount,meetsHomeSize,history,hasMoreHistory}`. Mỗi giai đoạn có `id,player,primaryRole,eligibleRoles,activeFrom,activeTo`. Mốc thời gian ISO UTC. `historyPage` bắt đầu từ 1, mặc định 1, tối đa 20 giai đoạn đã kết thúc mỗi trang. |
| GET `/teams/:id/roster?purpose=lineup` | Cùng hợp đồng đọc. Server trả 409 `HOME_ROSTER_SIZE` nếu đội khác HOME hoặc số thành viên hoạt động khác sáu. Phép kiểm tra chỉ xác nhận điều kiện số lượng. Tính khả thi của năm vai trò thuộc M05. |
| POST `/teams/:id/roster` | Nhận `primaryRole,eligibleRoles` cùng một trong hai trường `playerId` hoặc `player` (hồ sơ mới). Trả `{member}`. Tạo hồ sơ và ghi danh cùng commit. |
| PATCH / DELETE `/teams/:id/roster/:playerId` | PATCH nhận `{membershipId,primaryRole,eligibleRoles}`. DELETE nhận `{membershipId}` để rút cầu thủ. Cả hai trả `{member}`, lần lượt là giai đoạn hiện hành hoặc giai đoạn vừa đóng. Lấy `membershipId` từ `active[].id`. |

Các vai trò hợp lệ là TOP, JUNGLE, MID, ADC và SUPPORT. Danh sách do HLV khai báo phải có vai trò chính, có 1–5 phần tử phân biệt. Mỗi lần đổi tập vai trò tạo một giai đoạn mới. Gửi lại cùng tập vai trò trên giai đoạn hiện hành giữ nguyên ID. Khi rút rồi thêm lại, hồ sơ cầu thủ được dùng lại với một ID giai đoạn mới. Các lỗi nghiệp vụ 409 gồm `DUPLICATE`, `ALREADY_ACTIVE`, `HOME_ROSTER_FULL` và `STALE_MEMBERSHIP`. Trường sai hoặc vai trò lặp trả 422. Tài nguyên hoặc liên kết khác chủ trả 404.

## Hợp đồng M03

Tất cả đường dẫn dùng tiền tố `/api/v1`, cookie phiên và quy tắc kiểm tra Origin/JSON của M01 cho mutation. Dữ liệu trận, hạng và job thuộc HLV. Danh mục Data Dragon dùng chung.

| Endpoint | Hợp đồng |
|---|---|
| POST `/sync/jobs` | Nhận `{playerId,queueId?,count?}`, mặc định 20, API nhận 1–20; UI gửi cố định20, không có dropdown. HTTP 200 trả `{job}`. Nếu cầu thủ đã có job PENDING/RUNNING/PAUSED, trả lại job đang hoạt động. |
| GET `/sync/jobs/:id` | Trả trạng thái, queueId, số yêu cầu, tổng ID thực nhận, số đã xử lý/lưu/bỏ qua, số thiếu chi tiết/timeline, phiên bản catalog, mã lỗi, số lần lỗi liên tiếp, mốc UTC retry/lease/cập nhật. `total=null` khi chưa lấy danh sách. |
| POST `/sync/jobs/:id/run`, POST `/sync/jobs/:id/retry` | Body `{}`. Nhận quyền chạy một lô tối đa hai trận. Retry cho phép chạy lại job FAILED sau khi xử lý nguyên nhân. Tranh chấp lease hoặc gọi trước hạn trả 409. Kết quả xử lý nằm trong `job.status` của phản hồi 200. |
| GET `/players/:id/matches?page=1` | Danh sách nguồn RIOT, queue 420 hoặc 440 của cầu thủ (query `queueId`, mặc định 420) theo giờ chơi giảm dần, 10 bản ghi mỗi trang và `hasMore`. Có ID trận, patch, thời lượng giây, side, vai trò quan sát được, tướng và trạng thái timeline. Slot chưa gắn với cầu thủ được tra bằng PUUID trong cùng HLV, kể cả khi nhập trận trước khi tạo hồ sơ. |
| GET `/champions?q=Annie&version=16.23.1` | Tìm theo tên và phiên bản catalog tùy chọn. Trả `{champions:[{id,slug,name,catalogVersion}]}`. Mỗi ID số có bản ghi mới nhất đã nhập. |
| POST `/champions/refresh` | Body `{}`. Tải danh mục Data Dragon tiếng Việt, trả `{catalogVersion,count}`. Lỗi nguồn trả 503. Phần này cũng chạy khi job khởi tạo. |

**Luồng và ranh giới giao dịch.** Transport trên server đặt header khóa tại host Riot cố định, giới hạn 10 giây mỗi request và kiểm tra JSON bằng Zod. Worker tra Riot ID, ghi PUUID, chụp hạng Solo/Duo và Flex, đồng bộ catalog và lưu danh sách ID trận. HTTP chạy ngoài transaction. Với từng trận, worker kiểm tra lease/token, owner và danh tính cầu thủ, rồi lưu trận, cả 10 slot, timeline, cursor và tiến độ trong cùng transaction. Khi hai cầu thủ cùng owner có chung trận, DB khóa theo owner và match ID. Một lần chạy mới có thể bổ sung timeline từng thiếu. Hệ thống giữ timeline đã lấy được nếu lần đọc sau trả 404.

**Dữ liệu.** Checkpoint JSONB version 1 lưu Riot ID đã chọn, PUUID đã tra, các bước đã hoàn tất, danh sách ID cố định và vị trí kế tiếp. Rank phân biệt chưa đồng bộ với đã tra nhưng chưa xếp hạng. Stats có K/D/A, vàng, lính, sát thương lên tướng, chỉ số tầm nhìn và cờ kết thúc sớm nếu Riot cung cấp. Timeline lưu thời gian mili giây, khung vàng/XP/lính theo participant ID và các sự kiện hạ gục, quái lớn, công trình cùng credit được cung cấp. Vai trò không rõ lưu null. Job bỏ qua trận ngoài queue đã chọn, kết quả báo hủy/remake hoặc thời lượng dưới 300 giây. Snapshot có patch major.minor, thời điểm UTC, thời lượng giây và nguồn. Dữ liệu này là lịch sử cá nhân của hàng chờ được yêu cầu.

**Trạng thái.** 404 ở detail/timeline được đếm là thiếu, job hoàn tất với PARTIAL nếu còn thiếu. Các lỗi 401/403 và payload sai dừng job. 429 đặt thời gian thử lại theo header của Riot. Timeout/5xx có backoff tăng dần kèm jitter, tối đa bốn lần lỗi liên tiếp trước khi cần retry thủ công. Các worker chia sẻ ngân sách app/method theo host và thời gian tạm dừng của service trong PostgreSQL. Lease 120 giây được gia hạn khi ghi checkpoint. Mở lại hồ sơ có thể tiếp tục sau khi lease hết hạn. [Riot API reference](https://developer.riotgames.com/apis) · [Riot rate limiting](https://developer.riotgames.com/docs/portal#web-apis_rate-limiting)

## Hợp đồng M04

Hồ sơ cầu thủ có đường dẫn `/coach/players/:id/analytics`. Cả ba phương thức của `/api/v1/players/:id/profiles` yêu cầu phiên của HLV sở hữu cầu thủ. Các lệnh ghi áp dụng cùng kiểm tra Origin, JSON và kích thước đầu vào như M01.

| Phương thức | Đầu vào | Kết quả |
|---|---|---|
| GET | Query `queueId` (420 mặc định hoặc 440), `source` (mặc định RIOT), `role` tùy chọn, `page` từ 1 | `{profiles,overview}`. Overview tổng hợp năm vai trò của cùng nguồn/hàng chờ trước khi phân trang. Danh sách profiles rỗng nếu chưa tính. Mỗi vai trò có phiên bản, mốc UTC, khoảng thời gian mẫu, bộ lọc, sample/valid/effectiveSample, coverage/confidence, performance, consistency, components, phases, radar, pool. Lịch sử của từng vai trò có tối đa 5 trận mỗi trang, kèm `page` và `pages`. |
| POST | `{source?,queueId?,limit?,patch?}`. Nguồn RIOT hoặc DEMO, mặc định/tối đa 20, nhận 1–20, patch dạng major.minor hoặc null | Tính và ghi cả năm vai trò trong cùng transaction. Trả `{computedAt,samples:[{role,sample}]}`. Đọc lại bằng GET. |
| PATCH | `{source?,queueId?,role,championId,category,reason}`. Category là Signature, Comfort, Experimental hoặc null | Trả `{decision}` với nhãn, lý do, ID HLV và giờ UTC. Chỉ nhận tướng thuộc bể tướng hiện hành của nguồn và vai trò. Giá trị null khôi phục nhãn tự động và ghi lý do. |

Dấu vết từng trận gồm ID ngoài, patch, thời điểm, kết quả, thời lượng, tướng, vai trò của hồ sơ, trọng số gần đây, điểm thành phần/giai đoạn và giá trị thô, ngưỡng, trọng số của từng chỉ số. Với thành phần đủ độ phủ, engine chuẩn hóa lại trọng số các giá trị hiện có. Độ phủ chung đếm phần trọng số đầu vào có dữ liệu. Performance cần đủ trọng số thành phần tính được và thành phần cốt lõi của vai trò. Kết quả riêng tư được kiểm tra bằng Zod khi ghi và đọc JSONB.

Bảng `player_role_profiles` dùng khóa chính `(player_id, role, source, queue_id)` và FK ghép `(player_id, owner_id)`. Xóa một cầu thủ được phép xóa cache phân tích của chính cầu thủ đó. Các ràng buộc lịch sử trận và roster của M01–M03 vẫn áp dụng. Khi đồng bộ thêm trận hoặc thay patch, HLV bấm **Tính và lưu hồ sơ** để tạo kết quả mới. Tham số, công thức và ngưỡng được mô tả ở [A01–A03](ALGORITHMS.md) và [D30–D34](DECISIONS.md).

## Hợp đồng M05

Mở **Đội nhà → Phối hợp và đội hình**. Ma trận ra quyết định trước trận hiển thị tối đa 15 cặp người, cho phép chọn vai trò của từng người và xem mẫu trực tiếp, dự đoán, mẫu số sự kiện, dữ liệu thiếu, độ tin cậy và ngày tính. Các API dùng tiền tố `/api/v1`, phiên HLV và quy tắc Origin/JSON của M01.

| Phương thức và đường dẫn | Hợp đồng |
|---|---|
| GET `/teams/:id/synergy` | Tham số `source` nhận RIOT (mặc định) hoặc DEMO. Có thể lọc theo patch major.minor. Trả roster HOME hiện tại, hồ sơ M04 khớp nguồn và patch, các cặp theo người và vai trò cùng bằng chứng theo phiên bản. Toàn bộ dữ liệu trả về được đọc trong một giao dịch Repeatable Read. |
| POST `/preparations` | Nhận `{teamId,opponentId?}`. Bắt buộc đội nhà của HLV. Đối thủ tùy chọn phải thuộc cùng HLV và có loại OPPONENT. Trả 201 cùng ID và revision 0. |
| POST `/preparations/:id/lineups` | Nhận `{expectedRevision,source?,patch?,locks?}`. Khóa là ánh xạ vai trò hoặc BENCH sang player ID. Thành công trả `{revision,count,reason}`. Đội thiếu người trả 409. Khóa một người vào hai chỗ hoặc thiếu người đủ điều kiện cho một nhóm vai trò trả bản sinh có 0 phương án và lý do. ID ngoài roster trả 404. |
| GET `/preparations/:id` | Trả ngữ cảnh, revision, các phương án cùng 5 starter/1 bench, điểm cho ba mục tiêu, độ phủ, mười khóa cặp, số hồ sơ có bằng chứng, lý do nếu bất khả thi và bản đã xác nhận nếu có. |
| POST `/lineups/:id/confirm` | Nhận `{expectedRevision,objective?}`. Mục tiêu DEFAULT, EARLY hoặc CONTROL, mặc định DEFAULT. Server xác nhận trong transaction và trả `{confirmation}`. Roster thay đổi, revision cũ hoặc lựa chọn cạnh tranh trả 409. Lặp đúng cùng lựa chọn trả bản đã lưu. |

Bảng `player_synergies` giữ lần tính gần nhất theo cặp/vai trò/nguồn khi sinh đội hình, kể cả bộ lọc patch và mốc thời gian trong bằng chứng. Ma trận mới đọc dữ liệu hiện hành. Bản sinh lưu bộ bằng chứng riêng để khi mở lại không phụ thuộc vào cache cặp. `matchup_preparations`, `lineup_options` và `lineup_members` dùng FK ghép theo owner. Khóa chọn phương án gồm cả ID chuẩn bị. Mỗi phương án có player ID phân biệt, mỗi vai trò tối đa một người, đúng một ghế dự bị khi chốt. JSONB được kiểm tra bằng Zod. Bản xác nhận không phụ thuộc vào tên, roster hoặc hồ sơ M04 được cập nhật về sau.

S (phối hợp) lấy trung bình có trọng số mười cặp trong chính phương án đang xét. V (kiểm soát bản đồ) lấy trung bình tầm nhìn và mục tiêu của từng vai trò có đủ cả hai thành phần. Điểm cuối trận được hiển thị riêng. Bảng so sánh lấy phương án đối chiếu do HLV chọn, mặc định là phương án đầu của mục tiêu cân bằng. Chênh lệch bằng điểm đang xem trừ điểm đối chiếu, trả null khi thiếu một vế. Chi tiết về mẫu, thứ tự xếp và ngưỡng thử nghiệm nằm trong [D35–D38](DECISIONS.md#m05--08-12-2026).

## Hợp đồng M06

| API dưới `/api/v1` | Hành vi |
|---|---|
| POST `/opponents/:id/scout` | Nhận `{source?, patch?, limit?}`. Mặc định RIOT, mọi patch, tối đa 20 trận. Limit từ 1 đến 20. Trả 201 cùng `{id,evidence}` cho một phiên bản mới. Chỉ nhận đội OPPONENT của HLV. Với RIOT, `players[].riotId` trả `null` khi chưa có xác minh cho tên hiện tại. Xung đột tài khoản đã phát hiện trả 409 `IDENTITY_CHANGED`. |
| GET `/opponents/:id/scout?report=<uuid>` | Đọc đúng phiên bản thuộc đối thủ và HLV. Trả 404 khi ID lồng không khớp. |
| POST `/preparations/:id/scouting` | Nhận `{reportId}`. FK kiểm tra đồng thời báo cáo, đối thủ và owner. Chốt cùng báo cáo là idempotent. Báo cáo khác sau khi đã chốt trả 409. Lần chốt đầu của báo cáo RIOT `scouting-1.0.0` có bằng chứng trận trả 409 `SCOUTING_REFRESH_REQUIRED`. GET hồ sơ chuẩn bị M05 trả thêm `scoutingId`. |
| POST `/sync/jobs` | Chấp nhận thêm `queueId` bằng 420 hoặc 440, mặc định 420. HLV có thể chọn một trong hai hàng chờ cho mọi cầu thủ của mình. Queue được lưu trong checkpoint và kiểm tra lại khi nhập chi tiết từng trận. Một job còn hoạt động ở queue khác trả 409. |

Nguồn, cửa sổ và mẫu số gắn với mỗi báo cáo. Bằng chứng Solo/Duo được nhóm theo cầu thủ và vai trò trong trận. Bằng chứng Flex được nhóm theo cùng năm người trong một trận đã xác minh. Nếu roster đối thủ chưa biết vai trò, API roster nhận `primaryRole: null` và `eligibleRoles: []`. Đội HOME vẫn cần vai trò chính. [Quy tắc và giới hạn mẫu](DECISIONS.md#m06--08-12-2026)

## Hợp đồng M07

Từ hồ sơ chuẩn bị đội hình, HLV vào `/coach/preparations/:id/tactics`. Trang hiển thị lớp đội nhà, đối thủ, chiến lược và năm nhiệm vụ. Bản sinh tham chiếu các nguồn theo ID, phiên bản và mốc UTC. Bằng chứng Solo/Duo là xu hướng của từng người chơi. Trận Flex đã xác minh có mẫu số riêng. Bể tướng trước draft lấy từ các hồ sơ đã chốt. Hook nội bộ nhận hai bộ gán tướng theo vai trò sau xác nhận.

| API dưới `/api/v1` | Dữ liệu và kết quả |
|---|---|
| GET `/preparations/:id/tactics` | Trả `{teamId,selectedId,scoutingId,plan}`. Khi chưa sinh, `plan=null`. Query `revision` dương mở bản cụ thể. Sai chủ hồ sơ hoặc revision không tồn tại trả 404. |
| POST `/preparations/:id/generate` | Nhận `{expectedRevision}`, dùng 0 khi chưa có bản nào. Đọc bằng chứng phía server và trả 201 cùng `{revision}`. Đội hình chưa xác nhận trả 409. |
| PATCH `/preparations/:id/tactics` | EDIT nhận `{action:"EDIT",expectedRevision,edits:{strategy?,roles:{TOP?,JUNGLE?,MID?,ADC?,SUPPORT?}}}`. Đây là toàn bộ phần chỉnh sửa của phiên bản mới, mỗi chỉ dẫn tối đa 400 ký tự. FINALIZE nhận `{action:"FINALIZE",expectedRevision}` để chốt đúng bản đã lưu. Trả 200 cùng `{revision}`. Revision cũ hoặc sửa trực tiếp bản đã chốt trả 409. |

Bảng `tactical_revisions` dùng khóa chính `(preparation_id,revision)`. FK ghép buộc `(preparation_id,owner_id,option_id)` khớp đúng phương án đã chọn của hồ sơ. Mỗi hàng lưu JSONB đã kiểm tra với Zod, gồm bốn lớp sinh tự động, phần chỉnh sửa HLV riêng, thời điểm và cờ chốt. Trigger ngăn cập nhật hàng cũ. Giao dịch khóa dòng hồ sơ rồi so revision, nên hai lần ghi cùng revision chỉ một lần thành công. [Quyết định D45–D48](DECISIONS.md#m07--09-12-2026)

## Hợp đồng M08

Trang `/coach/preparations/:id/drafts` liệt kê kịch bản của hồ sơ. Query `draft=<uuid>` đọc đúng kịch bản trong hồ sơ và theo HLV hiện tại. Quyền xem và thao tác được kiểm tra lại ở API.

| API dưới `/api/v1` | Hợp đồng |
|---|---|
| POST `/drafts` | Nhận `{preparationId, ownSide}`. Bên nhận BLUE hoặc RED. Trả 201 cùng trạng thái, catalog cố định và revision 0. Chưa chốt đội hình hoặc thiếu catalog trả 409. |
| GET `/drafts/:id` | Trả ID hồ sơ và đội hình, ruleset, bên nhà, revision, catalog, lịch sử action theo sequence, phân vai hai bên và tacticalRevision. Đọc trái quyền trả 404. |
| PATCH `/drafts/:id` | Nhận `{expectedRevision, command}`. PLAY có `action:{kind,side,championId}`. ASSIGN có `side,role,championId` (null để bỏ gán). UNDO, RESET, CLONE, CONFIRM chỉ cần type. CLONE trả 201 cùng bản mới. Các lệnh còn lại trả 200 cùng trạng thái đã lưu. Dữ liệu sai cấu trúc trả 422. Lượt trái luật, chỉnh bản đã chốt hoặc revision cũ trả 409. |

`draft_plans` tham chiếu khóa ghép hồ sơ, HLV, phương án đã chọn. `draft_actions` dùng khóa chính (draft, sequence), duy nhất (draft, champion), FK đến champion. Server dựng lại trạng thái theo bộ luật đã lưu trước mỗi lần ghi. Phân vai lấy player ID từ starter theo vai trò của bản xác nhận M05. Trigger bảo vệ bản chốt và ngữ cảnh cố định. Chốt draft thêm một hàng M07 trong cùng giao dịch và lưu khóa ngoại (preparation, tacticalRevision). Với bản chiến thuật M08, `opponentPicks` giữ đủ năm ID. Bảng `opponent` có thể chỉ có các vai trò HLV đã biết. Dữ liệu lịch sử trước M08 tiếp tục có hiệu lực. [Quyết định D49–D52](DECISIONS.md#m08--09-12-2026)

## Hợp đồng M09

Series dùng `match_series` và bảng `series_histories` với khóa chính (series_id, revision). Mỗi bản ghi lịch sử lưu một mảng các ván liên tục theo thứ tự, từ ván 1. Mỗi ván có bên nhà và hai tập ID tướng xanh/đỏ. HLV đăng nhập là người xác nhận, thời điểm lấy ở server. Kịch bản Fearless tham chiếu cả (series, hồ sơ, owner) và (series, revision lịch sử). Các trường mới của draft Standard có giá trị null.

| API dưới `/api/v1` | Hợp đồng |
|---|---|
| POST `/series` | `{preparationId, bestOf}`, với bestOf bằng 1, 3 hoặc 5. Trả 201, catalog cố định và lịch sử revision 0. |
| GET `/series/:id` | Trả lịch sử hiện tại, revision, thể thức, nguồn và catalog. Query `revision` mở bản lưu trước đó. |
| PUT `/series/:id/games/:game/picks` | `{expectedRevision, operation, confirmedActual:true, picks:{ownSide, blue, red}}`. REGISTER thêm ván kế tiếp. CORRECT xác nhận hiệu chỉnh ván đã có. Mỗi bên có đúng năm ID. Cấu trúc sai trả 422, xung đột revision hoặc luật trả 409, sai chủ sở hữu trả 404. |
| POST `/drafts` | Thêm tùy chọn `series:{id,gameNumber,expectedRevision}` bên cạnh preparationId và ownSide để mở Fearless. expectedRevision ở đây là phiên bản series đã xem. |
| GET/PATCH `/drafts/:id` | Với Fearless, `series` trong kết quả gồm số ván, thể thức, revision lịch sử gốc, từng khóa có lý do, các ván còn thiếu và dấu hiệu mất hiệu lực. PATCH dùng revision riêng của draft. |

Ghi theo thứ tự khóa series trước, sau đó mới tới draft hoặc hồ sơ khi cần. Ghi lịch sử và tăng revision ở cùng giao dịch. Đọc một draft cũ dựng lại theo đúng phiên bản đã gắn, rồi kiểm tra các lần thay đổi ván trước kể từ phiên bản đó. UI và API cho phép mở lịch sử cũ để đối chiếu. Khi draft mất hiệu lực, tạo draft mới ở trang series để dùng lịch sử hiện tại. [Quyết định D53–D56](DECISIONS.md#m09--09-12-2026)

## Hợp đồng M10

Draft Studio lấy starter và bể tướng từ bản xác nhận M05 của hồ sơ cùng HLV. Báo cáo M06 đã gắn vào hồ sơ đi qua cùng bộ lọc nguồn, patch và phiên bản như engine chiến thuật. Component tính lại gợi ý sau mỗi phản hồi draft đã ghi thành công. Engine thuần `draftAdvice` loại toàn bộ ID đã cấm, đã chọn và đã khóa trong series. Lệnh áp dụng gợi ý đi qua `PATCH /api/v1/drafts/:id` với revision và kiểm tra luật M08/M09.

`PATCH /api/v1/preparations/:id/tactics` với `{action:"FINALIZE", expectedRevision}` trả revision mới. Khi có draft đã chốt, server đóng băng `generated.finalSheet`, giữ phân tích trong `generated.analysis` và giữ phần HLV chỉnh tại `edits`. Bản chiến thuật trước M10 tiếp tục được đọc qua schema có trường tùy chọn. Các dòng chiến thuật dùng trigger bất biến hiện có, không cần migration mới.

`/coach/preparations/:id/final/:revision` chỉ hiển thị bản đã chốt có finalSheet và thuộc HLV đăng nhập. Trang gồm sơ đồ phân vai hai bên, dự bị, 20 lượt, bốn lớp, nguồn, phiên bản và thời điểm bằng chứng. Vai trò đối thủ có thể chưa xác định. Khi lịch sử Fearless đã đổi, trạng thái hiệu lực được kiểm tra riêng với nội dung đã đóng băng. [Quyết định D57–D61](DECISIONS.md#m10--10-12-2026)

## Hồ sơ Riot và phân tích hai hàng chờ

`POST /api/v1/players/:id/riot-profile` nhận `{}`, yêu cầu phiên owner, Origin hợp lệ và PUUID đã đồng bộ. Server lấy cấp tài khoản qua Summoner-V4 và tối đa ba tướng qua Champion-Mastery-V4 ở platform của người chơi. Giao diện đọc cùng bản chụp cho cả hai hàng chờ. Trong 15 phút, yêu cầu lặp lại dùng bản chụp hiện có. Nếu Riot tạm lỗi, bản chụp đã lưu tiếp tục hiển thị thời gian lấy. Tham số `queueId` của profiles và matches mặc định 420 cho client cũ.

### Bổ sung avatar tài khoản Riot

Snapshot players.riot_profile có thêm profileIconId (số nguyên không âm hoặc null); trường có thể vắng trong bản cũ. Summoner-V4 trả icon cùng summonerLevel; refreshRiotProfile lưu chung với fetchedAt/mastery qua điều kiện owner/PUUID/platform như trước. Snapshot cũ không có trường được phép nâng khi bấm cập nhật, snapshot đã có trường vẫn dùng cache 15 phút. Không tự gọi Riot khi mở trang. Profile/analytics dùng chung AccountOverview, dữ liệu hai rank riêng và avatar cấp toàn tài khoản; ảnh công khai từ https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/{profileIconId}.png, không cần gửi key ra trình duyệt. Thiếu icon hoặc tải lỗi có trạng thái dự phòng, cấp thiếu không thay bằng 0.

### Tạo hồ sơ đã xác minh

POST /api/v1/players và POST /api/v1/teams/:id/roster khi gửi player mới dùng createVerifiedPlayer/addVerifiedMember. Sau kiểm tra phiên, Origin và schema: Account-V1 -> Summoner-V4 theo platform -> League-V4; sau đó lưu PUUID, riot_profile (profileIconId/summonerLevel/mastery=null), solo_rank và flex_rank trong cùng transaction tạo. Không gọi network dưới DB lock. Roster kiểm tra quyền trước network và kiểm tra lại cap/quyền khi ghi. Nguồn production dùng RiotClient + databaseRateGate; dependency injection chỉ dùng ở code kiểm thử, không nhận từ HTTP.
- RIOT_ACCOUNT_NOT_FOUND / RIOT_PLATFORM_NOT_FOUND / RIOT_IDENTITY_MISMATCH: HTTP 422, không có bản ghi mới.
- Máy chủ không hỗ trợ: 422; thiếu key hoặc lỗi Riot/timeout: 503; rate wait/429: 429 với hướng dẫn thời gian chờ.
- Tài khoản không có League entries hợp lệ vẫn tạo, mỗi queue lưu entry=null và fetchedAt.
- Response 201 giữ player/member contract cũ; trang chi tiết đọc ngay snapshots đã lưu. Nhánh roster playerId không tạo tài khoản mới và không gọi Riot.
- Không nhập lịch sử, không phân tích trận và không tự sửa snapshot chiến thuật khi tạo hồ sơ. Snapshot mastery=null có thể cập nhật thủ công ngay.

### Giới hạn chỉnh sửa hồ sơ cầu thủ

PATCH /api/v1/players/:id chỉ nhận {displayName} (trim, dài 1–80, không rỗng) và từ chối mọi trường khác với HTTP 422 INVALID_INPUT. Form chỉnh sửa disable gameName/tagLine/platform/puuid và chỉ gửi displayName. updatePlayer áp dụng cùng schema ở application boundary, cập nhật nguyên tử theo owner/id. Thông tin Riot đã xác minh không thể đổi qua endpoint này; quy tắc này thay thế hợp đồng PATCH rộng trong M02 ở trên.

## Hợp đồng vận hành M11

compose.release.yaml tạo project riêng: app → service/repository → PostgreSQL, worker dùng cùng SyncService và databaseRateGate. Chỉ app bind 127.0.0.1:4180. Migrate one-shot phải thành công trước app/worker; DB PostgreSQL 16 không publish port, role ứng dụng không superuser/createdb/createrole.

Scheduler src/modules/sync/worker.ts chọn PENDING, PAUSED đến retryAt, RUNNING hết lease; SyncService tiếp tục chịu trách nhiệm claim nguyên tử, khóa theo cầu thủ và fencing. Không tự chạy FAILED. Chỉ batch kết thúc COMPLETED/PARTIAL mới thử refresh analytics theo owner/player/queue/limit. Analytics lỗi được báo riêng, không sửa trạng thái job thành thành công giả. Chưa có retry queue riêng cho analytics.

Không thêm HTTP endpoint cho worker/seed. seed-release là CLI trusted, dữ liệu có source DEMO; không bypass xác minh Riot qua API. Worker idle nếu không có key. SIGTERM ngừng sau batch, heartbeat/DB probe hỗ trợ healthcheck, lease cho phép phục hồi sau crash. Web thêm nosniff, DENY framing, same-origin referrer và permissions policy.

Backup custom-format bằng stream nhị phân; restore chỉ sang esports_restore của service recovery tmpfs, từ chối đích có bảng. So toàn bộ row JSON theo hash từng bảng, gồm snapshot/revision. Runbook, giới hạn HTTPS và bảo vệ bí mật ở [RELEASE.md](RELEASE.md); kịch bản trình diễn ở [DEFENSE.md](DEFENSE.md).

## R01 — Actors and tournaments (13-12-2026)

This section supersedes earlier owner-only directory, six-player management cap and standalone preparation contracts. User instruction: plans/TOURNAMENTS.md.

- users.role: ADMIN/USER (existing users default USER), disabled flag. currentCoach reads current role/disabled state on each request. Account management is Admin-only: create, role change, disable/enable, password reset. Privilege/password/disable updates revoke sessions. A shared transaction advisory lock protects the final active Admin under concurrent changes. No hard delete of accounts with historical data. Operator bootstrap creates a new first Admin with explicit credentials; it never silently promotes an existing USER.
- Teams retain one HOME per owner and unlimited managed membership slots within the existing smallint representation. HOME role/history/unique-active-membership constraints remain. New tournament_entries store exactly six current memberships, roles and rank evidence as validated JSON. Database guards verify six unique players, membership ownership/roles, current rule revision and immutable registration identity.
- tournaments: name, revision, typed rules JSON (bestOf, draftMode, rankMode, queueId, inclusive min/max rank). Admin alone creates/edits. Rule changes increment revision; entries must re-register for new preparations. Admin can also register a managed external OPPONENT; USER registers only their own HOME.
- matchup_preparations adds tournament_id, registration_id, opponent_registration_id and immutable tournament_context. Composite FKs enforce both entries belong to that tournament and the selected teams. DB triggers verify copied roster/rule/revision evidence on insertion. Historical rows retain null tournament context and are read-only through the application; do not manufacture a tournament for old data.
- The home FK remains owner-scoped. Opponent references may point to another owner's public HOME or a registered external OPPONENT. Scouting reports/preparations/drafts remain private to the creator (Admin can access them). Scouting queries player/history evidence using the opponent team's actual owner and, for preparations, limits evidence to the registered opponent six. Attaching a report checks the roster IDs.
- resource-session is opt-in on resource routes, resolves authenticated actor to effective resource owner, and distinguishes read/sync from write. Shared read/sync never authorizes editing another team's name, membership, identity, classification, or private plans. Nested IDs still use existing service/FK validation. Foreign private resources and missing IDs return the same 404 shape.
- New HTTP: GET/POST /api/v1/accounts; PATCH /api/v1/accounts/:id (Admin); GET/POST /api/v1/tournaments and GET/PATCH /:id (writes Admin); PUT /api/v1/tournaments/:id/registration (own HOME or Admin); preparation POST requires tournamentId in addition to teamId/opponentId. Admin may supply ownerId when creating a team for an active account. HLV cannot supply ownerId. Auth session now exposes role and disabled=false for the current account.
- Draft creation can specify gameNumber for Standard within the snapshotted BO. Fearless creation requires a matching series. HLV cannot override BO/draftMode from request JSON. Draft/lineup/rule snapshots remain authoritative on the server.
- Migrations 20261213000000/001000/002000 are forward changes; preserve existing data. Rollback requires an application compatibility review; no automatic down/reset or privilege promotion.

## R02 — Assignment and immutable storage owner
teams.coach_id is the current one-to-one USER coach assignment; owner_id is the historical data workspace used by existing composite FKs. Admin may create multiple HOME records with coach_id null. A HOME created by USER defaults to that USER, uniqueness prevents another assigned HOME. Existing HOME records are backfilled; all IDs and existing evidence stay unchanged.
PUT /api/v1/accounts/:id/team accepts strict {teamId:uuid|null, expectedTeamId:uuid|null}. Admin authority is rechecked in the transaction under the same advisory lock as privilege changes. An already assigned target returns409; changing current assignment checks expectedTeamId. A target USER must be active; unassignment can release disabled or historical Admin assignments.
Resource authorization maps actor to storage owner only after verifying the team's current coach. Private preparation, draft, lineup and series resolve the home coach; public read/sync sharing is unchanged. Scouting created for a preparation stores prepared_for_team_id and is readable by that current coach even before attach. List queries for preparations and registrations use coach_id, not storage owner. Roster nested player IDs require separate write authority.
No owner migration or copying match/profile data on reassignment; snapshots remain immutable. A newly assigned coach adds new verified players through that team's roster form; another account's private unassigned pool is never exposed through assignment.

Đồng bộ UI tự tính phân tích theo job.requestedCount khi COMPLETED/PARTIAL, không lấy lựa chọn cũ từ state. Job mới20; job cũ resume giữ giới hạn gốc. Không xóa lịch sử hoặc đổi ngưỡng confidence khi giảm cửa sổ đồng bộ.

### Cửa sổ trận chung · D113
Config src/config/match-window.ts quy định tối đa20 cho mọi phép tính mới, SQL loaders và Riot match IDs. Cache tuyển thủ cũ limit>20 được tính lại từ raw matches tại cutoff asOf cũ khi đọc hoặc dùng cho lineup mới; không cắt các aggregate có sẵn, không sửa snapshot đã xác nhận. Parser báo cáo/lineup lịch sử vẫn đọc limit50. Phương án lineup chưa xác nhận hoặc báo cáo chưa gắn có limit>20 phải sinh lại trước khi xác nhận/gắn (409 WINDOW_CHANGED); thao tác lặp trên bản đã xác nhận giữ nguyên snapshot. Job cũ requestedCount>20 chuyển FAILED/WINDOW_CHANGED và thu hồi lease khi chạy/tạo mới; checkpoint và dữ liệu đã nhập được giữ, tạo job20 mới để tiếp tục. DB migration20261213004000 chỉ đổi requested_count default20, không rewrite lịch sử.

Card tiến độ đồng bộ trên hồ sơ cầu thủ đọc lần gần nhất theo ownerId + playerId + queueId đang chọn; tab chưa có job có trạng thái trống riêng, không lấy job của hàng chờ kia. Checkpoint lịch sử thiếu queueId thuộc420. Quy tắc một job active trên mỗi cầu thủ và mọi lease/retry không thay đổi (D117).

## Flex group synergy · D122
GET /api/v1/teams/:id/synergy/flex nhận source RIOT/DEMO, patch tùy chọn và preparationId UUID tùy chọn; unknown fields bị từ chối422. Cần login/team read theo policy hiện tại. Nếu có preparationId, route kiểm tra lại quyền private preparation bằng actor gốc trước khi resolve team owner, service kiểm tra owner/team khớp. Không nhận playerIds hoặc queue tùy ý.

FlexSynergyService chạy RepeatableRead, tạo context riêng version flex-synergy-1.0.0, queue440/limit20, asOfUTC. Dùng đúng sáu người của đăng ký nếu có prep; standalone quản lý>6 yêu cầu mở prep có đăng ký. Membership/role đã thay đổi trả409 REGISTRATION_CHANGED. Legacy prep không có giải trả409 LEGACY_PREPARATION; page chuyển các lỗi trạng thái dự kiến thành hướng dẫn,404 vẫn không lộ resource.

Loader lấy raw profiles440 và giao cửa sổ20 của mỗi người, bounded shared games, participant slots/roles/sides và usable event credits. Không gửi PUUID/Riot secrets hoặc private plans khác. Chỉ serialize tối đa6 thành viên/120 shared-game records. Pure flexGroup/flexGroups tạo báo cáo theo vai trò từ context, không DB/network/implicit clock. Điểm/coverage/confidence/raw counters/matchIDs có thể đọc trong chi tiết UI. Tab chỉ load nhánh tương ứng, filter/source/patch/prep giữ qua links.

Không ghi cache player_synergies vì khóa hiện tại chưa có queue; không đổi schema/migrate hoặc savePairs420. Không đọc cache Solo để thay cho thiếu Flex, không sửa lineup/scouting/draft/tactical snapshot. Solo generator vẫn lấy queue420; kết quả Flex là phân tích tham khảo riêng.

Flex member identity (D124): optional object gameName/tagLine/profileIconId nullable/summonerLevel nullable, mapped from owner-scoped players restricted to the validated roster. Missing/invalid stored account snapshot yields null icon/level. No Riot calls, PUUID or raw mastery payload added. Identity is display metadata; it does not change role eligibility or scores.


### Create-player Riot ID input · D125
POST /api/v1/players accepts {displayName,riotId:"name#tag",platform,puuid?}; POST /api/v1/teams/:id/roster accepts the same object nested in player, with existing role fields, or existing playerId. playerCreateInput/memberCreateInput strictly validate one separator, trimmed nonempty components and existing64/32 bounds, then transform to gameName/tagLine for verified application services. Separate fields remain accepted for existing callers; mixed identity forms and client snapshots are rejected422. Response/DB keep separate gameName/tagLine, PATCH remains displayName only. Account/platform verification and snapshot atomicity unchanged.


### Sync auto-resume · D126
SyncService persists PAUSED/retryAt with >=10s and upstream delay for known transient faults; RATE_WAIT/RIOT_429 pace without incrementing attempts, other transient faults remain bounded at4. Browser continuation is client-safe orchestration over create/run/read (manual retry only when explicitly requested), never sleeps inside an HTTP request. Active waits keep UI busy and are abortable on unmount/queue switch. Read reconciles uncertain writes and worker leases before dispatching another batch; existing backend claims/fencing/owner guards remain authoritative. Terminal data/credential faults stay visible. Analytics refresh retries independently after imported matches complete, without rerunning imports. No DB migration or rewrite of historical checkpoints.

Flex direct report D127 supersedes runtime subgroup/style assumptions above: shared loader provides parsed stats and championId per slot, explicit valid timeline availability; Flex service leaves individual profiles empty and does not calculate estimates. Pure sharedMatchReport evaluates one complete selected set2–5, read-only. Context additions are optional for old fixtures; absent stats/timeline remain missing. Flex history accepts unknown actual roles (exact-role filter optional), Solo loading unchanged. Context version remains compatible; report algorithm version flex-shared-1.0.0/A04-G. Owner/actor/private registration guards unchanged.


### Flex primary confirmation · D128
POST /api/v1/preparations/:id/lineups/flex/confirm: strict {expectedRevision,source,patch,asOf,assignments:[{id,role}] exactly5,exactRoles?,evidenceDigest:SHA256,coachNote?}. Authorized preparation owner/assigned coach/Admin only; same team-before-preparation lock order and RepeatableRead transaction. Flex reader can run within the transaction. Recompute exact reviewed report and digest; enforce six registered members, five unique eligible roles/IDs and remaining bench. Save option/six members/context+confirmation atomically. Zero observed games requires coach reason. No migration or queue-less pair cache writes.
Compatible context/confirmation schemas read queue420 legacy and queue440 new; confirmation cross-validates basis, selected members and report. New snapshots preserve display identity, direct report and fresh440 role profiles; option scores remain unavailable, not filled with Solo scores. Series now parses full validated confirmation instead of calling pick on a refined Zod object. Tactics carry queue/Flex evidence/coach note, then drafts/final use the identical confirmed IDs. UI defaults Flex, displays frozen confirmation even after roster/data changes, and marks Solo comparison as secondary.

Compatibility detail: legacy420 confirmed preparations with no explicit matrix parameter reopen their historical Solo view. New/unconfirmed preparation defaults Flex. Shared scouting/tactics navigation is present on Flex too. Option validation accepts either ten pair keys for Solo or zero keys/all-null aggregate ratings for FLEX_COACH; missing Flex evidence confidence is INSUFFICIENT. Backend text rejects NUL in coach reasons.
