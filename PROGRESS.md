# Implementation progress

Trạng thái ban đầu ngày 06-12-2026: nhánh `main` chưa có commit. Repo có bộ đặc tả, 12 kế hoạch milestone và 10 skill. Toàn bộ tài liệu ban đầu là file untracked. Chưa có ứng dụng, manifest hoặc lockfile.

| ID | Status | Evidence / blockers |
|---|---|---|
| M00 | VERIFIED | Dev và production build chạy được. 4 unit, 2 integration, 1 E2E đạt. Migration chạy trên PostgreSQL 16.16 mới. Kết quả chi tiết ở nhật ký bên dưới. |
| M01 | VERIFIED | PostgreSQL 16, migration mới và nâng từ M00, seed DEMO lặp, kiểm tra quyền với hai HLV. 12 unit, 8 integration, 5 E2E đạt trên máy phát triển. |
| M02 | VERIFIED | PostgreSQL 16 và HTTP xác nhận tranh chấp slot cuối, lưu lịch sử, sửa vai trò Flex, chặn roster thiếu người và kiểm tra owner. 15 unit, 11 integration, 9 E2E đạt. |
| M03 | VERIFIED | 25/25 unit, 18/18 integration, 10/10 E2E Chromium. Smoke Riot VN thật trên 3 tài khoản, 2 lượt mỗi tài khoản, 6 trận duy nhất, 60 participant và đủ 6 timeline. Catalog vi_VN có 173 tướng. |
| M04 | VERIFIED | 34/34 unit, 21/21 integration, 11/11 E2E Chromium. Hồ sơ Flex tách vai trò và nguồn, lưu bằng chứng, giữ nhãn HLV sau khi tính lại. Migration mới và nâng từ M03 đã chạy trên PostgreSQL test. |
| M05 | VERIFIED | 40/40 unit, 24/24 integration, 12/12 E2E Chromium. Kiểm tra 15 cặp, tối đa 720 đội hình, khóa vị trí, quyền của hai HLV, xác nhận đồng thời và đọc lại bản đã chốt. [Nhật ký nghiệm thu](#m05--08-12-2026) |
| M06 | VERIFIED | 44/44 unit, 27/27 integration, 13/13 E2E Chromium. Mẫu cá nhân Solo/Duo và mẫu đội Flex được kiểm tra riêng. Đã xác minh quyền HLV và bản báo cáo đã chốt trên PostgreSQL test. [Nhật ký nghiệm thu](#m06--08-12-2026) |
| M07 | VERIFIED | 54/54 unit, 37/37 integration, 14/14 E2E Chromium. Đã kiểm tra xung đột chiến lược, năm nhiệm vụ, quyền HLV, lưu đồng thời và nâng từ M06. [Nhật ký nghiệm thu](#m07--09-12-2026--four-layer-tactical-engine) |
| M08 | VERIFIED | 58/58 unit, 39/39 integration, 15/15 E2E. Đã kiểm tra đủ 20 lượt, tranh chấp revision, clone, chốt kèm chiến thuật, nâng từ M07 và draft với catalog thật 173 tướng. [Nhật ký nghiệm thu](#m08--09-12-2026--standard-draft-studio) |
| M09 | VERIFIED | 60/60 unit, 41/41 integration, 16/16 E2E Chromium. BO5 đạt 0/10/20/30/40 khóa theo lịch sử xác nhận. Đã kiểm tra hiệu chỉnh, quyền HLV và giữ nguyên bản Standard khi nâng từ M08. [Nhật ký nghiệm thu](#m09--09-12-2026--fearless-and-series) |
| M10 | VERIFIED | 64/64 unit, 42/42 integration, 16/16 E2E Chromium. Đã xác minh đề xuất hợp lệ, dữ liệu thiếu, hiệu chỉnh Fearless và bản in đọc lại theo revision. [Nhật ký nghiệm thu](#m10--10-12-2026--smart-pick-must-ban-and-final-preparation) |
| M11 | IN_PROGRESS | Các gate cục bộ đạt: 70 unit, 59 integration, 17 E2E, Docker app/worker/DB, offline DEMO và restore 24 bảng. Người dùng đã cho phép Quick Tunnel ngẫu nhiên; tool policy chặn khởi động, chưa có URL và chưa nghiệm thu HTTPS public. Xem nhật ký M11 bên dưới. |

| R01 | IN_PROGRESS | Gate ứng dụng trước đây:75 unit,68 integration,18 E2E. Release hiện đã backup/migrate14→16, giữ dữ liệu26 bảng, build image hiện tại và app/worker healthy; smoke GET có đăng nhập trên DB phục hồi đạt. Chưa chạy CLI bootstrap Admin hoặc HTTPS public trong lượt nâng cấp này. Xem plans/TOURNAMENTS.md và plans/RELEASE-UPGRADE.md. |

| R02 | VERIFIED | Admin tạo nhiều đội chưa gán, gán 1:1 với HLV và kiểm tra quyền theo phân công. 75 unit, 71 integration, 19 E2E đạt; fresh/upgrade15 migration giữ dữ liệu, dev đã backup/nâng cấp; Docker release chưa cập nhật R02. |

## Next action
R01 còn gate Docker cuối và CLI bootstrap thực tế: WSL/Docker đã phục hồi và dev/release đã migrate theo yêu cầu, tiếp tục build lại image cuối, chạy stack project riêng esports-r01-verify tại 4181, seed hai lần, release-smoke và bootstrap hai lần. Không lặp các suite ứng dụng đã đạt nếu code không đổi. Không tự nâng cấp DB release/thật hoặc public deploy. M11 public HTTPS vẫn chưa nghiệm thu do blocker Quick Tunnel đã ghi trước đó; không coi các gate local là bằng chứng public.

## Session log
Append date, task ID, changed files, actual commands/results, blockers, decisions and next task. Status: NOT_STARTED / IN_PROGRESS / BLOCKED / VERIFIED / VERIFIED_FIXTURE_ONLY (live checks remain pending).

### 06-12-2026 · M00 — Project Foundation

Môi trường ban đầu gồm Windows, Git 2.41.0.windows.1, Node 22.18.0, npm 10.9.8, Docker CLI 29.9.2 và Compose 5.6.1. Đã khởi động Docker Desktop Linux engine có sẵn. Cài Node 22.23.5 song song bằng nvm và dùng npm 10.9.9 đi kèm cho phiên kiểm tra. Các quyết định D11–D15 nằm trong [nhật ký kỹ thuật](docs/DECISIONS.md).

#### Tập tin bàn giao

| Nhóm | Tập tin |
|---|---|
| Khởi tạo | `package.json`, `package-lock.json`, `.nvmrc`, `.gitignore`, `.env.example`, `scripts/init-env.mjs`, `README.md` |
| App Router | `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/api/v1/health/route.ts`, `src/lib/db.ts` |
| TypeScript, CSS, lint | `tsconfig.json`, `postcss.config.mjs`, `eslint.config.mjs` |
| PostgreSQL, Prisma | `compose.yaml`, `prisma.config.ts`, `prisma.test.config.ts`, `prisma/schema.prisma`, `prisma/migrations/migration_lock.toml`, `prisma/migrations/20261206000000_foundation/migration.sql` |
| Kiểm thử, CI | `vitest.config.ts`, `playwright.config.ts`, `tests/database.ts`, `tests/unit/database.test.ts`, `tests/unit/health.test.ts`, `tests/integration/database.test.ts`, `tests/e2e/foundation.spec.ts`, `.github/workflows/ci.yml` |
| Tài liệu hiện có | `PROGRESS.md`, `docs/DECISIONS.md`, `ROADMAP.md`, `plans/M00.md` |

File `.env`, Prisma Client sinh tự động, cache, kết quả kiểm thử và bản build nằm trong các đường dẫn Git bỏ qua.

#### Nghiệm thu trên máy phát triển

| Lệnh hoặc phép kiểm tra | Kết quả ngày 06-12-2026 |
|---|---|
| `npm ci --no-fund`, `npx prisma validate` | Cài sạch từ lockfile, sinh Prisma Client 7.10.1, schema hợp lệ. |
| `npm run env:init` | Tạo hai mật khẩu riêng. Chạy lại giữ nguyên hash của file đang dùng. |
| `docker compose --profile test config --quiet`, `docker compose --profile test up -d --wait`, `docker compose --profile test ps` | Cả hai container healthy. Docker và bảng TCP của Windows đều ghi nhận `127.0.0.1:55432` và `127.0.0.1:55433`. |
| `npm run db:migrate`, `npm run db:status` | Áp dụng migration nền trên DB phát triển mới. Prisma báo schema đã cập nhật. |
| `npm run lint`, `npm run typecheck` | ESLint đạt với ngưỡng 0 cảnh báo. Next typegen và TypeScript strict đạt. |
| `npm run test` | 4/4 unit test đạt. Bao phủ probe thành công, lỗi driver đã lược bỏ chi tiết, thiếu mật khẩu test và mật khẩu chứa ký tự đặc biệt. |
| `npm run test:integration` | Lần đầu áp dụng migration lên DB test mới. Lần chạy lại báo “No pending migrations to apply”. 2/2 test xác nhận DB `esports_coach_test`, tài khoản `coach_test`, PostgreSQL 16 và đúng một migration nền hoàn tất. |
| `npm run build`, `npx playwright install chromium`, `npm run test:e2e` | Build thành công với trang chủ tĩnh và endpoint động. 1/1 test Chromium đạt trên bản production, từ trang chủ tiếng Việt đến phản hồi HTTP 200 của DB test. |
| Smoke HTTP dùng Node `fetch` | Với `npm run dev` trên cổng 3000, trang chủ và probe đều trả 200. Với một tiến trình `next start` riêng trên cổng 4174 trỏ tới cổng DB đóng, trang chủ vẫn trả 200, probe trả 503 với `requestId` và `Cache-Control: no-store`. Tiến trình kiểm tra lỗi đã dừng. |
| `npm audit --audit-level=low`, `git check-ignore .env`, đối chiếu mật khẩu cục bộ với file | Audit báo 0 lỗ hổng. Git bỏ qua `.env`. Rà 63 file Git có thể theo dõi và 10 tài nguyên public của bản build, số file chứa mật khẩu dev hoặc test là 0. |
| `actionlint .github/workflows/ci.yml` | Phiên bản 1.7.12 chạy trong container chỉ đọc, exit 0. Workflow chưa chạy trên runner do GitHub quản lý vì phiên này chỉ thao tác local. |

npm gặp lỗi `edgesOut` khi giải peer của Vitest, nên đã ghim cặp Vite/Vitest trước khi cài sạch. Đã sửa default export ẩn danh trong cấu hình Prisma test để đạt lint. Bản vá phụ thuộc `effect` xử lý các cảnh báo audit của chuỗi Prisma, chi tiết ở D14. npm vẫn báo ESLint 9 đã hết hỗ trợ, lý do giữ phiên bản này ghi ở D11.

Trong lần chạy dev đầu, Next.js tự thêm hai khối hướng dẫn vào `AGENTS.md`. Cấu hình ở D15 đã khiến Next.js gỡ hai khối tự sinh. Đã đối chiếu toàn bộ 5.127 byte của file với nội dung ban đầu.

Trạng thái bàn giao gồm dev server trên cổng 3000 và hai container DB cục bộ. Mọi tiêu chí M00 trong [kế hoạch](plans/M00.md) đã được xác minh trên máy này.

### M01 · 07-12-2026

Điểm xuất phát là commit `991054c` trên `main`, cây Git sạch. Đã kiểm tra đủ tài liệu đầu vào, mười skill, mã M00, lockfile, hai dịch vụ Compose và lịch sử DB test. Shell mặc định dùng Node 22.18.0. Phiên nghiệm thu dùng Node 22.23.5 theo `.nvmrc`, npm 10.9.9, Next.js 16.5.0 và Prisma 7.10.1. Hai cổng DB gắn vào loopback. Trước thay đổi, chạy `npm run test:integration` và cả hai test M00 đạt.

| Hạng mục | Tập tin chính và kết quả |
|---|---|
| M01.1 · Xác thực | `src/modules/auth/{password,session,validation}.ts`, `src/app/api/v1/auth/{login,session,logout}/route.ts`, `src/app/coach/{page,session-form}.tsx`, `src/app/page.tsx`. HLV đăng nhập, tải lại trang và đăng xuất. Token có hạn, lưu hash trong DB. |
| M01.2 · Quyền và API | `src/lib/api.ts`, `src/modules/teams/ownership.ts`, `src/app/api/v1/teams/[id]/route.ts`, `src/app/api/v1/health/route.ts`. Kiểm tra session, Origin, kích thước và schema Zod. GET/PATCH ràng buộc owner trong truy vấn. API chỉ trả các trường được chọn. |
| M01.3 · Dữ liệu | `prisma/schema.prisma`, `prisma/migrations/20261207000000_auth_data/migration.sql`, `prisma/{demo,seed}.ts`, hai file config Prisma, `.env.example`, manifest và lockfile. Chín bảng nghiệp vụ cùng hai bảng phiên và giới hạn đăng nhập. Zod 4.6.7 và jiti 2.7.0 đã có trong cây phụ thuộc M00, nay được khai báo trực tiếp. |
| M01.4 · Nghiệm thu | `tests/unit/auth.test.ts`, `tests/integration/foundation.test.ts`, `tests/e2e/auth.spec.ts`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `plans/M01.md` và nhật ký này. Quyết định D16–D20 ghi tham số xác thực, ranh giới owner, cấp slot HOME, seed và phạm vi dữ liệu M03. |

| Lệnh hoặc phép kiểm tra | Bằng chứng thực tế |
|---|---|
| `npx prisma validate`, `npm run db:generate` | Schema hợp lệ, sinh Prisma Client 7.10.1. |
| `npm run test:integration` trên DB test M00 | Áp dụng thêm `20261207000000_auth_data`. Đối chiếu ID, checksum và thời điểm hoàn tất của bản ghi migration M00 trước và sau đều trùng. Chạy lại báo “No pending migrations to apply”. |
| `prisma migrate deploy`, `prisma migrate status` trên DB trống | Tạo DB tạm tên `m01_fresh_<uuid>` trên container test, áp dụng cả M00 và M01, status báo schema cập nhật. Đã dọn đúng DB tạm của phép thử. |
| `npm run db:seed:test` hai lần | Cùng email và mật khẩu sinh ngẫu nhiên trong môi trường tiến trình, cả hai lệnh exit 0. Test integration xác nhận seed đồng thời giữ nguyên ID, hash, tên đội đã sửa và từ chối tài khoản thật hoặc mật khẩu khác. |
| `npm run lint`, `npm run typecheck`, `npm run test` | Lint đạt ngưỡng 0 cảnh báo, TypeScript strict đạt, 12/12 unit test đạt. |
| `npm run test:integration` lần cuối | 8/8 đạt trên PostgreSQL 16. Bao phủ FK khác chủ, PUUID và match ID trùng, role Flex, roster đối thủ 7 người, tranh chấp slot HOME cuối và tái sử dụng sau khi lưu lịch sử. |
| `npm run build`, `npm run test:e2e` | Production build đạt. 5/5 E2E Chromium đạt. Kiểm tra 401 khi thiếu hoặc hết phiên, 404 cho cả đọc và sửa đội khác chủ, đổi tên đội của mình, shape JSON, cookie và thu hồi phiên. Hai yêu cầu đăng nhập tranh lượt cuối nhận 200 và 429. |
| `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Prisma báo “No difference detected”. Các ràng buộc SQL riêng được kiểm tra trực tiếp trong integration test. |
| `npm audit --audit-level=low`, `git check-ignore .env`, đối chiếu nội dung qua Node | Audit báo 0 lỗ hổng. Git bỏ qua `.env`. Đã so giá trị bí mật cấu hình cục bộ với 80 file nguồn/tài liệu và 13 tài nguyên trình duyệt của bản build, 0 file trùng. |

**Lỗi đã sửa trong nghiệm thu.** Ở lượt E2E đầu, 4 ca xác thực nhận 403 do Next chuẩn hóa host trong URL loopback, trong khi Chromium gửi Origin theo địa chỉ thật. Đã đối chiếu giao thức và header Host của request tại `src/lib/api.ts`. Build và chạy lại toàn bộ E2E thành công, bao gồm ca từ chối Origin khác.

**Phạm vi xác minh.** DB và HTTP chạy thật trên loopback với tài khoản fixture. Phiên M01 chỉ chạy migration/seed trên DB kiểm thử. DB phát triển có hướng dẫn áp dụng và phục hồi trong README. GitHub-hosted CI chưa chạy. Không có blocker cho các gate M01.

### M02 · 07-12-2026

Xuất phát từ commit M01 `29c5a32` trên `main` với cây Git sạch. Đã đối chiếu đặc tả, kiến trúc, quyết định D18, kế hoạch M02, các skill, Prisma schema, DDL và mã xác thực. Node 22.23.5, npm 10.9.9, hai dịch vụ PostgreSQL 16.16 healthy. Chạy `npm run test:integration` trước khi sửa mã, 8/8 test nền đạt.

| Hạng mục | Tập tin và kết quả |
|---|---|
| M02.1 · Đội và cầu thủ | `src/modules/teams/{contracts,ownership,persistence}.ts`, `src/modules/players/service.ts`, route collection và detail dưới `src/app/api/v1/{teams,players}`. CRUD giới hạn theo owner, xác thực đầu vào, kiểm tra Riot ID trùng trước khi có PUUID, bảo vệ hồ sơ có liên kết. |
| M02.2 · Roster | `src/modules/teams/roster.ts`, hai route dưới `src/app/api/v1/teams/[id]/roster`. Khóa dòng đội trong transaction, cấp slot HOME, thêm hồ sơ và ghi danh nguyên tử. Lưu giai đoạn khi đổi vai trò hoặc rút người, nhận lại cầu thủ bằng cùng player ID. Truy vấn roster cho bước lineup kiểm tra số lượng ở server. |
| M02.3 · Giao diện | `src/app/coach/page.tsx`, các trang teams/players và form trong `src/app/coach/(management)/`. Đăng nhập, mở **Đội của tôi** để quản lý thành viên. Danh bạ cho phép mở hoặc sửa hồ sơ riêng. Có lịch sử phân trang, nhãn DEMO, số chỗ còn thiếu và trạng thái tải/lỗi/rỗng. |
| M02.4 · Nghiệm thu và hợp đồng | `tests/unit/roster.test.ts`, `tests/integration/roster.test.ts`, `tests/e2e/roster.spec.ts`, `plans/M02.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `README.md` và nhật ký này. D21–D24 ghi cách khóa đội, bảo toàn giai đoạn, xử lý danh tính và điều kiện số lượng. |

| Lệnh hoặc phép kiểm tra | Kết quả |
|---|---|
| `npx prisma validate`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Schema hợp lệ. Prisma báo “No difference detected” trên DB test M01. M02 dùng hai migration và dependencies hiện có. |
| `prisma migrate deploy`, `prisma migrate status` | Trên DB trống `m02_fresh_<uuid>` trong container test, áp dụng cả M00/M01 và status báo schema cập nhật. Sau kiểm tra đã dọn DB tạm. Trên DB test đang có dữ liệu, pretest báo “No pending migrations to apply”. |
| `npm run lint`, `npm run typecheck`, `npm run build` | ESLint đạt ngưỡng 0 cảnh báo, Next typegen/TypeScript strict và production build đạt. |
| `npm test` | 15/15 unit đạt. Có ca tập vai trò hợp lệ, vai trò trùng/thiếu primary, giới hạn sáu HOME, hai cách thêm hồ sơ và từ chối slot do client gửi. |
| `npm run test:integration` | 11/11 đạt trên PostgreSQL test. Dịch vụ chỉ nhận một lần thêm ở slot cuối và rollback hồ sơ của giao dịch thua. Đã kiểm tra hai mốc thời gian khi đổi vai trò, từ chối form cũ, rút/thêm lại, FK bảo vệ lịch sử, đối thủ bảy người, danh tính trùng và ID khác owner. |
| `npm run test:e2e` | 9/9 đạt qua Chromium và HTTP trên production build trỏ vào DB test. Hai POST đồng thời từ roster năm người trả 201 và 409. Chế độ lineup trả 409 khi thiếu, 200 khi đủ sáu và trở lại 409 khi rút người. Kiểm tra CRUD, đăng nhập và đọc/ghi khác chủ. |
| Ảnh Playwright | Đã xem `roster-desktop.png` và `roster-mobile.png` trong thư mục kết quả cục bộ `test-results`. Viewport 1280 × 840 và 390 × 844. Ở chiều rộng 390 px, trang roster có `scrollWidth <= innerWidth`. |

Lượt E2E đầu đạt 7/8. Hai ô chọn trong form thêm thành viên có tên truy cập chồng lấn do label bao cả văn bản option. Đã liên kết label và select bằng ID riêng. Kiểm thử chờ danh sách hiển thị trước khi chụp ảnh. Lượt cuối gồm cả luồng tạo/xóa đội đối thủ và hồ sơ độc lập, 9/9 đạt.

**Phạm vi và khôi phục.** Tất cả thao tác kiểm thử dữ liệu dùng DB riêng trên loopback. Có thể quay lại ứng dụng M01 trên cùng schema và giữ nguyên dữ liệu roster. Các gate M02 đã xác minh local. GitHub-hosted CI chưa chạy. M03 chưa bắt đầu.

### M03 · 07-12-2026

Xuất phát từ commit M02 `ff8f46f`, nhánh `main` sạch. Đã đối chiếu kế hoạch, mã nguồn, các tài liệu V1.1 và skill của repo. Node 22.23.5 theo `.nvmrc`, PostgreSQL 16.16 trên loopback. Trước thay đổi, `npm run test:integration` đạt 11/11 ca M00–M02.

| Hạng mục | Bàn giao |
|---|---|
| M03.1 · Giao tiếp Riot | `src/integrations/riot/{client,contracts,rate}.ts` kiểm tra payload, định tuyến ACCOUNT/LEAGUE/MATCH theo platform và chia sẻ giới hạn gọi trong PostgreSQL. Với VN2, các host account, league và match lần lượt là `asia`, `vn2`, `sea`. |
| M03.2 · Tài khoản và danh mục | Hạng Solo/Duo có thời điểm lấy, Data Dragon vi_VN dùng ID tướng dạng số. API danh mục và trang `/coach/sync` cho phép tìm và cập nhật danh mục. |
| M03.3 · Trận và timeline | `src/modules/sync/{matches,history}.ts` nhập lịch sử queue 420 theo owner. Lưu 10 participant, patch, thời lượng giây, nguồn và timeline. Liên kết hồ sơ theo PUUID. Phân biệt vị trí chưa biết, trận bỏ qua, chi tiết thiếu và timeline chưa lấy được. |
| M03.4 · Job và giao diện | `src/modules/sync/{checkpoint,service}.ts`, các route `/sync/jobs` và hồ sơ cầu thủ. Mặc định 50 trận, tối đa hai trận mỗi lô. Có tiến độ, lease, thời hạn retry và tiếp tục từ lần ghi cuối. D25–D29 ghi các quyết định trong [nhật ký kỹ thuật](docs/DECISIONS.md). |

| Kiểm tra đã chạy | Kết quả trên máy phát triển |
|---|---|
| `npm run db:generate`, `npx prisma validate --config prisma.test.config.ts`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Sinh Prisma Client, schema hợp lệ, diff báo “No difference detected” trên DB test. |
| `prisma migrate deploy`, `prisma migrate status` trên hai DB tạm trong container test | DB trống áp dụng đủ ba migration. DB có schema M02, một cầu thủ và một job cũ nâng lên M03 giữ nguyên tên cầu thủ, hạng và checkpoint cũ là null, requested_count mặc định 50. Đã dọn hai DB tạm vừa tạo. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Cả ba lệnh exit 0. Build tạo các trang quản lý và API M03. |
| `npm test` | 25/25 đạt. Bao phủ routing, 401/403/404/429/5xx, timeout, khóa chỉ gửi cho Riot, queue/remake, vai trò chưa biết và chỉ số thiếu. Một lượt chạy cùng nhiều bước build/kiểm tra có một ca scrypt M01 vượt timeout 5 giây. Chạy lại riêng đạt 25/25 với cùng cấu hình. |
| `npm run test:integration` | 18/18 đạt. PostgreSQL xác nhận hai đồng đội cùng nhập một trận, phân quyền hai HLV, bổ sung timeline thiếu, dừng theo Retry-After, giới hạn retry, tiếp tục sau gián đoạn và từ chối ghi bằng lease cũ. |
| `npm run test:e2e` | 10/10 đạt qua Chromium trên production build. HTTP/UI kiểm tra hồ sơ VN, thiếu khóa, retry từ checkpoint, tiến độ sau tải lại và giới hạn owner. Playwright dùng DB test và tắt khóa Riot. |
| `git check-ignore .env`, đối chiếu giá trị bí mật bằng Node | Git bỏ qua `.env`. Đã so khóa Riot và thông tin kết nối DB với 127 file nguồn/tài liệu và 19 tài nguyên trình duyệt của build, 0 file chứa giá trị đã cấu hình. |

**Smoke Riot thật.** Đã chạy riêng `npm run test:riot:live -- --reporter=verbose --disableConsoleIntercept` trên DB test cổng 55433. Các Riot ID lấy từ [bảng xếp hạng VN công khai](https://op.gg/lol/leaderboards/tier?page=1&region=vn&tier=all&type=ladder). Mỗi tài khoản được tra PUUID và hạng, sau đó đồng bộ hai lượt trên cùng workspace. Ở lượt kiểm tra cuối, cả sáu job trả COMPLETED, mỗi job xử lý 2/2 trận.

| Riot ID | Hạng Solo/Duo khi tra | Hai match ID ghi nhận ở cả hai lượt |
|---|---|---|
| Woshiri#201 | Challenger | VN2_1661684037, VN2_1661671181 |
| Lâm Triều Anh#1607 | Challenger | VN2_1664623746, VN2_1664584665 |
| cẩm tú 2023#1104 | Challenger | VN2_1664702936, VN2_1664685474 |

PostgreSQL ghi nhận 6 trận duy nhất của workspace, 60 participant, 6 timeline AVAILABLE. Cả 6 trận thuộc queue 420, patch 16.23. Catalog Data Dragon 16.23.1 có 173 tướng. Đã dọn dữ liệu thuộc workspace smoke sau kiểm tra. Danh mục dùng chung còn trên DB test.

**Phạm vi bàn giao.** Migration M03 chỉ thêm cột và bảng. Có thể quay lại ứng dụng M02 trên schema đã mở rộng và giữ các bản ghi đã nhập. Trong phiên này chỉ DB kiểm thử được áp dụng migration. DB phát triển chưa áp dụng M03. Smoke thật giới hạn ở VN2 và hai trận mỗi tài khoản. CI trên runner GitHub chưa chạy. Các tiêu chí local của [kế hoạch M03](plans/M03.md) đã đạt.

### M04 · 07-12-2026

Bắt đầu từ `dde5bfa` trên nhánh `main`, cây Git sạch. Đã đối chiếu hợp đồng Riot M03, A01–A03, kế hoạch M04, lịch sử nghiệm thu và các skill. Checklist trong `plans/M03.md` còn để trống, nhưng mã nguồn, migration và nhật ký M03 có kết quả fixture lẫn smoke VN. Chạy lại `npm run test:integration` trước thay đổi đạt 18/18. Dùng Node 22.23.5, npm 10.9.9 và PostgreSQL 16.16. Hai dịch vụ Compose dev/test healthy.

| Hạng mục | Bàn giao |
|---|---|
| M04.1 · Chỉ số | `src/config/player-analytics.ts` khai báo ngưỡng, trọng số, thành phần cốt lõi, tham số mẫu và tiêu chí tướng. Engine `src/engines/player/{math,timeline,profile,types}.ts` đọc thống kê M03 và tính bằng thời điểm UTC được truyền vào. |
| M04.2 · Bằng chứng | Hiệu suất theo vai trò, độ ổn định, ba giai đoạn, năm trục phong cách, mẫu thô/hiệu dụng, độ phủ, độ tin cậy. Dấu vết từng trận có số thô, ngưỡng, điểm và trọng số. Giá trị thiếu giữ null. |
| M04.3 · Lưu trữ và API | Migration `20261207020000_player_analytics`, `src/modules/analytics`, route `/api/v1/players/:id/profiles`. Lưu cùng lúc năm hồ sơ, khóa theo cầu thủ, lọc owner/nguồn. Bể tướng có tỷ lệ chọn/thắng, WR hiệu chỉnh, phân loại và nhãn HLV có lý do. |
| M04.4 · Dashboard và DEMO | Mở **Cầu thủ → Phân tích theo vai trò**. Dashboard có chọn vai trò, nguồn, patch, số trận, radar, giải thích và lịch sử phân trang. Thêm Recharts 3.11.3, react-is 19.3.1 theo React hiện có. Tùy chọn seed `--analytics` tạo DEMO Flex với 7 trận TOP, 5 trận SUPPORT. Hướng dẫn trong [README](README.md#phân-tích-cầu-thủ). |

| Lệnh hoặc phép kiểm tra thực tế | Kết quả |
|---|---|
| `npm run db:generate`, `npx prisma validate --config prisma.test.config.ts`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Sinh client, schema hợp lệ, Prisma báo “No difference detected” trên DB test. |
| `prisma migrate deploy`, `prisma migrate status`, hai lần `prisma db seed -- --analytics` | Trên DB trống tạm trong container test, áp dụng đủ bốn migration. Sau hai lần seed vẫn có 1 HLV, 1 cầu thủ, 12 trận và 120 participant. Trên DB tạm thứ hai, đã áp dụng ba migration cũ, thêm cầu thủ có rank JSONB và nâng lên M04. ID và rank cũ đọc lại đúng, bảng hồ sơ mới có 0 dòng. Đã dọn hai DB tạm. |
| `npm test` | 34/34 đạt. Chín ca M04 kiểm tra biên chuẩn hóa, thiếu so với 0, KDA/KP, frame và sự kiện phút 15/25, mẫu nhỏ, trọng số 30 ngày, công thức độ ổn định, tướng, nguồn/patch, trận chưa kết thúc và kết quả giống hệt khi đảo thứ tự đầu vào với cùng asOf. |
| `npm run test:integration` | 21/21 đạt trên DB test cổng 55433. Bao gồm đọc bản ghi do luồng M03 ghi từ adapter fixture, loại trận chưa kết thúc, lưu hồ sơ Flex, lọc nguồn, phân trang, từ chối owner khác qua service/FK và giữ nhãn HLV khi tính lại đồng thời. |
| `npm run lint`, `npm run typecheck`, `npm run build` | ESLint 0 cảnh báo, TypeScript strict và bản build production đều exit 0. |
| `npm run test:e2e` | 11/11 đạt trên Chromium và production build. Đối chiếu điểm TOP hiển thị với API đã tính, mở bằng chứng ở trang 2, chuyển SUPPORT, sửa nhãn và reload, kiểm tra MID thiếu mẫu, 401/404/422. Đã xem ảnh desktop 1280 × 840 và mobile 390 × 844 trong `test-results`. Ca mobile kiểm tra giới hạn nhãn radar và chiều rộng trang. |

Lượt tích hợp chạy đồng thời với production build có hai ca M01/M03 vượt timeout 5 giây. Chạy riêng đạt với cùng cấu hình. Ca nối M03 ban đầu dùng fixture có tổng số mạng của đội bằng 0 nên TOP thiếu thành phần bắt buộc. Đã sửa fixture của ca kiểm tra có điểm và giữ riêng unit test cho mẫu 0 mạng. Lượt E2E đầu chọn nhãn chênh vàng ở hai trận, đã giới hạn kiểm tra theo ID trận đang mở. Ảnh mobile phát hiện nhãn trục dài bị cắt, đã rút ngắn nhãn biểu đồ và giữ diễn giải đầy đủ ở danh sách. Lượt cuối đạt với kiểm tra biên nhãn. Trong công cụ kiểm tra DB tạm, lần đầu gọi trực tiếp Prisma thiếu `jiti` trong PATH. Đã chạy lại với PATH của npm và xác minh seed lặp thành công.

Các quyết định D30–D34 và giới hạn hiệu chuẩn có trong [nhật ký kỹ thuật](docs/DECISIONS.md#m04--07-12-2026). Các tiêu chí M04 đã xác minh local. Chỉ chạy migration trên DB kiểm thử. M04 dùng fixture và dữ liệu đã lưu, không chạy lại smoke Riot trực tuyến hoặc CI trên runner GitHub. M05 chưa triển khai.

### M05 · 08-12-2026

M04 đã được nghiệm thu ở commit `e9e21f9`. Trước khi thêm M05, `npm run test:integration` đạt 21/21. Môi trường kiểm tra dùng Node 22.23.5, npm 10.9.9 và PostgreSQL 16.16. M05 đọc dữ liệu lịch sử đã lưu nên không có phụ thuộc bên ngoài chặn nghiệm thu.

| Hạng mục | Bàn giao |
|---|---|
| M05.1 · Phối hợp theo vai trò | `src/engines/lineup/synergy.ts` và `src/modules/lineups/evidence.ts` đối chiếu lịch sử từng cặp. Ma trận 6 × 6 cho chọn vai trò và xem số trận cùng bên, bằng chứng về mạng và mục tiêu, tín hiệu phong cách, độ phủ và độ tin cậy. |
| M05.2 · Sinh và so sánh đội hình | `src/engines/lineup/generate.ts` liệt kê cách phân năm vai trò và một dự bị theo roster HOME và các vị trí HLV khóa. Ba mục tiêu là cân bằng, áp lực đầu trận và kiểm soát bản đồ. HLV chọn phương án đối chiếu để xem chênh lệch và thành phần thiếu dữ liệu. |
| M05.3 · Lưu và xác nhận | Migration `20261208000000_lineup_synergy`, dịch vụ `src/modules/lineups` và năm endpoint có kiểm tra owner. Mỗi lần sinh ghi phương án, thành viên và bằng chứng trong một giao dịch. Khi chốt, kiểm tra lại phiên bản và cả sáu thành viên. Lưu lựa chọn, vai trò, trọng số, bộ lọc, điểm và thời gian xác nhận. |
| M05.4 · Luồng HLV | Từ **Đội nhà → Phối hợp và đội hình**, HLV có thể tạo hồ sơ chuẩn bị, so sánh, chốt và mở lại đội hình. Seed tùy chọn `--lineups` tạo bộ DEMO riêng. [Hướng dẫn sử dụng](README.md) · [Hợp đồng API](docs/ARCHITECTURE.md#hợp-đồng-m05) · [Quyết định D35–D38](docs/DECISIONS.md#m05--08-12-2026) |

| Phép kiểm tra đã chạy | Kết quả |
|---|---|
| `npm test` | 40/40 đạt. Sáu ca M05 kiểm tra 15 cặp đối xứng, loại trận khác bên hoặc sai vai trò, so sánh kết quả với phép liệt kê hoán vị độc lập, khóa vị trí và dự bị, thiếu dữ liệu, vai trò cạnh tranh cùng một người, ba mục tiêu và trường hợp cùng phương án đứng đầu. |
| `npm run test:integration` | 24/24 đạt trên DB test cổng 55433. Roster sáu người có thể chơi mọi vai trò sinh 720 phương án và lưu 4.320 dòng thành viên. Hai yêu cầu chốt phương án khác nhau chỉ có một yêu cầu thành công. Gửi lại cùng lựa chọn trả về bản đã lưu. Sau khi đổi tên cầu thủ và tính lại hồ sơ, bằng chứng đã chốt vẫn giống hệt. Đã kiểm tra tách owner, nguồn, patch và từ chối chốt khi membership thay đổi. |
| `npm run db:generate`, `npx prisma validate --config prisma.test.config.ts`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Sinh Prisma Client thành công. Schema hợp lệ và khớp DB test. |
| `prisma migrate deploy`, `prisma migrate status`, `prisma db seed -- --lineups` | Trên DB tạm mới, áp dụng đủ năm migration. Seed hai lần vẫn có 1 HLV, 6 cầu thủ, 12 trận DEMO và 120 participant. Trên DB tạm thứ hai, nâng từ bốn migration M04 lên M05 rồi đọc lại đúng ID, rank JSON và nội dung hồ sơ vai trò mẫu 12 trận đã lưu trước khi nâng. Hai DB tạm đều thuộc container test. |
| `npm run lint`, `npm run typecheck`, `npm run build` | ESLint với ngưỡng 0 cảnh báo, TypeScript strict và production build đều đạt. |
| `npm run test:e2e` | 12/12 đạt trên Chromium với production build. Ca M05 đi từ trang đội nhà, đổi nguồn và vai trò, xử lý khóa trùng, sinh sáu phương án, đối chiếu, chọn mục tiêu kiểm soát, xác nhận và mở lại đúng lựa chọn. Ca này cũng kiểm tra phản hồi 401, 404 và 409. |
| `npm run build` và `npm run test:e2e -- tests/e2e/lineups.spec.ts` sau chỉnh giao diện | Build đạt, ca M05 đạt 1/1. Đã xem ảnh ở 1280 × 840 và 390 × 844. Trên mobile, kiểm tra tự động xác nhận cột tên rộng ít nhất 88 px và giữ nguyên khi cuộn ngang trong bảng, trang không tràn ngang. |

Ca kiểm tra sinh đồng thời ban đầu phát hiện lỗi tuần tự hóa PostgreSQL `40001` qua Prisma `P2010`. Dịch vụ đã xử lý lỗi này thành HTTP 409 để HLV tải lại đúng phiên bản. Lượt tích hợp đầy đủ sau sửa đã đạt. Việc xem ảnh phát hiện cột tên trong ma trận bị ép xuống từng ký tự, dẫn đến chỉnh giao diện và chạy riêng lại ca M05 trên bản build mới.

Điểm và độ tin cậy dùng bộ quy tắc thử nghiệm `lineup-1.1.0`. Các kiểm tra M05 dùng dữ liệu kiểm thử có nguồn rõ ràng. Smoke Riot trực tuyến và CI trên GitHub chưa chạy cho M05. Migration và seed kiểm thử chỉ chạy trong PostgreSQL test.

### M06 · 08-12-2026

Bắt đầu từ cây Git sạch ở `265a389` (M05). M04 và M05 đã nghiệm thu. Trước thay đổi, `npm run test:integration` đạt 24/24 trên PostgreSQL test 16.16, cổng 55433. Môi trường dùng Node 22.23.5 và npm 10.9.9.

| Hạng mục | Kết quả |
|---|---|
| M06.1 · Roster và lịch sử | Tái sử dụng quản lý đội, cầu thủ, Riot ID và job M03. Đối thủ có thể chưa rõ vai trò. Đội nhà vẫn cần vai trò chính. Job mặc định lấy Solo/Duo, cho phép yêu cầu Flex với cầu thủ đối thủ, ghi queue vào checkpoint và kiểm tra queue của từng trận. |
| M06.2 · Xu hướng cá nhân | `src/config/scouting.ts`, `src/engines/scouting/report.ts` và bộ tính M04. Báo cáo theo vai trò quan sát được, có điểm đe dọa, bằng chứng chuyên tướng, số trận tử vong trước phút 15, chênh vàng phút 15, điểm theo pha và tỷ trọng tài nguyên. Trường hợp thiếu mẫu hiển thị cùng mẫu số thực tế. |
| M06.3 · Bằng chứng cấp đội và bản đã chốt | `src/modules/scouting/service.ts`, migration `20261208010000_opponent_scouting` và API. Chỉ dùng trận Flex có năm người trong roster hiện tại cùng bên. Lưu bộ lọc, thời gian, quy tắc và bằng chứng của bản HLV đang xem. Chốt một lần theo đúng đối thủ và chủ sở hữu. |
| M06.4 · Giao diện và DEMO | Từ **Danh sách đội → đội đối thủ → Báo cáo đối thủ**, HLV mở bằng chứng từng trận rồi chốt vào hồ sơ chuẩn bị M05. Hồ sơ mở lại đúng phiên bản dù đã có báo cáo mới. [Cách dùng và seed DEMO](README.md#báo-cáo-đối-thủ) · [Hợp đồng API](docs/ARCHITECTURE.md#hợp-đồng-m06) · [Quyết định D39–D42](docs/DECISIONS.md#m06--08-12-2026) |

| Lệnh hoặc phép kiểm tra thực tế | Bằng chứng |
|---|---|
| `npm test` | 44/44 đạt. Bốn ca riêng của M06 kiểm tra ngưỡng chuyên tướng, điểm đe dọa, mốc 15:00, nhiều lần chết trong cùng trận, thiếu frame hoặc victim, pha, vàng, tài nguyên, vai trò chưa biết và tách queue/nguồn. |
| `npm run test:integration` | 27/27 đạt. Trong DEMO, 16 trận cá nhân cho 8/15 trận chết sớm có timeline dùng được. Trong ba trận Flex, chỉ hai trận đủ năm người cùng bên. Kiểm tra owner, FK sai đối thủ, tranh chấp khi chốt và giữ nguyên bằng chứng sau đổi tên, tính lại hồ sơ. Adapter Riot fixture kiểm tra job Flex tiếp tục qua hai lô, bỏ ID trùng, loại trận queue khác và loại trận có người bên đối diện. |
| `npm run test:integration -- tests/integration/scouting.test.ts` | Sau khi đổi phép tra cầu thủ trong test sang ID, chạy riêng lại đạt 3/3. |
| `npm run db:generate`, `npx prisma validate --config prisma.test.config.ts`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --config prisma.test.config.ts --exit-code` | Sinh client thành công. Schema hợp lệ, diff trên DB test báo “No difference detected”. |
| `prisma migrate deploy`, `prisma migrate status`, `prisma db seed -- --scouting` | DB tạm mới chạy đủ sáu migration. Seed hai lần vẫn có 1 HLV, 5 cầu thủ, 19 trận và 190 participant. DB tạm khác được tạo từ năm migration M05 rồi nạp một đội hình đã xác nhận. Sau nâng M06, ID phương án, JSON xác nhận, JSON ngữ cảnh, sáu vai trò roster và sáu thành viên đội hình đều được bảo toàn. Các DB tạm đã được dọn. |
| `npm run lint`, `npm run typecheck`, `npm run build` | ESLint đạt với ngưỡng 0 cảnh báo, TypeScript strict và production build đều exit 0. Đã kiểm tra lại typecheck sau lần chỉnh test cuối. |
| `npm run test:e2e` | 13/13 đạt trên Chromium với production build. Ca M06 kiểm tra HTTP 401/404/422, mở số liệu và bằng chứng tướng, xem năm tài khoản trong trận, chốt, tạo báo cáo mới rồi tải lại đúng bản cũ. Đã xem ảnh 1280 × 840 và 390 × 844. Ca mobile kiểm tra trang không tràn ngang. |

Các lượt kiểm tra ban đầu phát hiện fixture chọn sai vị trí của đối thủ TOP, locator trùng với option ẩn và thao tác reload xảy ra trước khi điều hướng xong. Đã sửa dữ liệu kiểm thử, giới hạn locator theo cầu thủ và chờ URL đúng trước khi reload. Lượt E2E chạy sáu worker cũng gặp HTTP 429 do máy chủ giới hạn bốn phép kiểm tra mật khẩu đồng thời. Playwright hiện chạy tối đa bốn worker. Lượt đầy đủ sau sửa đạt 13/13, gồm cả ca kiểm tra rate limit. Hai lỗi tham số SQL trong công cụ tạo dữ liệu nâng cấp tạm đã được sửa trước khi xác minh lại migration M05 → M06.

Các tiêu chí trong kế hoạch M06 đã được xác minh cục bộ. Luồng Flex được kiểm tra bằng adapter giả lập và DEMO. Chưa chạy smoke Flex với Riot thật hoặc CI trên GitHub cho M06. Migration và seed nghiệm thu chỉ chạy trên PostgreSQL test.

### M06 · Sửa sáu phát hiện sau rà soát, 08-12-2026

| Phát hiện | Kết quả đã kiểm tra |
|---|---|
| Riot ID mới bị gắn với lịch sử tài khoản cũ | Đổi `One#VN` sang `Two#VN` cho nhãn chưa xác minh. Khi adapter trả PUUID khác, tạo báo cáo trả 409. Đổi tên hợp lệ về cùng PUUID cho đúng tên mới và vẫn giữ một trận. Bản RIOT 1.0.0 có bằng chứng trận phải tạo lại trước lần chốt đầu. Bản đã chốt vẫn đọc và chốt lại đúng ID. |
| Thiếu trận Solo/Duo nhập trước khi thêm cầu thủ | Tìm đúng slot JUNGLE bằng PUUID trong cùng HLV. HLV khác dùng cùng PUUID thấy 0 trận. Sau khi nhập lại và gắn trực tiếp slot với cầu thủ, mẫu vẫn là 1. |
| Thiếu GD15 cho người đi rừng | Năm trận đủ dữ liệu cho 5/5 trận âm, trung vị −500 vàng. Bỏ một frame và làm mơ hồ vai trò đối phương ở một trận khác còn 3 mẫu, chưa đủ kết luận yếu đường. |
| Tin cậy Flex bỏ qua tuổi và độ phủ | Với 30 kết quả biết được, dữ liệu mới đạt HIGH. Cùng mẫu ở mốc tính muộn hơn đạt MEDIUM. Thêm tám trận thiếu kết quả cũng hạ một bậc. Toàn bộ kết quả trống trả INSUFFICIENT. |
| Làm tròn trước ngưỡng tài nguyên | Test kiểm tra cả hai mép. Dưới 25% và trên 15% dù rất sát ngưỡng vẫn chưa gán nhãn. Đúng 25% hoặc 15% gán nhãn tương ứng khi đủ mẫu. |
| DEMO trùng tướng, K/D/A lệch timeline | Kiểm tra 19 trận có 10 tướng phân biệt. Đối chiếu K/D/A từng slot với sự kiện trong mọi timeline có sẵn. Hai lần chạy lại seed trên fixture kiểu cũ giữ ID trận, roster, 19 trận và bằng chứng của báo cáo đã chốt. |

Trước khi sửa, `npm test -- tests/unit/scouting.test.ts` thất bại 4/10 ca, `npm run test:integration -- tests/integration/scouting.test.ts` thất bại 3/6 ca. Sau khi sửa, hai lượt chạy riêng đạt 10/10 và 6/6. Hai ca tương thích bản cũ được bổ sung sau đó và nằm trong lượt tích hợp đầy đủ.

Trên Node 22.23.5, `npm test` đạt **50/50**, `npm run test:integration` đạt **32/32** trên PostgreSQL `esports_coach_test` tại cổng 55433. Sáu migration hiện có đã được áp dụng trước lượt kiểm tra. Lần chạy tích hợp đầy đủ đầu tiên có hai ca quá 5 giây và lỗi FK khi bộ sync dọn ID tướng dùng chung với scouting. Đã tách ID fixture của hai bộ và chạy lại với timeout, assertion và mức song song gốc của Vitest. `npm run lint` và `npm run typecheck` đều exit 0.

Production build (`npm run build`) exit 0. `npm run test:e2e` đạt **13/13** trên Chromium qua localhost, gồm nhãn Riot ID chưa xác minh cho cả năm người, 8/15 trận chết sớm, bằng chứng chuyên tướng và mở lại đúng bản đã chốt. `git diff --check` đạt. Lượt này dùng adapter Riot giả lập và PostgreSQL test. Chưa chạy smoke với Riot thật hoặc CI trên GitHub. Dừng ở M06.

Quyết định về xác minh tài khoản, phiên bản snapshot và các ngưỡng được ghi tại [D43](docs/DECISIONS.md#m06--08-12-2026).

### Rà soát M01–M06 trước M07 · 08-12-2026

Đối chiếu checkout `3b918d7`, AGENTS.md, đặc tả V1.1, quy tắc trong 10 skill và sáu kế hoạch. GitHub ghi nhận lint, typecheck và unit thành công. Integration thất bại ở seed lineup với Prisma `P2002`, PostgreSQL `23505 / champions_pkey`. Build và E2E của lượt đó bị bỏ qua. [Workflow 48013167145](https://github.com/dinhhuy-project/esports-coach-platform/actions/runs/48013167145)

| Mốc | Phạm vi rà soát và kết quả |
|---|---|
| M01 | Kiểm tra lại phiên hết hạn, logout, giới hạn đăng nhập, quyền đọc/ghi của hai HLV và migration trên DB test. |
| M02 | Giữ giới hạn sáu người khi thêm đồng thời, lịch sử membership và quyền theo HLV. Sửa đổi PUUID và xóa hồ sơ khi đã có trận nhập qua một cầu thủ khác. Hai thao tác nay trả 409 dù slot còn để trống player ID. |
| M03 | Lịch sử Solo/Duo nay nhận slot theo PUUID cùng HLV khi chưa gắn player ID. Ca hồi quy kiểm tra cả trước và sau khi nhập lại cùng trận và kiểm tra HLV khác. Đã đối chiếu các ca retry/rate limit, lease, khử trùng và cập nhật checklist M03 theo bằng chứng đã lưu. |
| M04 | Đối chiếu và chạy lại kiểm tra vai trò, nguồn, thời điểm kết thúc trận, thiếu dữ liệu so với số 0, tính lại và lưu nhãn HLV. Seed analytics dùng chung cách ghi catalog với M05 và M06. |
| M05 | Ma trận trước đây cho 0 trận khi đồng đội được thêm sau lần nhập. Sửa phép lấy hai cửa sổ lịch sử để khôi phục đúng slot. Test nay thấy một trận, một mạng cùng tham gia cả trước và sau lần nhập lại. Kiểm tra lại ràng buộc sáu người, năm vai trò, khóa vị trí, xác nhận đồng thời và snapshot. |
| M06 | Kiểm tra lại Riot ID, dữ liệu cá nhân 420 và dữ liệu đội 440, bằng chứng thiếu và báo cáo đã chốt. Khóa khi seed scouting vẫn tuần tự hóa hai lượt của cùng HLV và cho phép các seed khác tham chiếu HLV qua FK. |

**Tái hiện và sửa lỗi CI.** Ca hồi quy giữ giao dịch chèn metadata Riot chưa commit rồi chờ PostgreSQL xác nhận seed DEMO đang tranh cùng ID. Với vòng `upsert(update: {})` cũ, test thất bại đúng `champions_pkey`. Ba seed nay dùng một lệnh `createMany({skipDuplicates:true})`, sắp ID tăng dần cùng thứ tự với Data Dragon. Test xác nhận metadata gốc còn nguyên và tướng thứ hai được chèn đúng một lần sau hai lượt seed. Khi hoàn thiện test, phép quan sát khóa ban đầu qua `pg_stat_activity` có lần không thấy kết nối mới trong cùng giao dịch. Chuyển sang quan sát trực tiếp `pg_locks` và `pg_blocking_pids`. [Quyết định D44](docs/DECISIONS.md#m06--08-12-2026)

**Kiểm tra DB mới.** Áp dụng sáu migration trên một DB tạm mới của dịch vụ test. Với catalog ban đầu rỗng, gọi đồng thời seed M04, M05, M06 cho hai HLV rồi lặp lại cả sáu lời gọi. Cả hai lượt đều có đúng 10 tướng, 24 cầu thủ, 86 trận và 860 slot. Đã dọn DB tạm sau khi kiểm tra. Lượt tích hợp riêng cho database và scouting đạt 13/13 sau khi sửa các ca hồi quy.

| Bộ kiểm tra trên bản sửa | Kết quả quan sát |
|---|---|
| Máy phát triển, Node 22.23.5 / npm 10.9.9 | `npm run lint` và `npm run typecheck` exit 0. `npm test` đạt 50/50, `npm run test:integration` đạt 35/35, `npm run build` exit 0 và `npm run test:e2e` đạt 13/13 trên Chromium. `git diff --check` đạt. |
| Linux Debian Bookworm, Node 22.23.5, PostgreSQL 16.16 hoàn toàn mới | `npm ci` thành công. `npm run test:integration` áp dụng đủ sáu migration và đạt 35/35 với cấu hình Vitest của repository. Container và DB test riêng đã được dọn. |

Các lượt kiểm tra trên dùng adapter Riot giả lập và dữ liệu test. Chưa chạy lại smoke Riot thật trong đợt rà soát này. Bản sửa ở working tree, chưa có kết quả GitHub Actions cho bản sửa. M07 vẫn ở trạng thái `NOT_STARTED`.

### M07 · 09-12-2026 · Four-layer Tactical Engine

**Điều kiện đầu vào.** Checkout ban đầu sạch tại `c64b064`. Workflow Foundation checks của commit này thành công. Trước khi đổi mã, bộ integration M01–M06 đạt 35/35 trên PostgreSQL test. M05 có bản xác nhận đội hình và M06 có báo cáo scouting theo ID, đủ để bắt đầu M07. [GitHub Actions của c64b064](https://github.com/dinhhuy-project/esports-coach-platform/actions/runs/48063042727)

| Hạng mục | Bằng chứng nghiệm thu |
|---|---|
| M07.1 · Bốn lớp | `src/engines/tactics` đọc bằng chứng đội hình và đối thủ, chọn một chiến lược chính và giao năm nhiệm vụ theo starter. Unit kiểm tra cả hai hướng TOP/BOT, thứ tự bằng chứng, mẫu thiếu, patch hoặc nguồn khác nhau, tín hiệu cặp chỉ dự đoán và hook tướng đã chốt. Mỗi nhiệm vụ có căn cứ, điều kiện và dự phòng. Khi dùng phương án mặc định, cỡ mẫu và điểm phù hợp của luật nhận `null`. |
| M07.2 · Lưu kế hoạch | `src/modules/tactics`, hai route trong `src/app/api/v1/preparations/[id]` và bảng `tactical_revisions` lưu phiên bản gắn với HLV, hồ sơ, đội hình đã chốt. Hai yêu cầu sửa cùng revision cho một thành công và một 409. Integration kiểm tra từ chối sai HLV, sai phương án, revision trùng, sửa phiên bản đã chốt và đọc lại cả bản gốc lẫn chỉnh sửa sau khi sinh bản mới. |
| M07.3 · Giao diện HLV | Từ trang đội hình mở **Kế hoạch chiến thuật**. E2E đi qua sinh → sửa nhiệm vụ TOP → chốt → tải lại → xem hai bản trước. Chromium kiểm tra bốn tiêu đề, đúng năm nhiệm vụ, hai trận Flex của fixture và chiều rộng 390 px. HLV thấy riêng đề xuất ban đầu và chỉ dẫn đã lưu. Ca E2E ghi `tactics-desktop.png` (1280 px) và `tactics-mobile.png` (390 px) vào `test-results/`. |

**Dữ liệu và migration.** Trên hai DB dùng một lần của dịch vụ PostgreSQL test, đã triển khai đủ bảy migration từ DB trống và thử riêng đường nâng từ M06. Trước khi nâng, dùng sáu migration, mã xác nhận đội hình tại `c64b064` và dữ liệu DEMO để tạo hồ sơ có đội hình cùng báo cáo đã chốt. Sau migration và sau lần sinh chiến thuật đầu tiên, ID đội hình, báo cáo, revision M05 cùng checksum JSON của ngữ cảnh, xác nhận và scouting vẫn khớp. Bản đội hình cũ thiếu danh sách tướng vẫn sinh đủ năm nhiệm vụ. Đã dọn hai DB tạm. Khi cần quay lại ứng dụng M06, có thể giữ bảng bổ sung và các phiên bản chiến thuật để đọc lại khi nâng tiếp.

| Kiểm tra cục bộ | Kết quả |
|---|---|
| `npm run db:generate`, Prisma validate và migrate diff với `prisma.test.config.ts` | Sinh client 7.10.1 thành công, schema hợp lệ và DB test không có chênh lệch với schema. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Cả ba exit 0 trên Node 22.23.5. |
| `npm test`, `npm run test:integration` | 54/54 unit, 37/37 integration đạt. Integration dùng DB `esports_coach_test` trên loopback. |
| `npm run test:e2e` | 14/14 đạt trên Chromium với production build cục bộ. Đã sửa ca xem lịch sử để chờ đúng revision giữa hai lần chuyển trang và chờ nội dung sau khi tải lại. |
| `git diff --check`, kiểm tra khoảng trắng cuối dòng ở 14 file mới | Đạt. |

Các ca M07 dùng fixture và dịch vụ ứng dụng thật trên PostgreSQL test. Chưa chạy smoke Riot trực tiếp hoặc GitHub Actions cho diff M07. Luật và ngưỡng là heuristic thử nghiệm. Metadata tướng và lịch sử Fearless cần cho R08–R10, R12 được ghi ở [D45–D48](docs/DECISIONS.md#m07--09-12-2026). Gate M07 không phụ thuộc các nguồn này. Dừng ở M07.

### M08 · 09-12-2026 · Standard Draft Studio

**Phụ thuộc.** Checkout sạch tại `7b5de1c`. Đã kiểm tra Foundation checks của chính SHA này thành công. M07 cung cấp đội hình xác nhận và phiên bản chiến thuật, M03 có catalog theo ID. Đã dùng Node 22.23.5 theo `.nvmrc`, npm 10.9.9 và PostgreSQL 16 trên dịch vụ test cục bộ. [GitHub Actions của M07](https://github.com/dinhhuy-project/esports-coach-platform/actions/runs/48187484434)

| Hạng mục | Bằng chứng |
|---|---|
| M08.1 · Bộ luật | `src/engines/draft` tái lập lượt kế tiếp từ lịch sử. Unit đối chiếu một bảng 20 lượt độc lập, thử sai bên/sai hành động ở từng lượt, mọi tướng đã dùng, ID ngoài catalog và lượt thứ 21. Bao phủ cả đổi chỗ, undo, reset, clone, vai trò đối thủ chưa biết và quy tắc chọn phiên bản catalog. |
| M08.2 · Ghi và chốt | `src/modules/drafts`, các route `/api/v1/drafts` và hai bảng mới lưu bên nhà, bộ luật, catalog, lượt và phân vai. Hai yêu cầu đồng thời chỉ ghi một lượt. Xác nhận đồng thời chỉ sinh một phiên bản chiến thuật. Integration kiểm tra hai HLV, draft lồng sai hồ sơ, lịch sử M07 cũ, bản chốt chống sửa và reset bản nhân độc lập. |
| M08.3 · Giao diện | Chromium tạo bên đỏ từ hồ sơ chiến thuật, tìm và lọc tướng, hoàn tác, thực hiện đủ 20 lượt, tải lại giữa draft, gán năm tướng nhà theo thứ tự khác thứ tự chọn và để trống vai trò đối thủ. Sau khi chốt, mở lại chiến thuật theo revision rồi nhân bản và đặt lại. Ảnh `draft-desktop.png` (1280 px) và `draft-mobile.png` (390 px) ở `test-results/`. Cả hai chiều rộng đều được kiểm tra tràn ngang. |

**Migration và dữ liệu cũ.** `npm run db:generate` sinh client 7.10.1. `prisma migrate deploy --config prisma.test.config.ts` áp dụng migration thứ tám. `prisma migrate diff --config prisma.test.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code` báo không có chênh lệch. Trên hai DB tạm riêng ở loopback 55433, đã chạy đủ tám migration từ DB trống, rồi thử đường nâng từ bảy migration M07 với một đội hình và hai phiên bản chiến thuật (gồm một bản đã chốt). Sau nâng và sau khi tạo draft 20 tướng, ID đội hình, revision, trạng thái chốt và checksum JSON xác nhận/chiến thuật/chỉnh sửa vẫn khớp. Đã thử thêm với seed thật tại `7b5de1c` chỉ có 10 tướng. Chạy lại seed M08 trên DB tạm bổ sung đủ 20 tướng và giữ đúng sáu cầu thủ. Đã dọn các DB tạm sau mỗi lượt.

| Lệnh trên bản bàn giao | Kết quả |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Exit 0. Đã sửa import thừa và kiểu đầu vào fixture theo hợp đồng đội hình hiện có. |
| `npm test` | 58/58 unit đạt. |
| `npm run test:integration` | 39/39 integration đạt trên `esports_coach_test`. |
| `npm run test:e2e` | 15/15 đạt trên Chromium với production build cục bộ. Lượt đầu vướng bộ chọn nhãn của Playwright ở thao tác lọc. Đã dùng đúng tên truy cập của combobox, chạy lại ca riêng rồi chạy lại toàn bộ. |
| `git diff --check` | Đạt. |

**Kiểm tra danh mục thật và giao dịch.** Trên DB tạm, tạo hồ sơ nguồn RIOT với đội hình fixture. Khi chỉ có danh mục DEMO, dịch vụ từ chối mở draft RIOT. Gọi luồng M03 để lấy catalog vi_VN thật từ Data Dragon 16.24.1, mở draft dùng đủ 173 tướng và đi hết 20 lượt. Bản DEMO đã lưu trước khi cập nhật giữ nguyên toàn bộ catalog. Đã ép lần ghi chốt cuối thất bại bằng trigger trên DB tạm, xác nhận revision draft giữ nguyên và hồ sơ chưa có dòng chiến thuật mới. Sau khi gỡ trigger, gửi lại cùng revision thành công và tạo đúng một dòng. Lần thử gây lỗi đầu bị dừng ở bước tạo trigger của công cụ kiểm thử. Kết quả rollback trên đến từ lượt chạy lại, đã tạo trigger thành công.

Đã đối chiếu 20 ID của fixture với catalog Data Dragon 16.24.1 và tải đúng 20 ảnh PNG 128 × 128 từ CDN Riot. Luồng trình duyệt dùng dữ liệu DEMO. Kiểm tra catalog thật chỉ gọi CDN công khai. Chưa chạy smoke tài khoản Riot hoặc GitHub Actions cho thay đổi M08. Khi cần thu hồi giao diện M08, giữ các bảng và bộ đọc snapshot hỗ trợ vai trò đối thủ chưa biết để tiếp tục mở được chiến thuật đã sinh. M09 vẫn ở `NOT_STARTED`. [Quyết định D49–D52](docs/DECISIONS.md#m08--09-12-2026)

### M09 · 09-12-2026 · Fearless and Series

**Điều kiện đầu vào.** Checkout sạch tại commit M08 `16399b5`. Foundation checks của đúng commit đã thành công. Draft Standard đã cung cấp 20 lượt, phân vai, khóa revision và liên kết bản chiến thuật. M09 dùng lại các hợp đồng này và đội hình đã chốt trong hồ sơ. [Workflow M08](https://github.com/dinhhuy-project/esports-coach-platform/actions/runs/48230140947)

| Hạng mục | Bằng chứng |
|---|---|
| M09.1 · Series và lịch sử | `src/engines/draft/fearless.ts`, `src/modules/series` và API series lưu mười ID thực tế mỗi ván, bên nhà, thời điểm và phiên bản. Unit kiểm tra BO1/3/5, số ván, ID trùng, ngoài catalog, lịch sử gián đoạn và thứ tự nhập. Integration kiểm tra truy cập HLV khác, ID series lồng sai hồ sơ và hai yêu cầu ghi cùng revision. |
| M09.2 · Khóa và kịch bản | Draft lấy khóa phía server từ một phiên bản lịch sử. Bài kiểm tra PostgreSQL thử tướng khóa ở cả 20 lượt cấm/chọn. Ván 2 khóa 10 và ván 5 khóa 40. Khi chỉ có lịch sử ván 1, ván 3 vẫn mô phỏng được và báo thiếu ván 2. Chốt kịch bản giữ nguyên lịch sử thực tế. |
| M09.3 · Hiệu chỉnh | Khi hiệu chỉnh ván 1, các draft phụ thuộc hiển thị ván gây mất hiệu lực. Máy chủ chặn chỉnh sửa và nhân bản. Mở lại lịch sử và chiến thuật cũ giữ nguyên lượt, khóa và nội dung đã chốt. Draft ván 1 vẫn hợp lệ. Ván sau cần HLV xác nhận lại lịch sử. [Quyết định D53–D56](docs/DECISIONS.md#m09--09-12-2026) |

**Migration.** `npm run db:generate` sinh Prisma Client 7.10.1. `prisma migrate deploy --config prisma.test.config.ts` áp dụng migration thứ chín. `prisma migrate diff --config prisma.test.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code` báo không có chênh lệch. Đã kiểm tra cài mới trên một DB trống và nâng từ tám migration trên một DB tạm khác ở PostgreSQL test cổng 55433. Trước nâng đã dùng code tại `16399b5` để tạo và chốt draft Standard đủ 20 lượt. Sau nâng đã đối chiếu phản hồi draft và dữ liệu đã lưu về catalog, hành động, phân vai, đội hình, chiến thuật và chỉnh sửa. Chạy lại seed đội hình DEMO tại chỗ bổ sung đủ 60 tướng. Dịch vụ M09 sau đó chơi đủ năm ván BO5, chốt mỗi draft sau 20 lượt và đăng ký riêng lượt thực chiến của bốn ván trước. Số khóa mỗi ván là 0/10/20/30/40. Hai DB tạm đã được dọn.

**Khôi phục.** Nếu cần thu hồi chức năng, ẩn điểm vào tạo và ghi series, giữ migration cùng bộ đọc tương thích để mở được draft và chiến thuật đã lưu. Sửa tiếp bằng migration bổ sung khi cần.

| Lệnh nghiệm thu | Kết quả cục bộ |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Exit 0 trên Node 22.23.5. Production build có trang series và ba route API mới. |
| `npm test` | 60/60 unit đạt. |
| `npm run test:integration` | 41/41 integration đạt trên PostgreSQL 16. Lượt đầu có một ca sync M03 vượt timeout 5 giây, khiến dọn fixture chồng với giao dịch đang chạy. Đã nhận diện và dọn đúng hai owner test của lượt lỗi. Giới hạn Vitest integration ở bốn worker dùng chung DB, giữ nguyên timeout và các ca ghi đồng thời trong từng test. |
| `npm run test:e2e -- tests/e2e/series.spec.ts`, `npm run test:e2e` | 1/1 ca riêng và 16/16 ca toàn bộ đạt trên Chromium với production build. Lượt đầu lưu nhầm URL trang series vì thông báo thiếu lịch sử cũng xuất hiện ở trang này. Đã sửa test chờ đúng URL draft trước khi lưu. Chromium đã mở lại bản mất hiệu lực, kiểm tra 10 tướng bị khóa trên bảng ván 2, xem lịch sử trước hiệu chỉnh và kiểm tra tràn ngang ở 390 px. Ảnh ở `test-results/series-registers-actual-pi-44361-alidated-Fearless-scenarios/fearless-game2.png`. |
| `git diff --check` và rà khoảng trắng cuối dòng trong các file mới | Đạt. |

Các luồng series và BO5 trên dùng dữ liệu DEMO với dịch vụ và DB thật. Danh sách ID bổ sung được đối chiếu với Data Dragon 16.24.1. Chưa chạy smoke tài khoản Riot hoặc GitHub Actions cho diff M09. Driver `pg` phát cảnh báo deprecation về truy vấn cùng client trong khi chạy integration và E2E. Dừng tại M09.

#### Đối chiếu lại các tiêu chí M09

Đã kiểm tra log của lượt nghiệm thu trước (60 unit, 41 integration, 16 E2E Chromium), kết quả Playwright lưu trên đĩa và ảnh bảng khóa ván 2. Phát hiện Vitest 5.1.2 dừng trước khi chạy test nếu chọn đồng thời hai project có cùng thứ tự và giới hạn worker khác nhau. Trong `vitest.config.ts`, đặt `sequence.groupOrder: 1` cho integration để unit chạy trước và PostgreSQL vẫn dùng tối đa bốn worker. [Tài liệu về thứ tự project của Vitest](https://vitest.dev/config/sequence#sequence-grouporder)

| Kiểm tra trong lần đối chiếu | Kết quả |
|---|---|
| `vitest run --project unit --project integration tests/unit/fearless.test.ts tests/integration/series.test.ts` | Trước khi sửa, exit 1 với 0 test đã chạy. Sau khi sửa, 4/4 đạt, bao phủ khóa ván 2 và ván 5, phạm vi series, mô phỏng thiếu lịch sử và hiệu chỉnh draft đã chốt. |
| `prisma migrate status --config prisma.test.config.ts` | Cả chín migration đã áp dụng trên `esports_coach_test` tại cổng 55433. |
| `eslint vitest.config.ts --max-warnings=0`, `npm run typecheck`, `git diff --check` | Exit 0. |

Lần đối chiếu này chỉ sửa cấu hình chạy test. Kết quả production build và E2E ở trên thuộc lượt nghiệm thu trước.

### M10 · 10-12-2026 · Smart Pick, Must-Ban and final preparation

M10 bắt đầu từ checkout sạch ở `4d8658b`. M07 cung cấp bốn lớp chiến thuật, M08 cung cấp draft 20 lượt và bản chốt theo vai trò, M09 cung cấp khóa Fearless và lịch sử có phiên bản. Đã đối chiếu trạng thái VERIFIED cùng log M09 (60 unit, 41 integration, 16 E2E). M10 dùng PostgreSQL test riêng. Schema, lockfile và cấu hình triển khai không thay đổi.

| Tiêu chí | Bằng chứng |
|---|---|
| M10.1 · Nhãn và dữ liệu thiếu | 12 tướng có nhãn biên tập phiên bản 16.24. Unit kiểm tra ID ngoài bộ nhãn, catalog khác patch, thành phần chỉ biết một phần và đối đầu thiếu dữ liệu. Với tướng chưa có nhãn nhưng có sáu trận ở vai trò, chỉ thành phần kinh nghiệm được tính trong ca kiểm thử, cho 60 điểm ở độ phủ 35%. |
| M10.2 · Cấm/chọn hợp lệ | `tests/unit/draft-advice.test.ts` kiểm tra ID đã cấm, đã chọn, bị khóa Fearless và draft mất hiệu lực. Kiểm tra đổi phân vai Flex, chi phí cấm, sắp hạng và thiếu scouting. Trong ca Must-Ban, ứng viên có 65% trọng số khả dụng đạt 80 điểm trước chi phí, còn 64 sau khi trừ 16 điểm từ tỷ lệ dùng 8/10 trận của đội nhà. Chromium đã mở lý do, chọn theo gợi ý và hoàn tác trên bàn thật. |
| M10.3 · Thành phần và nhiệm vụ | Khi xác nhận đủ phân vai, `evaluateTactics` lưu phân tích hai đội và bổ sung chỉ dẫn R08–R10/R12 khi có bằng chứng. Unit so sánh cỡ mẫu, nhãn, vai trò và các khóa thật của ván trước. Khi thiếu nhãn, giao diện hiển thị số tướng được bao phủ. |
| M10.4 · Lưu và in | Integration mở đúng revision sau khi sinh chiến thuật mới và đổi tên đội. Đã thử quyền của HLV khác, hai lệnh chốt đồng thời, chuyển bản theo định dạng M09 sang một revision mới và mở lại bản có cảnh báo sau hiệu chỉnh Fearless. Test E2E tạo báo cáo scouting, chốt 20 lượt, gán đủ năm vai trò nhà, lưu bản cuối, tải lại và xuất PDF A4. |

| Lệnh và thời điểm | Kết quả |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm run build` · 09-12 | Cả ba exit 0 với Node 22.23.5 và npm 10.9.9. Bản build có trang động `/coach/preparations/[id]/final/[revision]`. |
| `npm test`, `npm run test:integration` · 09-12 | 64/64 unit và 42/42 integration đạt, lần lượt 12 và 10 file. Integration chạy trên PostgreSQL 16 của dịch vụ test. Driver `pg` phát cảnh báo deprecation khi chạy một số truy vấn. |
| `npm run test:e2e` · 09-12 | 16/16 Chromium đạt trên production build cục bộ. Playwright ghi `smart-pick.png`, `final-desktop.png`, `final-mobile.png` và `preparation.pdf` vào `test-results/draft-plays-reloads-assign-dc25e-cenario-on-the-studio-board/`. Thử in đã kiểm tra ẩn thanh điều hướng và nút in. |
| Đọc các artifact · 10-12 | Playwright ghi nhận `passed` và danh sách lỗi rỗng. Đọc độc lập nội dung PDF bằng pypdf trên máy kiểm thử xác nhận bốn trang có nội dung, đủ số lượt 1–20, cầu thủ dự bị, tiêu đề bốn lớp và các chuỗi phiên bản. Ảnh desktop rộng 1280 px, mobile 390 px. |
| `git diff --check` và quét khoảng trắng cuối dòng trong file mới · 10-12 | Đạt. |

Các ca end-to-end dùng roster, scouting và lịch sử DEMO. Nhãn tướng và điểm phù hợp là heuristic chưa hiệu chuẩn. Chưa có dataset kèo đối đầu. Chưa chạy smoke tài khoản Riot hoặc GitHub Actions cho diff M10. Nếu cần thu hồi giao diện, giữ các revision chiến thuật đã lưu cùng bộ đọc finalSheet. [Quyết định D57–D61](docs/DECISIONS.md#m10--10-12-2026)

## Phân tích tuyển thủ · mở rộng hai hàng chờ · 12-12-2026

- **Hồ sơ / đồng bộ.** Queue 420 và 440 có hạng League-V4, lịch sử Match-V5, mẫu, hồ sơ theo vai trò và phân loại HLV riêng. Đã thêm tổng quan, bảng tướng, phân bố vai trò, khung giờ chơi, phong độ và thông thạo toàn tài khoản. Hai migration giữ dữ liệu cũ ở queue 420, đã áp dụng lên PostgreSQL localhost và DB test tách biệt.
- **API thật.** Chạy `node node_modules/vitest/vitest.mjs run --config vitest.live.config.ts tests/live/ranked-profile.test.ts --reporter=verbose --disableConsoleIntercept` với `Số 10 Cổ Điển#4204` (VN2). Mỗi queue trả 1 ID, lưu 1 trận, phân tích 1 trận và có timeline. Test kiểm tra bản chụp hạng và thông thạo, dọn workspace riêng ở DB test. Cỡ mẫu này chỉ xác minh đường đi dữ liệu.
- **Kiểm tra tại máy.** `npm run lint`, `npm run typecheck`, `npm run build` thành công. `npm test` đạt 65/65; một lần chạy đồng thời với build bị timeout 5 giây ở test hash mật khẩu, chạy riêng lại đạt với timeout cũ. `npm run test:integration` đạt 42/42; driver pg có cảnh báo deprecation. `npm run test:e2e` đạt 16/16 Chromium trên production build. Test hồ sơ xác minh Flex rỗng rồi có trận, bảng KDA, chuyển lại Solo/Duo, phân trang, chỉnh phân loại, ảnh desktop/mobile và chiều rộng ở 390 px. Đã xác nhận tab Flex hiển thị trên dev server localhost sau khi nạp lại Prisma Client.
- **Tham khảo và giới hạn.** Bốn URL OP.GG được cung cấp trả HTTP 403 qua Chromium. Dùng các hồ sơ OP.GG công khai được lập chỉ mục để đối chiếu cấu trúc tổng quan và phong cách. Kết quả kiểm thử ở trên là tại máy. [Quyết định D62–D64](docs/DECISIONS.md#hồ-sơ-tuyển-thủ-hai-hàng-chờ--12-12-2026)

## Giao diện phong cách theo ảnh tham chiếu · 12-12-2026

- Bổ sung 173 ảnh tướng Data Dragon 16.24.1, icon vị trí Riot và nguồn assets. Ảnh được dùng trong bảng, bể tướng, thông thạo và lịch sử. ID ngoài catalog có ký hiệu thiếu ảnh.
- Tổng quan dùng năm ô chỉ số, bố cục hai cột, so sánh 20 trận gần nhất với toàn mẫu, bên xanh/đỏ, phân bố vai trò, nhóm tướng, mức tập trung top 1/3/5 và biểu đồ ngày/khung giờ UTC+7.
- Bảng có 14 cột sắp xếp tăng/giảm qua nút header, aria-sort, hàng tổng cố định ở đầu và cột tên ghim khi cuộn. Giá trị thiếu đứng cuối ở cả hai chiều. Multikill và side đọc tương thích snapshot cũ. [Quyết định D65](docs/DECISIONS.md)
- Lint, typecheck và production build exit 0. Unit 66/66 và integration 42/42 đạt khi chạy tuần tự. Lần chạy đồng thời với build gặp timeout hash/seed/sync 5 giây; hai workspace fixture bị gián đoạn đã được dọn riêng ở DB test để chạy lại, giữ timeout và assertion gốc.
- Chromium toàn bộ 16/16 đạt. Ca analytics kiểm tra tải PNG thật, header tăng/giảm theo tên và số trận, phím Enter, hàng tổng, toggle tỷ lệ thắng, hai queue, ảnh desktop/mobile và không tràn trang ở 390 px. Đã đọc ảnh desktop để đối chiếu bố cục. Một lần E2E phát hiện click tính hồ sơ trước khi chuyển tab hoàn tất; test được sửa để chờ heading và URL của tab đích.
- Chỉ số hiển thị trong cửa sổ đã nhập/tính. Side và multikill thiếu ở snapshot cũ hiện chưa rõ; tính lại hoặc đồng bộ lại theo D65 để bổ sung. Chưa chạy live Riot mới cho thay đổi giao diện này.
- Sau chỉnh thanh tỷ trọng vai trò/bên, build exit 0 và chạy lại riêng Chromium analytics đạt 1/1. Ảnh cuối lưu tại test-results/player-analytics-calculate-03a1d-dence-on-desktop-and-mobile/analytics-desktop.png và analytics-mobile.png. git diff --check đạt.

## Luồng thao tác chuẩn bị cặp đấu · 12-12-2026

- Thêm /coach/preparations để chọn đối thủ, tạo hồ sơ và tiếp tục 50 hồ sơ gần nhất của HLV; thêm /coach/preparations/:id với bảy bước, trạng thái từ bản ghi thật, dữ liệu tuyển thủ hai đội và đường dẫn sang các màn hình nghiệp vụ.
- Nối trang tiến độ với menu, trang đội, scouting, đội hình, chiến thuật, draft và bản cuối. Các bước dữ liệu yêu cầu HLV kiểm tra mẫu và thời điểm. Dùng lại API hiện có cùng kiểm tra quyền owner.
- Typecheck, lint và production build đã đạt. Ca E2E được mở rộng để tạo hồ sơ bằng giao diện, kiểm tra bước draft chưa mở khi chưa chốt đội hình, và trở lại hub để mở bản cuối. Lần đầu phát hiện nhãn select chưa tách rõ, đã dùng htmlFor/id; lần tiếp theo phát hiện thanh điều hướng đẩy catalog draft khỏi viewport, đã thu gọn vào header. Giữ các assertion viewport và nghiệp vụ.
- Sau sửa, toàn bộ Chromium đạt 16/16 trên production build. Ca draft tạo hồ sơ qua màn hình mới, hoàn tất draft, lưu bản cuối, trở lại trang tiến độ và mở lại đúng URL bản cuối; kiểm tra không tràn trang và ảnh preparation-workflow-mobile.png ở 390 px. Đây là luồng DEMO/fixture. Chưa chạy lại luồng Riot thật hoặc bộ unit/integration cho thay đổi điều hướng này.

## Thanh điều hướng cố định · 12-12-2026

- Tách Sidebar dùng pathname, đánh dấu aria-current cho mục và trang con. Thêm logo, icon, trạng thái hover/focus, tài khoản thu gọn email và active có vạch sáng.
- Desktop sticky cao 100dvh, cuộn nội bộ khi cần. Mobile chuyển thanh ngang sticky phía trên. Giữ cùng các đường dẫn nghiệp vụ. Quyết định D67.
- npm run lint và npm run build đạt; build kiểm tra TypeScript thành công. npm run test:e2e đạt 16/16. Ca roster kiểm tra active ở trang đội/tuyển thủ con, chỉ một mục active, scrollY dương và sidebar vẫn y=0, không tràn ngang ở 390 px. Đã xem ảnh sidebar-desktop.png và sidebar-mobile.png trong test-results/roster-opens-private-manag-0f2b6--profile-from-the-directory/.
- git diff --check đạt. Các ca chạy trên workspace fixture trong DB test. Chưa chạy lại unit/integration cho thay đổi bố cục này.

## Thu gọn phân tích tuyển thủ theo dữ liệu · 12-12-2026

- Ẩn cột hoàn toàn thiếu dữ liệu (gồm multikill), giữ giá trị 0. Sắp xếp lưu tên cột để không lệch khi danh sách cột thay đổi.
- Ẩn ô điểm/độ ổn định chưa tính được, các trục/giai đoạn/trace thiếu dữ liệu; vai trò chưa có trận chỉ hiện trạng thái rỗng và thao tác tính lại. Thu gọn phần thông thạo, ẩn tổng quan hạng chưa đồng bộ và khối bên/nhóm tướng không có bằng chứng. Cỡ mẫu, coverage/confidence và dữ liệu nguồn tiếp tục hiển thị.
- Production build (bao gồm TypeScript) exit 0. Chromium analytics đạt 1/1, kiểm tra cột multikill và DPM bị ẩn ở mẫu thiếu dữ liệu, radar/giai đoạn rỗng, đổi queue/vai trò, sắp xếp, chỉnh phân loại, desktop và mobile. Không chạy lại unit/integration hoặc Riot live cho thay đổi hiển thị này.
- npm run lint đạt; git diff --check được kiểm tra sau khi dọn khoảng trắng.

## Giữ vị trí cuộn khi cập nhật nội dung · 12-12-2026

- Tab hàng chờ/vai trò/nguồn, lịch sử và phân trang dùng scroll=false; áp dụng cho hồ sơ cầu thủ, phân tích, roster, scouting, đội hình, phiên bản chiến thuật, ván series và kịch bản draft. Tạo/nhân bản kịch bản trên bàn draft giữ vị trí cuộn.
- Form bộ lọc đội hình dùng QueryForm với router.push trong transition, giữ query và thông báo pending. Cập nhật phân tích cũng dùng transition. Dùng lại API và công thức.
- npm run lint và production build exit 0. Regression analytics xác nhận scrollY trước/sau đổi vai trò lệch dưới 8 px. Regression đội hình xác nhận marker của document còn sau áp dụng bộ lọc, chứng minh client navigation. Chạy riêng hai ca đạt 2/2.
- Lần chạy toàn bộ đầu tiên có 15/16 đạt; test đội hình bấm chọn cặp từ dữ liệu cũ khi bộ lọc còn đang cập nhật. Đã sửa test chờ URL và nguồn DEMO hiện tại rồi mới thao tác. Chưa chạy unit/integration hoặc Riot live cho thay đổi điều hướng.
- Kiểm tra toàn bộ cuối cùng đạt 16/16 Chromium. Một lượt trước đó gặp ECONNRESET khi đọc API trong ca đội hình, chạy lại toàn bộ với assertion giữ nguyên đạt. git diff --check đạt.

## Radar luôn hiển thị · 12-12-2026

- Hiển thị khung năm trục cho dữ liệu đủ, thiếu một phần và rỗng. Chấm chỉ xuất hiện với score khác null, bao gồm giá trị 0. Đa giác và vùng tô chỉ xuất hiện khi đủ năm trục. Hiển thị n/5 trục và các giá trị/nhãn thiếu tương ứng.
- npm run lint và production build (gồm TypeScript) đạt. Chromium analytics đạt 1/1, gồm năm nhãn trục với mẫu Flex thiếu timeline, radar đầy đủ, vai trò MID rỗng có 0/5, giữ scroll khi chuyển vai trò và kiểm tra mobile. Chưa chạy lại unit/integration hoặc Riot live cho thay đổi trình bày.

## Card thông thạo tướng · 12-12-2026

- Thay danh sách chữ bằng lưới ba ô tướng có chân dung, khung, crest, cấp thật và điểm. Thêm metadata tài khoản, ngày cập nhật và thanh thao tác. Giữ các trạng thái rỗng và nút cập nhật Riot.
- Build gồm TypeScript đạt. Chromium analytics đạt 1/1, kiểm tra 3 ô, cấp 43, điểm 0, tải chân dung/crest, không tràn ở 390 px và ảnh mastery-desktop.png/mastery-mobile.png. Đã đọc trực tiếp cả hai ảnh. Fixture dùng workspace DB test. Không chạy Riot live hoặc unit/integration mới.
- npm run lint và git diff --check đạt.

## Vùng xanh radar thiếu trục · 12-12-2026

- Vẽ đa giác từ các tọa độ có score khi có từ ba trục, giữ nhãn thiếu dữ liệu. Trường hợp một/hai trục vẽ điểm/đường nối.
- Lint, build (gồm TypeScript), git diff --check và E2E analytics 1/1 đạt. Fixture 3/5 trục kiểm tra đa giác có đúng ba đỉnh, tạo radar-partial-filled.png và đã đọc ảnh để xác nhận vùng tô. Không chạy lại unit/integration hoặc Riot live.

## Card bảy chỉ số hiệu suất · 12-12-2026

- Thêm radar bảy trục bên trái, các giá trị/thanh và cỡ mẫu bên phải theo ảnh tham chiếu. Tái sử dụng số liệu từ rankedOverview của nguồn, queue, patch và cửa sổ hiện hành. Các công thức và trần biểu diễn nằm trong phần giải thích của card, phiên bản performance-display-1.0.0.
- Production build gồm TypeScript đạt; unit 67/67 đạt. Chromium analytics 1/1 đạt, so DPM hiển thị với API profiles, bảy metric, bảy thanh khi đủ dữ liệu, vùng tô và ảnh performance-desktop.png/performance-mobile.png. Đã đọc ảnh desktop và mobile. Các ảnh dùng fixture.
- Smoke Riot thật với Số 10 Cổ Điển#4204 đạt 1/1 trong DB test: queue 420 và 440 mỗi queue nhập/phân tích một trận có timeline. Kiểm tra luồng đồng bộ và hồ sơ, cỡ mẫu chỉ phục vụ smoke. Không chạy lại toàn bộ integration/E2E cho thay đổi này.
- npm run lint và git diff --check đạt.

## Bố cục card phân tích gọn · 12-12-2026

- Chuyển cụm card sang hai cột độc lập desktop, xếp liên tục theo chiều dọc từng cột; mobile một cột. Thu gọn padding, font, khoảng cách, radar và tile thông thạo. Bảng tướng chuyển sau cụm biểu đồ.
- Production build gồm TypeScript đạt. Chromium analytics 1/1 đạt; thêm kiểm tra boundingBox xác nhận card nằm hai cột tại 1280 px, kiểm tra mobile 390 px không tràn và giữ scroll khi đổi vai trò. Ảnh analytics-desktop.png/analytics-mobile.png được tạo; đã đọc ảnh để chỉnh lại phương án còn dư khoảng trống ở bước đầu.
- Chưa chạy lại unit/integration, toàn bộ E2E hoặc Riot live cho thay đổi trình bày này.
- npm run lint và git diff --check đạt.

## Tính lại Mục tiêu với bằng chứng một phần · 12-12-2026

- player-1.2.0 dùng tỷ lệ tham gia mục tiêu trong các sự kiện đánh giá được, loại riêng sự kiện thiếu assists. Bổ sung trace tùy chọn cho snapshot cũ và giải thích công thức trên UI.
- Unit 68/68, integration 42/42 và build gồm TypeScript đạt. Regression kiểm tra sự kiện thiếu assists, mảng assists rỗng, tự kết liễu, mục tiêu đối thủ, tất cả unknown và 0 quan sát được.
- Đã tính lại đúng 15 profile hiện có trong DB localhost esports_coach, giữ bộ lọc từng role/source/queue và overrides. Dùng transaction khóa cầu thủ mỗi hồ sơ; objective có điểm tăng từ 5 lên 13. Tính lại từ trận lưu, không gọi Riot và không sửa bản chốt chiến thuật. Script tạm được xóa sau khi chạy thành công.
- Chromium analytics 1/1 và lint các file thay đổi đạt. npm run lint toàn repo thất bại vì 4 cảnh báo unused-vars trong .github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs ngoài diff công thức. git diff --check đạt.

## Bỏ Cửa sổ phân tích · 12-12-2026

- Xóa card và Recalculate khỏi UI phân tích. Đồng bộ từ hồ sơ tự gọi tính/lưu RIOT với queue vừa chạy, count đang chọn, patch null khi COMPLETED/PARTIAL; nếu tính thất bại hiển thị lỗi và hướng dẫn thử lại đồng bộ.
- Build gồm TypeScript đạt. Chromium analytics và sync đạt 2/2; sync regression kiểm tra 5 hồ sơ vai trò được tạo tự động sau lần sync fixture rỗng. Lint file thay đổi đạt. Lint toàn repo còn 4 unused-vars trong runtime hook .github/modernize ngoài thay đổi. Chưa chạy lại unit/integration hoặc Riot live.

## Định dạng bảng tướng theo ảnh · 12-12-2026

- Định dạng cột thứ tự, ảnh, hàng tổng Σ, thanh thắng/thua xanh/đỏ có số, tỷ lệ thắng gộp cột Đã chơi, KDA x:1 với K/D/A và KP dòng dưới, DPM với tỷ trọng sát thương. Duy trì sắp xếp cột và giá trị thiếu ở cuối, có thanh xám khi kết quả chưa rõ.
- Build gồm TypeScript, lint file sửa và Chromium analytics 1/1 đạt. Test kiểm tra thứ tự hiển thị theo số trận, hàng tổng, tên tăng/giảm bằng chuột/phím, ảnh tải đúng, mobile không tràn ngang và các nghiệp vụ phân tích hiện hành. Chưa chạy unit/integration hoặc Riot live cho thay đổi format.

## Thu gọn card Hiệu suất theo vai trò · 12-12-2026

- Đổi UI thành các ô số, badge độ tin cậy, nguồn và tên hàng chờ. Giữ số trận ngay trên card, đưa thông tin kỹ thuật vào Chi tiết dữ liệu có thể mở bằng bàn phím.
- Build gồm TypeScript, lint file sửa và E2E analytics 1/1 đạt. Test mở/đóng chi tiết, kiểm tra dữ liệu ẩn/hiện và ảnh role-performance.png đã đọc. Ca đầu thất bại do nhãn queue cũ, đã cập nhật expectation theo nhãn mới. Không chạy unit/integration hoặc Riot live cho thay đổi format.

## Thống nhất thời điểm hiển thị · 12-12-2026

- Dùng formatDateTime trên các màn hình và bản in, HH:mm dd/MM/yyyy theo giờ Việt Nam. User đã sửa dấu phân cách giờ từ / sang :. Trường không hợp lệ/rỗng hiện dấu gạch.
- Unit 69/69 và build gồm TypeScript đạt sau sửa dấu :. Regression kiểm tra 00:05 ngày kế tiếp theo UTC+7, padding số, Date input và input rỗng/không hợp lệ. Lint src/app/coach và formatter/test đạt.
- Toàn bộ Chromium đạt 16/16 trước chỉnh dấu giờ; ca analytics được chạy lại trên build cuối. Không chạy integration hoặc Riot live cho thay đổi định dạng.

## Icon thông tin card phân tích · 12-12-2026

- Thêm InfoTip cho các card tổng quan, phong độ, hoạt động, vai trò, thông thạo, hiệu suất, giai đoạn, bảng tướng, bể tướng và bằng chứng. Card Chỉ số hiệu suất chuyển icon công thức sang tooltip hover/focus/click thống nhất.
- Build gồm TypeScript và lint analytics/test đạt. Chromium analytics 1/1 đạt, kiểm tra hover giải thích, focus/Escape, card và các luồng desktop/mobile hiện có. Lần build đầu lỗi biến info trùng tên TestInfo trong test; đã đổi tên cardInfo và chạy lại build/test thành công. Không chạy unit/integration hoặc Riot live cho thay đổi trình bày.

## Card hạng Riot · 12-12-2026

- Card hạng có huy hiệu Riot, tên bậc tiếng Việt, division, LP, thắng/thua, tỷ lệ thắng và thời gian cập nhật. Dùng chung hồ sơ và analytics, phân biệt Solo/Duo/Flex và chưa đồng bộ/chưa xếp hạng.
- Build gồm TypeScript, lint file sửa và E2E analytics/sync 2/2 đạt. Fixture Kim Cương II kiểm tra tên Kim Cương 2, 65 LP, 335T/325B cho 51%, ảnh tải thành công; rank-card.png đã đọc. Dùng 10 PNG chính thức Riot lưu cục bộ. Không chạy unit/integration hoặc Riot live mới.

## Khoảng cách tổng quan và hạng · 12-12-2026

- Tách RankCard khỏi khối summary-head, tạo gap 14px, chỉnh padding/căn hàng và line-height cho dãy KPI, phân cách số liệu thắng/thua trong card rank.
- Build gồm TypeScript, lint file sửa và E2E analytics 1/1 đạt. Regression đo khoảng cách giữa summary và rank >=12px ở mobile, tiếp tục kiểm tra rank và toàn luồng phân tích. Ca đầu đo boundingBox khi route đang cập nhật bị null; đã đổi sang expect.poll đo cùng lượt DOM, giữ tiêu chí khoảng cách. git diff --check đạt. Chưa chạy unit/integration hoặc Riot live.

## Thanh tiến trình chuẩn bị trận · 12-12-2026

- Thay bảy card hướng dẫn bằng đường tiến trình ngang và bảy mốc tròn. Highlight mốc hiện tại theo dữ liệu hồ sơ; bấm mốc để xem nội dung và liên kết của bước, không thay đổi trạng thái nghiệp vụ. Mobile cuộn ngang riêng và tự đưa mốc hiện tại vào vùng nhìn thấy.
- Production build gồm TypeScript đạt. ESLint page/stepper và tests/e2e/draft.spec.ts đạt; git diff --check đạt. Chromium draft 1/1 đạt trên build cuối (17,6 giây), kiểm tra một aria-current, bước ban đầu Đồng bộ và phân tích, chọn xem bước Đội hình và bước cuối khi hoàn tất. Đã đọc ảnh preparation-workflow-mobile.png: mốc cuối highlight và hiện trong viewport, trang không tràn ngang.
- Không chạy lại toàn bộ unit/integration/E2E hoặc Riot live cho thay đổi UI này. Không thay đổi điều kiện xác nhận nghiệp vụ hay bản chuẩn bị đã chốt.

## Tab cầu thủ theo đội · 12-12-2026

- Màn Cầu thủ có tab cho từng đội và Các cầu thủ khác; mặc định đội nhà (hoặc đội đầu tiên/nhóm khác khi chưa có đội). Lọc ngay truy vấn server theo roster activeTo=null; nhóm khác bao gồm hồ sơ chỉ còn lịch sử thành viên. listPlayers không truyền bộ lọc vẫn giữ hợp đồng cũ cho API và form roster.
- Card Dữ liệu tuyển thủ hai đội chỉ tải roster chi tiết đang chọn, giới hạn tab vào cặp đội của preparation đã kiểm tra owner. Tiến trình vẫn kiểm tra ID thành viên/hồ sơ tối thiểu của cả hai đội. Link tab lưu lựa chọn trong URL, scroll=false, prefetch=false để không tự tải danh sách tab chưa bấm. Mobile tab xuống dòng; tên đội/tab đang chọn rõ ràng, hỗ trợ bàn phím.
- npm run build đạt trên bản cuối, gồm TypeScript. ESLint các file TS/TSX sửa và git diff --check đạt. npm run test:integration -- tests/integration/roster.test.ts đạt 4/4 trong DB test riêng (không có migration chờ), có regression active/historical membership, cầu thủ nhiều đội, chưa có đội và cách ly owner.
- npm run test:e2e -- tests/e2e/roster.spec.ts tests/e2e/draft.spec.ts đạt 6/6 trên build cuối (22,5 giây). Kiểm tra danh sách chỉ xuất hiện ở tab đúng, reload giữ lựa chọn, keyboard Enter, từ chối team khác owner, luồng roster/draft/final hiện hành và mobile không tràn trang. Đã đọc ảnh player-team-tabs-desktop.png, player-team-tabs-mobile.png và preparation-team-tabs.png (fixture DEMO). Sau xem ảnh đã sửa CSS nav ghi đè display và tab mobile bị cắt, build/test lại thành công.
- Không chạy toàn bộ unit/integration/E2E hoặc Riot live cho thay đổi này; không sửa schema, không reset DB thật. Không chạy lại lint toàn repo (4 unused-vars tại runtime hook .github/modernize đã ghi ở các mục trước); chỉ xác nhận lint file trong phạm vi thay đổi.

## Tab hàng chờ và ảnh tướng lịch sử · 12-12-2026

- Hồ sơ cầu thủ dùng hai tab ngang có nền/viền xanh, chữ đậm và vạch dưới cho hàng chờ hiện tại; aria-current và điều hướng giữ scroll như trước. Danh sách trận gần nhất có chân dung tướng 44 px từ bộ Data Dragon nội bộ 16.24.1, dùng chung ChampionPortrait và fallback ? khi chưa có ảnh; giữ tên tướng/vai trò, patch, thời điểm, thời lượng và trạng thái timeline.
- npm run build (gồm TypeScript), ESLint page.tsx/tests/e2e/sync.spec.ts và git diff --check đạt. npm run test:e2e -- tests/e2e/sync.spec.ts đạt 1/1 (11 giây) trên production build. Regression fixture hai queue xác nhận aria-current đổi đúng, nền tab khác nhau, ảnh Aatrox/Galio đúng ID và tải thành công, đổi queue thay danh sách, mobile 390 px không tràn. Đã đọc player-history-desktop.png và player-history-mobile.png.
- Kiểm thử dùng DB test và fixture offline; không gọi Riot live. Không chạy lại unit/integration hoặc toàn bộ E2E vì chỉ đổi trình bày và tái dùng dữ liệu hiện có.

## Avatar, cấp tài khoản và hai hạng · 12-12-2026

- AccountOverview dùng chung ở Hồ sơ cầu thủ và Phân tích tuyển thủ (nguồn RIOT), avatar kèm huy hiệu cấp bên trái và hai RankCard Solo/Duo + Linh hoạt bên phải. Desktop hai rank cùng hàng; màn hẹp xếp hai rank cạnh avatar. Theo yêu cầu sau đó đã bỏ dòng mô tả Ảnh đại diện và cấp độ toàn tài khoản. Giữ nút Cập nhật tài khoản Riot; tab queue chỉ đổi phân tích/đồng bộ/lịch sử bên dưới, hai hạng không đổi theo tab.
- Bổ sung profileIconId vào schema Summoner và snapshot JSONB hiện có, không migration. Snapshot cũ vẫn đọc được; lần cập nhật thủ công đầu tiên bổ sung ID icon dù cache cũ còn 15 phút. Snapshot mới giữ cache như trước. Icon thiếu/CDN lỗi hiển thị ? và giữ cấp thực tế, không tự điền ảnh hay cấp mẫu. Ảnh từ Data Dragon 16.24.1; fixture icon 29 có nguồn trong tests/fixtures/riot-profile-icon-SOURCE.md.
- npm run build gồm TypeScript đạt trên bản cuối. ESLint các file TS/TSX sửa và git diff --check đạt. npm run test -- tests/unit/riot.test.ts đạt 11/11, kiểm tra ID 0, thiếu/null, âm và số lẻ. npm run test:integration -- tests/integration/player-analytics.test.ts đạt 3/3 trong DB test, gồm lưu icon từ adapter, nâng snapshot cũ và cache chỉ gọi nguồn một lần, chặn owner khác.
- npm run test:e2e -- tests/e2e/sync.spec.ts tests/e2e/player-analytics.spec.ts đạt 2/2 trên build cuối (18,4 giây). Kiểm tra hai rank, avatar tải đúng, cấp 734, thứ tự bố cục desktop, badge mobile không xuống dòng, không tràn, ảnh tải lỗi vẫn giữ cấp, analytics/mastery và luồng queue hiện hành. Đã đọc ảnh desktop/mobile và rank-card.png của analytics; sửa xung đột tên class avatar với sidebar và badge wrap sau xem ảnh, chạy lại thành công.
- Browser/API dùng fixture offline; ảnh Riot thật được tải một lần làm fixture kiểm thử. Không chạy Riot API live bằng key hoặc cập nhật tài khoản thật. Không chạy lại toàn bộ unit/integration/E2E hay lint toàn repo cho phạm vi này.

## Xác minh Riot trước khi tạo hồ sơ · 12-12-2026

- POST /players và nhánh tạo mới của POST /teams/:id/roster đi qua verified.ts: Account-V1 tìm PUUID, Summoner-V4 kiểm tra LoL PC ở platform đã chọn và lấy icon/cấp, League-V4 lấy hai hạng. Chỉ mở transaction tạo hồ sơ sau khi các bước cần thiết thành công; metadata được lưu cùng hồ sơ/membership. Hồ sơ chưa xếp hạng vẫn tạo, entry=null riêng từng queue. Đội khác owner bị từ chối trước khi gọi Riot; thêm hồ sơ đã có vào roster giữ quy tắc cũ.
- PUUID từ Riot là nguồn chuẩn; không chấp nhận PUUID client không khớp. Form mới bỏ ô PUUID thủ công, thông báo xác minh và trạng thái Đang xác minh tài khoản Riot. 404 Riot ID/máy chủ trả 422 với lý do riêng; thiếu key/auth/timeout/5xx báo lỗi, không có hồ sơ một phần; 429 giữ thông tin chờ từ adapter/rate gate. API schema không nhận snapshot do client gửi. Persistence primitive phục vụ fixture/import nội bộ, không có cờ bỏ qua xác minh trong ứng dụng.
- Khi tạo chỉ đọc identity/summoner/rank, chưa tải mastery. Nút cập nhật thông thạo được phép lấy tiếp khi snapshot mastery=null; snapshot có mastery vẫn cache 15 phút. Không tự nhập trận hay tính analytics trong tạo mới.
- npm run build, npm run typecheck, ESLint các file TS/TSX trong diff và git diff --check đạt. npm run test đạt 70/70; npm run test:integration đạt 57/57 (11 file), gồm 14 ca đăng ký mới: tồn tại/chưa xếp hạng, 404/401/403/429/5xx/timeout/key thiếu, platform sai, giả PUUID, thiếu icon, concurrency duplicate, roster đầy rollback và route không nhận metadata client.
- npm run test:e2e đạt 17/17 (40,1 giây). Lần đầu 16 đạt/1 lỗi selector alert khớp cả Next route announcer; sửa selector đúng lỗi form và chạy lại toàn bộ thành công. Các ca roster offline dùng fixture ghi rõ cho hồ sơ đã có; thêm ca tạo hồ sơ công khai thiếu key xác nhận lỗi và DB không có bản ghi, giữ dữ liệu form. Kiểm thử HTTP handler thành công dùng adapter Riot giả lập ở integration. Đã đọc registration-verification-error.png.
- Live: npx vitest run --config vitest.live.config.ts tests/live/player-registration.test.ts đạt 1/1 (2,4 giây), dùng key đã cấu hình và tài khoản VN công khai Số 10 Cổ Điển#4204 người dùng cung cấp trước đó. Xác minh/tạo thật trong esports_coach_test, assert PUUID, icon/cấp và hai rank snapshot; dọn đúng owner smoke sau test, không sửa DB localhost thực. Không log key hay PUUID. Không có migration mới, không triển khai công khai.

## Chỉ sửa Tên hiển thị cầu thủ · 12-12-2026

- Khi chỉnh sửa, PlayerFields disable Game name, Tag line, máy chủ LoL PC và PUUID; chỉ Tên hiển thị được sửa. Form PATCH chỉ gửi displayName. Tạo mới vẫn nhập Riot ID để xác minh như trước.
- playerPatch strict chỉ nhận displayName bắt buộc, updatePlayer kiểm tra cùng schema rồi cập nhật nguyên tử theo id/owner. Yêu cầu có trường định danh (kể cả kèm displayName) hoặc payload rỗng bị 422 và không lưu một phần. Không thay PUUID/platform, hạng, avatar hay lịch sử.
- npm run build gồm TypeScript, ESLint file sửa và git diff --check đạt. npm run test:integration -- tests/integration/roster.test.ts tests/integration/scouting.test.ts đạt 14/14. Ca bảo vệ PUUID có dữ liệu cũ được cập nhật theo hợp đồng mạnh hơn: mọi sửa định danh đều 422, dữ liệu giữ nguyên và xóa hồ sơ có lịch sử vẫn 409.
- npm run test:e2e -- tests/e2e/roster.spec.ts đạt 5/5 (19,6 giây), kiểm tra bốn input bị disable, Tên hiển thị được sửa/lưu qua UI, PATCH các định danh/rỗng/mixed bị từ chối và đọc lại xác nhận dữ liệu không đổi. Build đầu bắt được test scouting còn dùng contract cũ; cập nhật assertion mới và chạy lại build/test thành công.
- Không chạy lại toàn bộ unit/integration/E2E hoặc Riot live cho thay đổi chỉnh sửa hồ sơ này.

## Làm rõ input khóa và thu gọn hồ sơ · 12-12-2026

- PlayerFields dùng class riêng: input disable nền xám, chữ/label dịu, viền nét đứt, icon ổ khóa SVG và con trỏ not-allowed. Không thêm text giải thích, chỉ Tên hiển thị giữ kiểu nhập thông thường. Bỏ card Định danh Riot theo yêu cầu; nhãn ô định danh trong form đổi thành PUUID, bỏ (nếu biết).
- Build gồm TypeScript và ESLint forms/page/test đạt trên bản cuối; git diff --check đạt. npm run test:e2e -- tests/e2e/roster.spec.ts đạt 5/5 (19,8 giây). Cập nhật locator nhãn PUUID và xác nhận card Định danh Riot không còn; tiếp tục kiểm tra input disabled, lưu tên và backend từ chối sửa định danh. Đã xem ảnh sidebar-mobile.png để kiểm tra nền/viền/icon của các ô khóa.
- Không chạy unit/integration, toàn bộ E2E hay Riot live cho thay đổi CSS/nhãn/xóa card này.

## UI/UX chung: danh sách, card, nút và mở/thu · 12-12-2026

- Theo plans/UI-polish.md, thêm polish.css giới hạn @media screen trong layout quản lý: thống nhất typography, spacing, card/header, field focus/disabled, nút form/chính/phụ/nguy hiểm, trạng thái lỗi và thành công. Sidebar đổi glyph sang SVG nét đồng bộ. Login/không gian HLV dùng coach.css riêng, không thay auth.
- Directory dùng chung ở Cầu thủ, Danh sách đội, Chuẩn bị và Đồng bộ: hàng bấm cả vùng, initial, tên/metadata/badge, trạng thái rỗng, tìm kiếm client không phân biệt hoa/dấu/đ, clear trả focus và số kết quả. Chỉ tìm trong dữ liệu hiện đã tải; tab đội vẫn truy vấn server có owner. Prep giới hạn 50 bản gần nhất như cũ, UI công bố giới hạn. Không thêm phân trang hay gọi API khác.
- Roster có badge vai trò/icon, thành viên theo card; dữ liệu hai đội có nút link dạng phụ. Details native có dấu xoay open/closed, viền/nền/focus và vùng summary lớn hơn, giữ mở/đóng bằng bàn phím. Chỉ DeleteForm mang cảnh báo đỏ, không tô cảnh báo mục Quản lý vai trò chỉ vì chứa nút rút khỏi đội.
- Đồng bộ lớp trình bày trên analytics, bảng lineup, scouting, tactics và Draft Studio; giữ màu side, dữ liệu thiếu, nhãn DEMO, chứng cứ và tương tác thật. CSS mới chỉ screen, bản in giữ stylesheet hiện hành. Không sửa engine, ownership/API/DB, không thêm dịch vụ hay dependencies, không reset dữ liệu.
- npm run build gồm TypeScript đạt; ESLint tất cả TS/TSX sửa và git diff --check đạt. Lượt E2E đầu đạt 17/17 với 4 workers. Sau chỉnh cảnh báo disclosure và thêm regression tìm không dấu + mở lại preparation từ Directory, lượt 4 workers đạt 16/17, analytics quá timeout tổng 30 giây (không có assertion nghiệp vụ báo sai).
- Chạy lại nguyên bộ bằng npm run test:e2e -- --workers=2 đạt 17/17 (1,5 phút); analytics 18,1 giây. Không tăng timeout, bỏ test hay thay assertion để né lỗi. 4 workers còn biến động thời gian trên máy đang dùng, ghi nhận rõ thay vì nhận lượt đó passed.
- Regression mới kiểm tra tìm/không kết quả/clear trả focus, lọc tên đội không dấu, chọn team/reload, dùng Enter mở details và điều hướng lại preparation từ hàng danh sách. Bộ cũ tiếp tục kiểm tra roster/analytics/scouting/tactics/Standard/Fearless/sync/auth và PDF.
- Đã đọc ảnh danh sách cầu thủ desktop/mobile, roster desktop, analytics desktop, lineup mobile, preparation-directory.png, login-desktop.png và draft-desktop.png. Ảnh chỉ dùng fixture DEMO; không thay dữ liệu thật để dựng UI. Không chạy lại unit/integration hoặc Riot live vì không đổi logic domain/adapter/persistence.

## Theme teal với bảng màu người dùng · 12-12-2026

- Tạo src/app/theme.css làm nguồn token chung theo ảnh: đỏ #d40000, vàng #e49600, teal #1d4144, tím #b009bd, xanh #1794cb. Mã màu được chọn theo ảnh tham chiếu (không có mã hex do người dùng cung cấp). Bề mặt dùng sắc độ tối của teal, xanh cho hành động/lựa chọn/biểu đồ, tím nhấn card/nhận diện, vàng cho DEMO/cảnh báo, đỏ cho lỗi/nguy hiểm và side RED; text dùng tint sáng để đọc rõ.
- Chuyển literal màu trên các stylesheet coach (management/polish/login/analytics/lineup/scouting/tactics/draft/final) sang token semantic, giữ alpha bằng color-mix. Globals nối token Tailwind cho landing/login và body; radar Recharts/SVG dùng cùng token. Ảnh tướng/avatar/huy hiệu giữ màu tài sản thật. Side BLUE/RED và icon input khóa vẫn phân biệt; bản in vẫn dùng trắng/đen hiện hành.
- npm run build gồm TypeScript đạt, ESLint radar.tsx và git diff --check đạt. Kiểm tra static không có theme token thiếu định nghĩa. Tính độ tương phản token: text nền 15,45:1; muted trên card 7,02:1; link trên card 7,32:1; chữ nút chính 5,06:1. Đây là kiểm tra các cặp token, không phải tuyên bố audit WCAG toàn ứng dụng.
- npm run test:e2e -- --workers=2 đạt 17/17 (1,4 phút) trên build cuối, bao gồm chức năng, mobile không tràn, ảnh thực và luồng in PDF. Đã xem login-desktop.png, draft-desktop.png, player-team-tabs-mobile.png, performance-desktop.png của fixture để kiểm tra màu thực tế.
- Không chạy lại unit/integration hoặc Riot live vì chỉ thay theme và màu radar. Không đổi API/DB/engine, không reset dữ liệu hay triển khai công khai.

## Thử theme vàng đất / tím than · 13-12-2026

- Đổi token tập trung tại theme.css theo ảnh palette mới: nâu #783f04, vàng đất #d59440, kem #fff4bd, tím than #25213f, olive #c4c6a8. Giữ nền dark, card tím, chữ kem/olive, nút/tab/biểu đồ vàng; semantic side BLUE tách riêng để không bị đổi thành vàng, RED dùng đỏ đất. Giữ bố cục và dữ liệu, không đổi ảnh Riot hay print.
- npm run build gồm TypeScript đạt trên bản cuối; git diff --check đạt. npm run test:e2e -- --workers=2 đạt 17/17 (1,5 phút) sau thay palette. Sau đó chỉ sửa màu chữ ::selection thành tối trên vàng và build lại đạt; không chạy lại E2E cho một rule selection đó.
- Đã xem login-desktop.png, player-team-tabs-mobile.png và performance-desktop.png: màu thực tế hiển thị đúng hướng palette, layout mobile giữ nguyên. Tính contrast token: cream/midnight 13,84:1, olive/midnight 8,76:1, nút chính 6,49:1, link/card 8,40:1; không tuyên bố audit accessibility toàn hệ thống.
- Không chạy lại unit/integration/Riot live hoặc ESLint vì chỉ sửa CSS token. Không sửa DB/API/domain, không deploy. Quyết định D90 thay palette D89.

## M11 · 13-12-2026 — Verification, deployment and defense

### Prerequisites và phạm vi
- Bắt đầu từ 6e9fce1, working tree sạch; M00–M10 VERIFIED. Đọc AGENTS, PROJECT_SPEC, ARCHITECTURE, ALGORITHMS, DECISIONS, ROADMAP, PLANS, PROGRESS, plans/M11 và toàn bộ custom skills; áp dụng esports-milestone/quality-gate/release. Kế hoạch: plans/M11-execution.md.
- Node 22.23.5/npm 10.9.9, PostgreSQL 16.16, Docker Engine 29.9.2/Compose 5.6.1. Không đổi dependencies/schema/migration hiện hành. Không đụng DB thật ở 55432, không reset/push/commit/public deploy.
- Status IN_PROGRESS vì chưa nghiệm thu HTTPS deployment theo Definition of product done. Các phần localhost khả thi đã hoàn tất; không hiểu status này là còn cần chạy lại các kiểm tra đã đạt.

### Bàn giao
- Dockerfile/.dockerignore/compose.release.yaml: image Node/Postgres ghim digest, web loopback 4180, DB riêng không publish, migrate one-shot, app/worker uid 1000, healthcheck, restart và cap_drop/no-new-privileges. Role bootstrap/admin và app có mật khẩu riêng; app không superuser/createdb/createrole.
- src/modules/sync/worker.ts và scripts/sync-worker.ts: dùng lại claim/lease/fencing và rate gate hiện có; hai trận mỗi batch, không retry FAILED hoặc chạy PAUSED trước hạn. Tính analytics khi terminal batch, báo lỗi riêng khi không lưu được.
- prisma/release-demo.ts, CLI seed/init/healthcheck, package scripts release:*: sáu cầu thủ nhà có Flex, năm đối thủ, 110 hồ sơ vai trò của hai queue DEMO. Không thay dữ liệu RIOT bằng fixture.
- scripts/release-smoke.mjs: full HTTP workflow trên Docker, Standard và Fearless với actual-history DEMO, đọc lại saved final. scripts/release-backup.mjs/verify-restore.mjs: stream dump binary, chỉ restore DB tmpfs riêng trống, đối chiếu toàn bộ dữ liệu.
- Security headers trong next.config.ts + E2E regression; tests/integration/release.test.ts thêm hai test seed/worker. vitest.config.ts giới hạn file integration một worker, giữ các giao dịch cạnh tranh trong test. ESLint chỉ bỏ cache công cụ Git-ignored.
- README, ARCHITECTURE, DECISIONS D91–D95, RELEASE, DEFENSE và M11-REVIEW ghi vận hành, quyết định và giới hạn. deploy/Caddyfile.example chỉ là mẫu .invalid, chưa chạy proxy.

### Kiểm chứng đã thực hiện
| Lệnh / phép kiểm tra | Kết quả thực tế |
|---|---|
| npm run lint | Đạt toàn repo sau sửa; không còn 4 warning cache runtime hook. Không sửa/tắt lint source hoặc test. |
| npm run typecheck | Đạt Next typegen + TypeScript strict. |
| npm test | 70/70 unit đạt. |
| npm run test:integration | Lượt bốn worker: 58/59, timeout test concurrent seed foundation:46 ở 5 giây; lặp lại khi ngừng build vẫn lỗi. Sau giới hạn file worker=1: **59/59, 12 files, 87,97 giây**. Không đổi timeout/assertion test cũ. |
| npm run test:integration -- --maxWorkers=1 | Lượt độc lập trước chỉnh mặc định cũng đạt 59/59, 104,73 giây. Migrate test báo 11 migrations, không pending. |
| npm run build | Production host build và TypeScript đạt. |
| npm run test:e2e -- --workers=1 | **17/17 Chromium, 2,4 phút**, gồm owner/Origin/session/rate-limit, roster/Flex, analytics/scouting/lineup/tactics, draft/series, saved preparation và PDF, mobile/keyboard. |
| npx vitest run --config vitest.live.config.ts tests/live/player-registration.test.ts | **1/1, 4,45 giây**, Account/Summoner/League thật cho tài khoản VN Số 10 Cổ Điển#4204; DB test biệt lập, không log key. Không phải smoke Match/Timeline mới. |
| npm run release:build | Build Linux image/npm ci/Prisma/Next thành công sau sửa lỗi lần đầu. npm ci báo 0 vulnerabilities; image khoảng 1,89 GB. Không đồng nghĩa đã scan OS image. |
| docker compose --env-file .env.release -f compose.release.yaml config --quiet; npm run release:up | Config hợp lệ; app/DB/worker healthy, migrate 11 migrations trên volume release mới, chạy lại không pending. Chỉ app publish 127.0.0.1:4180. Worker không key báo idle, không giả vờ sync thành công. |
| npm run release:seed (hai lần) | Cả hai đạt, giữ roster/lịch sử; 6 home/5 opponent, 6 phương án hợp lệ, 110 profiles DEMO, không Riot request. |
| node scripts/release-smoke.mjs | Lượt cuối đạt toàn luồng: roster sáu/Flex → scouting → lineup confirm → tactics → 20 Standard turns/roles/confirm/finalize → BO3 actual game1 picks → 20 Fearless game2 turns → đọc lại bản cuối Standard. Fixture DEMO, không trận thật. |
| stop app worker; npm run release:backup -- backups/m11-defense.dump; npm run release:restore-test -- backups/m11-defense.dump; node scripts/verify-restore.mjs | Dump 196.997 byte; **24/24 bảng khớp SHA-256** khi nguồn dừng ghi. Gồm 10 tactical revisions, 6 drafts/80 actions. Restore chỉ esports_restore tmpfs. |
| Lặp release:restore-test cùng archive | Exit 1 đúng thiết kế: destination not empty, từ chối ghi đè; nguồn giữ nguyên. Không reset để thử lại. |
| npm run release:up; HTTP login và GET saved final | App/worker healthy sau restart; bản cuối lưu trước đó HTTP 200 và đúng nội dung. Lệnh thử đầu bị lỗi encoding PowerShell khi so text tiếng Việt, sửa công cụ dùng codepoint rồi đạt; không sửa app. |
| Kiểm tra image/runtime/DB role | uid=1000, không có .env/.env.release trong image, key không được cấp vào container; coach_release flags superuser/createdb/createrole đều false. |
| git check-ignore; rà các file có thể commit so mật khẩu/key cục bộ; git diff --check | .env/.env.release/backups được ignore; 0 file nguồn chứa password/API key cấu hình; diff whitespace đạt. Không in giá trị secrets. |

Có warning pg driver về client.query song song trong các test giao dịch hiện hành; không làm fail suite, chưa nâng pg ngoài phạm vi.

### Findings và sửa trong phiên
Chi tiết severity/vị trí/reproduction ở docs/M11-REVIEW.md. Lần build đầu bắt mock account type thiếu và OpenSSL; đã sửa trước build đạt. PostgreSQL không cho demote bootstrap role: tách admin/app và dùng release-data-v1 mới; volume thử lỗi ban đầu được giữ nguyên. Worker Jiti ban đầu lỗi marker server-only: dùng export react-server của package trong CLI. Smoke từng đọc sai nhánh locks; backend từ chối FEARLESS_LOCK đúng, sửa script và chạy lại đủ workflow. Script restore từng có newline sai bị lint bắt, sửa rồi đối chiếu thành công. Không bỏ qua lỗi để đánh dấu pass.

### Baseline và giới hạn thuật toán
Seed trên workspace release đã đo baseline vai trò chính: Minh/Bảo/Chi/Duy/Hà, DEFAULT 59,6799, coverage 1; best An/Bảo/Chi/Duy/Hà, 59,8618, coverage 1; delta 0,1819 điểm. Đây là so heuristic trên DEMO, không tỷ lệ thắng, không cải thiện thực nghiệm. Baseline ổn định trong cùng dữ liệu, có thể khác sau seed DB mới do thứ tự ID. Chưa calibration/cross-validation với tập độc lập. Evidence nguồn/mẫu/coverage và version giữ nguyên.

### Chưa chạy / phụ thuộc bên ngoài
- Chưa public deploy, DNS/certificate/HTTPS/proxy thật, cookie Secure/Origin qua TLS thật. Cần phê duyệt host/domain và chính sách Riot trước public. Chỉ chuẩn bị phương án, không đánh dấu deployment/TLS đạt.
- Chưa chạy GitHub Actions cho diff này; không dựa vào CI của commit cũ để tuyên bố pass.
- Không chạy lại live Match/Timeline smoke M11; bằng chứng cũ M03/M04 giữ riêng. Lượt live mới chỉ account/summoner/ranks; container worker xử lý fixture trong regression, không live sync.
- Chưa OS image scan, pentest, full WCAG, load/p95 test hoặc restore dataset lớn. Token contrast/keyboard/mobile được kiểm tra không tương đương audit accessibility toàn bộ.
- Chưa cấu hình backup ngoài máy/retention/RPO/RTO; DB runtime còn quyền schema để migrate; chưa retry analytics riêng. Image lớn và apt repository chưa ghim snapshot, không hứa bit-for-bit reproducibility.

### Điểm dừng
Stack local sẵn tại http://127.0.0.1:4180/coach, đăng nhập bằng credentials trong .env.release. Runbook và kịch bản bảo vệ đã bàn giao. Dừng ở M11; không mở milestone mới. Khi có quyết định hạ tầng/phê duyệt, chỉ làm các gate HTTPS còn thiếu, không làm lại phần cục bộ đã có bằng chứng.

### Xác nhận image bàn giao cuối
- Chạy lại release:build từ cây làm việc cuối: Linux Next/TypeScript/build/export đều exit 0. Image esports-coach:m11-local digest sha256:40e0743c441b891123d729451b6a2b2d7eeec53934bc4356bc88784c0e347ba5, 1.887.134.326 byte, user node.
- release:up đã recreate app/worker/migrate bằng image mới: healthy, migrate exit 0. Chạy lại node scripts/release-smoke.mjs trên image này đạt đủ workflow offline (7,37 giây theo thời gian lệnh local, không phải benchmark/SLA).
- Kiểm tra lại container: uid 1000, .env/.env.release không tồn tại trong image, Riot key không được cấu hình. DB vẫn không publish port. git diff --check đạt.
- Dump so sánh 24 bảng ở trên là snapshot trước các lượt smoke/restart cuối; các lượt sau tạo thêm DEMO/phiên nên không dùng dump cũ để khẳng định trạng thái nguồn hiện tại vẫn giống archive.

### Quick Tunnel được yêu cầu sau M11 · 13-12-2026
- Người dùng cho phép máy cá nhân host toàn bộ ứng dụng qua hostname Cloudflare ngẫu nhiên; thay giới hạn không public của yêu cầu trước trong phạm vi tunnel thử nghiệm này. Không mở PostgreSQL ra Internet.
- Local stack app/worker/DB healthy; local health HTTP 200. Đọc tài liệu Cloudflare Quick Tunnel hiện hành; metadata chính thức cloudflared 2026.12.0 Windows amd64 có SHA-256 d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba.
- Lệnh tải và Start-Process tunnel bị công cụ thực thi từ chối "blocked by policy", không có lý do cụ thể. Không retry/bypass, chưa tạo URL công khai.
- Bàn giao scripts/start-quick-tunnel.ps1 để người dùng chạy foreground: local health gate, official download/checksum, origin loopback cố định, Ctrl+C dừng. PowerShell AST parse đạt; script chưa thực thi. git diff --check đạt. Chưa chạy public HTTPS/login/session/write/logout; không đánh dấu M11 deployment verified, không chạy lại app test suites vì không sửa app/runtime.
- Bước tiếp: người dùng chạy script trực tiếp và gửi URL; kiểm chứng public HTTPS trước khi tuyên bố có thể dùng. Không coi cú pháp script hợp lệ là tunnel đã hoạt động.

### R01 · 13-12-2026 — Admin/HLV và chuẩn bị theo giải

Yêu cầu trực tiếp cho phép mở rộng roster quản lý vượt sáu, bổ sung hai actor và bắt buộc hồ sơ mới theo giải. Đã đọc AGENTS, các tài liệu bắt buộc và custom skills; giữ diff M11 có sẵn. Kế hoạch: plans/TOURNAMENTS.md. Quyết định D97–D103. Hướng dẫn vận hành: docs/TOURNAMENT-WORKFLOW.md; review: docs/R01-REVIEW.md.

- Admin quản lý tài khoản/giải/luật và mọi đội; HLV chỉ sửa đội mình, được xem/đồng bộ tuyển thủ đội khác. Kế hoạch riêng không được chia sẻ theo quyền đồng bộ. Thu hồi phiên khi đổi quyền, khóa hay đổi mật khẩu; bảo vệ Admin cuối.
- Admin chọn queue 420/440, khoảng rank hoặc FREE, BO1/3/5 và Standard/Fearless. Đăng ký đúng sáu thành viên, lưu rank tại lúc chốt; rank giải có giới hạn phải mới trong 24h, đúng máy chủ/queue. Đăng ký lại kiểm tra lại cả sáu. Không coi missing rank là rank thấp.
- Preparation snapshot luật và hai đăng ký, lineup/scouting chỉ nhận sáu đã chốt. Backend chặn thay BO/mode hoặc giả snapshot. Hồ sơ cũ không có giải chỉ đọc/in, không tự gán giải. Không tự nâng quyền tài khoản cũ.
- Ba migration forward mới, 14 tổng cộng. Đã chạy scripts/verify-tournament-migrations.mjs trên DB mới và DB phục hồi M11 độc lập trong db-test. Hai DB random r01_fresh_7f55bd7273974d1a888bce393ff3221b và r01_upgrade_7f55bd7273974d1a888bce393ff3221b được giữ lại. Đối chiếu hash toàn bộ 24 bảng cũ, giữ 6 draft/10 tactical revision và hồ sơ legacy. Không reset hay migrate DB thật.
- npm run test: 75/75 (14 file). npm run test:integration: 68/68 (13 file), 91.14s, 14 migration không còn pending. npm run test:e2e -- --workers=1: 18/18, 2.3 phút. npm run lint: exit 0. Host production build sau sửa auth race đã đạt. Kiểm tra ảnh tournament desktop/mobile đã thực hiện.
- Regression auth đã tái hiện thất bại trước sửa: stale-password login sau reset và tạo account sau khi Admin bị hạ quyền. Đã thêm transaction lock/kiểm tra quyền sống; các regression cuối đạt. Một lần test mật khẩu chạm timeout 5s khi đồng thời build; chạy riêng đạt, hai test crypto/barrier mới dùng timeout 15s, không bỏ assertion hay tắt test.
- UI regression khi resize Recharts được sửa bằng chờ điều kiện bounds thật, không nới bounds; các case đã đổi invariant theo quyền/roster mới vẫn giữ kiểm tra Origin, anonymous, ownership và dữ liệu nghiêm ngặt.
- Docker build cuối lần đầu thất bại ETXTBSY khi npm ci/esbuild; lần chạy lại treo tại npm ci, docker stats không trả kết quả. Đã dừng đúng buildx client R01 (không dừng daemon/container/volume); build bị hủy exit 1. Không tính image cũ là image có bản sửa auth cuối. Không đổi dependency để né lỗi.
- Riot live không chạy trong R01; dữ liệu rank regression là fixture có nhãn. HTTP sync keyless xác nhận quyền và xử lý lỗi cấu hình, không chứng minh đồng bộ Riot thật. GitHub Actions/public TLS chưa chạy cho diff này; không commit/push.

#### Kết quả cuối và blocker môi trường
- npm run typecheck cuối exit 0; git diff --check exit 0. Rà 521 file tracked/candidate theo secret thực trong .env/.env.release: không có file khớp, không in secret.
- Host build production sau bản sửa auth đã đạt; 18 E2E cuối chạy trên production build và DB test, không phải chỉ mock component.
- Sau npm ci/esbuild ETXTBSY, Docker build lại bị treo, docker stats không trả kết quả; health stack cũ 4180 timeout 5s. TCP 55433 nhận kết nối nhưng truy vấn PostgreSQL timeout. Host còn khoảng 730 MB RAM trống lúc kiểm tra; chưa kết luận nguyên nhân gốc của daemon/VM.
- Thử CLI bootstrap bằng script ignored backups/r01-bootstrap-check.mjs trên DB fresh chuyên dụng: kết nối DB timeout trước khi gọi CLI, exit 1. Do đó chưa xác minh CLI tạo Admin/idempotence thực tế, không ghi đạt. Regression AccountService/Admin API đã đạt trong các suite trước khi môi trường treo.
- Chưa tạo project esports-r01-verify/port4181, chưa chạy seed/release-smoke cuối trên image cuối. Không khởi động lại Docker hoặc thay stack thật để né blocker. Các image build trước auth race không phải bằng chứng release cuối.
- R01 giữ IN_PROGRESS chỉ vì các gate vận hành bị chặn; implementation và suite ứng dụng đã đạt. Hướng dẫn thao tác mới đã bàn giao. M11 public gate vẫn độc lập và chưa đạt. Không tiến sang milestone khác.

### R01 · Yêu cầu migrate DB · 13-12-2026

Người dùng đã yêu cầu áp dụng migration vào DB đang dùng. Đã xác nhận target phát triển từ .env là 127.0.0.1:55432/esports_coach (không in credentials). Kiểm tra PostgreSQL timeout 5 giây; docker ps treo rồi trả HTTP 500 của engine. Chưa lấy được backup nên chưa chạy migrate deploy lên DB thật.

Người dùng cho phép khởi động lại Docker Desktop, giữ volume. docker desktop restart không hoàn tất; docker desktop stop --force báo nhận lệnh; Docker khởi động lại nhưng giữ trạng thái starting. Lệnh wsl --terminate docker-desktop và wsl --list --running cũng chưa hoàn tất. Không chạy reset/down -v/unregister distro; chưa tác động WSL Ubuntu. Đã hỏi riêng quyền khởi động lại toàn bộ WSL do ảnh hưởng ngoài Docker, đang chờ trả lời.

Chuẩn bị script ignored backups/r01-migrate-local.mjs để sao lưu binary pg_dump và chụp hash bảng cũ trước/sau cho hai target local cố định; chỉ syntax-check đạt, chưa chạy sao lưu/migration. Không coi script chuẩn bị là gate đã đạt.

#### Kết quả migrate DB thực tế · 13-12-2026
- Người dùng tiếp tục cho phép restart toàn bộ WSL. wsl --shutdown và terminate docker-desktop không phản hồi; đã restart WSLService qua helper UAC. Service kẹt StopPending, buộc kết thúc đúng process của WSLService rồi Start-Service; service Running. Các lệnh WSL cũ kết thúc RPC failed do service restart. Docker Desktop khởi động thành công sau đó. Không unregister distro/xóa volume/reset dữ liệu.
- Dừng app/worker để backup/migrate, mở lại hai PostgreSQL bằng volume hiện hữu. Cả dev/release trước migrate có 11 migration. Backup binary thành công: backups/20261213-170600-r01-dev.dump (1.011.340 bytes) và backups/20261213-170600-r01-release.dump (205.047 bytes), cùng snapshot JSON riêng, đều Git ignored.
- npm run db:migrate trên .env/127.0.0.1:55432/esports_coach: ba migration 20261213000000_tournaments_roles, 20261213001000_tournament_guards, 20261213002000_registration_integrity đều applied; npm run db:status báo schema up to date.
- Release: docker compose --env-file .env.release -f compose.release.yaml run --rm --no-deps -v E:/Github/esports-coach-platform/prisma:/app/prisma:ro migrate: ba migration applied. Bind thư mục migration hiện tại read-only, không dựa vào schema cũ của image. Cả hai DB có đúng 14 migration finished.
- Dev đối chiếu snapshot trước/sau: 24 bảng cũ khớp. Lần đầu release có hash khác ở tactical_revisions do script ghép Buffer bằng string cắt giữa ký tự UTF-8. Đã sửa decoder bằng setEncoding utf8 cho output text (giữ binary stream pg_dump).
- Kiểm tra release độc lập từ backup: node scripts/release-backup.mjs rehearse backups/20261213-170600-r01-release.dump phục hồi thành công vào recovery tmpfs esports_restore trống, không đè nguồn. Chụp baseline UTF-8 từ DB phục hồi và so release sau migrate: cả 24 bảng cũ khớp hash/count, bao gồm 14 tactical revision. Hai DB đều giữ một tài khoản USER; không tự tạo/nâng Admin.
- docker compose start app worker đã phục hồi dịch vụ cũ; app4180 và worker healthy, web chỉ 127.0.0.1. Chưa build/deploy image code cuối; không coi migrate DB là đã cập nhật frontend Docker. Chưa chạy gate bootstrap CLI hay Riot/public/CI trong lần migrate này. Các suite ứng dụng đã đạt trước đó không chạy lại vì không thay source/migration.
- Blocker engine/WSL đã gỡ, bước tiếp theo còn lại là build và kiểm chứng image cuối/CLI theo kế hoạch R01. Lần này hoàn tất yêu cầu migrate DB, không public deploy hay đổi credential.

### R01 · Admin phát triển · 13-12-2026
Theo yêu cầu lấy tài khoản Admin DB phát triển, kiểm tra ban đầu chỉ có coach@localhost.test/USER. Đã tạo Admin đầu tiên admin@localhost.test trên đúng 127.0.0.1:55432/esports_coach bằng scripts/bootstrap-admin.ts với mật khẩu random, gửi riêng trong phản hồi, không lưu credential vào source/docs/.env. CLI chạy hai lần thành công (lần hai xác minh mật khẩu và idempotent), SELECT sau tạo xác nhận ADMIN, disabled=false; tài khoản HLV cũ giữ USER. Không tạo Admin trong DB release, không đổi dữ liệu đội/cầu thủ. Gate CLI bootstrap thực tế nay đạt cho dev; image Docker cuối vẫn chưa kiểm chứng.

### UI · Admin bỏ qua màn Không gian huấn luyện viên · 13-12-2026
Theo yêu cầu, src/app/coach/page.tsx chuyển ADMIN ở server sang /coach/accounts trước khi truy vấn đội nhà/render welcome. USER và khách giữ luồng hiện tại. Không đổi API đăng nhập, phân quyền hay dữ liệu. Mở trực tiếp /coach với phiên Admin cũng chuyển hướng, không chỉ sau submit login.
Regression mở rộng tests/e2e/tournaments.spec.ts: đăng nhập Admin bằng form thật, xác nhận URL/heading Quản lý tài khoản, mở lại /coach và reload không hiện heading HLV. Bộ auth giữ kiểm tra HLV đăng nhập/reload/logout, ownership, session expiry và throttle.
npm run build đạt gồm TypeScript; npm run lint đạt; npm run test:e2e -- tests/e2e/auth.spec.ts tests/e2e/tournaments.spec.ts --workers=1 đạt 5/5, 19.5s, trên production server và DB test riêng (DB tmpfs đã mở lại và migrate 14 sau restart WSL). Lint lần đầu phát hiện biến stderr không dùng trong helper ignored backups/r01-migrate-local.mjs từ phiên migrate trước, đã loại bỏ biến không dùng rồi chạy lại đạt; không tắt rule. git diff --check đạt. Không chạy lại unit/integration toàn bộ vì chỉ đổi điều hướng trang; không cập nhật image Docker hay public deploy.

### UI · Ẩn xét rank khi giải Tự do · 13-12-2026
TournamentForm dùng nhóm hidden/stack theo rankMode: FREE ẩn hàng chờ xét rank, rank tối thiểu/tối đa; BOUNDED hiện lại. Giữ controls được mount để chuyển qua lại không mất lựa chọn; giữ hợp đồng JSON và xử lý FREE ở backend. Áp dụng chung form tạo và sửa giải. Không đổi DB/API.
npm run build (gồm TypeScript) và npm run lint đạt. npm run test:e2e -- tests/e2e/tournaments.spec.ts --workers=1 đạt 1/1, 13.1s: xác nhận đúng ba control tồn tại nhưng ẩn, hiện lại và giữ GOLD IV/GOLD I, tạo giải/đăng ký/luồng sau vẫn đạt. Lần E2E đầu dùng getByLabel exact không tìm được select có label bọc option; sửa locator sang select name khi ẩn và accessible combobox khi hiện, không sửa assertion nghiệp vụ. Không chạy lại unit/integration vì chỉ thay hiển thị form; không deploy Docker/public.

### UI · Form tạo mới dùng popup chung · 13-12-2026

Yêu cầu đầu: nút Tạo giải đấu bên phải header và form trong popup. Sau đó người dùng mở rộng cho toàn bộ form tạo mới. Kế hoạch: plans/CREATE-DIALOGS.md; quyết định D105.
- Component dùng chung src/app/coach/(management)/creation-dialog.tsx: dialog native có tên, focus trường đầu, giới hạn focus trong modal, Escape/nút đóng, trả focus về nút mở và khóa scroll nền; max-height/overflow theo viewport. Không thêm dependency.
- Các form đã chuyển: giải đấu, tài khoản, đội, hồ sơ cầu thủ, thêm thành viên, hồ sơ chuẩn bị, báo cáo scouting, Standard draft, Fearless series và tạo draft từng ván. Nút tạo nằm ở header màn/vùng danh sách tương ứng; bỏ card tạo thường trực, mở rộng danh sách vào chỗ trống.
- Giữ các form chỉnh sửa, chốt đăng ký sáu người, ghi nhận/hiệu chỉnh lượt chọn thực tế và thao tác sinh phân tích ở luồng hiện có. Không đổi API, schema, phân quyền, snapshot hay luật nghiệp vụ.
- Sau lưu thành công, popup đóng hoặc chuyển sang trang bản ghi mới; form tài khoản xóa dữ liệu tạo đã gửi. Nếu lưu lỗi, popup vẫn mở và giữ nội dung, lỗi hiển thị bên trong. Riêng scouting phân biệt lỗi tạo báo cáo và lỗi gắn báo cáo, tránh thông báo nằm sau backdrop.
- npm run typecheck đạt; npm run build đạt (gồm strict TypeScript); npm run lint đạt. Toàn bộ npm run test:e2e -- --workers=1 cuối đạt 18/18, 1.4 phút trên production build + DB test riêng. Bao gồm mở popup trước nhập, tạo tài khoản/đội/chuẩn bị/draft/series/scouting, thêm thành viên, lỗi xác minh Riot, quyền HLV/Admin và các luồng cũ.
- Lượt đầu popup giải gặp locator trùng nút header/gửi, đã scope submit vào dialog; targeted E2E giải sau sửa đạt 1/1, 16.6s. Lượt full đầu của mở rộng đạt 14/18; bốn lỗi đều locator substring khớp nút đóng popup, đã chọn đúng tên exact trong dialog, không bỏ assertion nghiệp vụ; lượt full cuối 18/18.
- Đã xem ảnh popup giải desktop/mobile và lỗi tạo hồ sơ desktop; mobile 390px nằm trong viewport, popup dài cuộn nội bộ. git diff --check đạt. Không chạy lại unit/integration vì domain/API không đổi; Riot live, Docker image/public deployment không chạy trong thay đổi UI này. Không commit/push.

### UI · Nhóm hành động header chi tiết đội · 13-12-2026
Theo ảnh người dùng, các Link Chuẩn bị cặp đấu/Báo cáo đối thủ/Phối hợp và đội hình bị dính chữ. Chuyển vào nav có aria-label Thao tác với đội, dùng flex wrap và khoảng cách 10px, hành động chuẩn bị nền nhấn, các hành động phụ viền/nền surface; mobile <=480px mỗi nút một dòng. Giữ nguyên href và điều kiện hiển thị theo quyền, không mở thêm quyền.
File thay đổi: teams/[id]/page.tsx và management.css. npm run build (gồm TypeScript), npm run lint và git diff --check đạt. npm run test:e2e -- tests/e2e/roster.spec.ts tests/e2e/scouting.spec.ts --workers=1 đạt 6/6, 25.1s. Đã xem ảnh roster desktop1280/mobile390: nút tách rõ, không dính chữ/overflow; đường dẫn scouting hoạt động. Không chạy unit/integration vì chỉ layout, không deploy image/public.

### UI · Thống nhất nút header các màn quản lý · 13-12-2026
Theo yêu cầu mở rộng từ header đội, thêm style chung scoped header/action ở management.css và đổi WorkflowNav sang header-actions. Link quay lại/đi tiếp trên hồ sơ cầu thủ, analytics, giải chi tiết, preparation, scouting, lineup, tactics, draft/series và bản cuối có nền/viền/khoảng cách; nút tạo/in ở header dùng màu nhấn cùng min-height 42px. Mobile xếp dòng, không tô lại menu/sidebar hay link trong nội dung card. Chỉ @media screen, không thay CSS in/href/role/API.
Lượt full E2E đầu 17/18: phát hiện regression thật Draft Studio header cao làm nút tướng đầu không trong viewport1280x840. Đã sửa layout desktop >=1100px bằng grid: nhóm workflow bên phải, title/back bên trái, nút gọn; giữ assertion toBeInViewport không nới hay bỏ. Build lại đạt, targeted draft 1/1 đạt17.9s; full E2E cuối 18/18 đạt1.4 phút. npm run lint đạt; strict TypeScript trong build đạt; git diff --check đạt. Đã xem ảnh Draft Studio desktop và final mobile, nút tách rõ và catalog còn trong viewport đầu. Không chạy lại unit/integration vì chỉ CSS/component class, không đổi domain/DB; không deploy Docker/public.

### R02 · 13-12-2026 — Admin tạo nhiều đội và gán HLV

Yêu cầu trực tiếp: Admin tạo nhiều tài khoản/đội và gán một HLV với một đội; HLV sửa đội được gán. Đã đối chiếu AGENTS/docs/skills và working tree, giữ nguyên các diff M11/R01/UI có sẵn. Kế hoạch plans/TEAM-ASSIGNMENT.md; quyết định D107–D109. Không mở M12.
- Migration 20261213003000_team_assignments: thêm coach_id nullable unique trên teams, backfill HOME hiện có sang owner, bỏ index HOME theo owner để Admin có nhiều đội chưa gán; giữ cap một đội/HLV qua unique coach_id. Thêm prepared_for_team_id cho provenance scouting. Không đổi owner/ID của dữ liệu hoặc snapshot cũ khi chuyển HLV.
- Admin tạo đội HOME với Chưa gán HLV hoặc chọn USER active. Màn Danh sách đội của Admin hiển thị Các đội và HLV/Chưa gán; email tài khoản chỉ truy vấn trong trang Admin, không trả qua directory API cho HLV.
- Quản lý tài khoản có form Đội được gán/Lưu gán đội, API PUT /api/v1/accounts/:id/team dùng strict body và optimistic expectedTeamId. Live Admin/advisory lock cùng cơ chế đổi quyền, unique DB chống double assignment. Có thể bỏ gán tài khoản disabled/Admin lịch sử, chỉ gán mới USER active. Đội có HLV không bị tự cướp; cần bỏ gán người cũ trước.
- Quyền team/player/preparation/draft/series/lineup theo coach hiện tại, trả storage owner cho các service/FK hiện có. Directory/home/preparation/tournament-registration dùng assignment. HLV cũ mất write/private plans ở yêu cầu tiếp theo; read/sync bằng chứng công khai giữ nguyên.
- Scouting provenance kiểm tra quyền cả trước attach, chặn đọc báo cáo đội khác cùng owner Admin. HLV thêm cầu thủ mới từ roster của đội được gán. Không mở pool hồ sơ riêng chưa thuộc đội của tài khoản khác.
- Regression mới: 3 integration về nhiều đội chưa gán, 1:1, actor/disabled/role, concurrent gán, chuyển HLV giữ snapshot/owner, quyền player/preparation/report và đăng ký giải sau gán. E2E mới tạo nhiều đội bằng UI/API, gán qua tài khoản, HLV sửa, đổi HLV và kiểm tra quyền bằng session cũ.
- Đã tái hiện finding nested player ID: HLV gán vào team owner Admin gửi playerId riêng của Admin nhận201 thay404. Thêm kiểm tra quyền write trên chính playerId, không chỉ team; regression giữ expect404. Giữ lỗi HOME ROLE_REQUIRED trước mọi ghi player khi thiếu primaryRole (bộ scouting cũ vẫn expect422), không sửa/nới assertion đó.
- npm run test: 75/75, 14 file; npm run test:integration: 71/71, 14 file, 60.75s; targeted assignment sau thêm report/disabled cases đạt3/3, 2.17s. Lint và production build (strict TS) đạt; DB generate/typecheck đạt.
- node scripts/verify-tournament-migrations.mjs: fresh r01_fresh_46503fbd1c1e45898553499fc8d6559c và upgrade r01_upgrade_46503fbd1c1e45898553499fc8d6559c đều15 migration; giữ hash/count 24 bảng M11 cũ. Không reset/xóa DB.
- DB phát triển đã backup vào backups/20261213-180400-r02-dev.dump (1.025.346 bytes) và snapshot JSON Git ignored. npm run db:migrate áp dụng migration15 trên127.0.0.1:55432/esports_coach; đối chiếu26 bảng cũ khớp (bỏ các cột mới có chủ đích), giữ1USER/1ADMIN. Không seed hoặc đổi credential/assignment thật ngoài backfill bảo toàn quyền hiện có. Release Docker chưa migrate R02 hay đổi image.
- Các lượt E2E đầu:17/19 do locator tên search Admin đổi sang Các đội và tên link welcome có ký tự CSS ↗; sửa locator theo giao diện thật, không bỏ assertions. Full19/19 đã đạt sau đó. Khi thêm regression nested-player, tái hiện404/201 và sửa backend; lượt full kế tiếp18/19 phát hiện ưu tiên lỗi ROLE_REQUIRED bị đổi404, đã sửa giữ domain422. Full19/19 đạt1.6 phút sau sửa; tiếp tục lượt cuối sau thu hẹp dữ liệu directory API.
- Git diff --check đạt. Chưa chạy Riot live, GitHub CI hay deploy Docker/public cho R02; không commit/push. Bằng chứng E2E cuối và trạng thái bàn giao cập nhật bên dưới.

#### Nghiệm thu R02 cuối
- Full E2E cuối npm run test:e2e -- --workers=1 đạt19/19, 1.7 phút, gồm nested-player404 và directory API không chứa coach/email. Đã xem ảnh account-team-assignment.png: form gán đội và trạng thái thành công có thể thao tác trên giao diện.
- Sau lượt E2E bị timeout ở link welcome trước đó, ba fixture user/two teams còn sót trong DB test vì dispose context ném lỗi trước bước cleanup. Chạy integration phát hiện8/71 fail ở precondition Admin cuối (còn Admin fixture khiến demotion hợp lệ rồi các test sau mất quyền). Không thay guard/assertions để né lỗi. Sửa finally E2E mới: Promise.allSettled cho dispose và bảo đảm DB cleanup/disconnect chạy trong try/finally.
- Đã xác minh/xóa chỉ đúng ba fixture của lần timeout: IDs65bd8ed0-c120-4d72-9b34-1341755ce0a2, 0b3e9c9b-61d1-43fa-94d1-28c5309caa47, 6f123c60-95f6-4d9b-a36a-835473860e7f trên127.0.0.1:55433/esports_coach_test; kiểm tra isDemo/email@example.test và hai tên đội trước cleanup. Không reset DB hay xóa dữ liệu dev/release.
- Full integration sau cleanup đạt71/71,14 file,55.51s. E2E assignment sau sửa finally đạt1/1,12.3s; SELECT cuối DB test có0Adminactive fixture, chứng minh nhánh cleanup thành công. Lint/typecheck cuối exit0, build production đạt, git diff --check đạt.
- Dev có15 migration; release Docker vẫn14 theo SELECT thực tế. Không tự build/deploy image hay migrate release R02. Scope R02 hoàn tất/VERIFIED local; R01/M11 release/public gates vẫn giữ trạng thái riêng. Hướng dẫn docs/TOURNAMENT-WORKFLOW.md đã cập nhật.

### UI · Ẩn ghi chú gán HLV · 13-12-2026
Theo yêu cầu, bỏ dòng ghi chú gán/thay HLV ở màn Danh sách đội trong teams/page.tsx. Chỉ xóa text, không đổi chức năng. git diff --check đạt; không chạy lại test/build cho thay đổi nội dung đơn giản này.

### UI · Bỏ Loại đội khỏi form tạo · 13-12-2026
Theo yêu cầu, TeamForm không còn select Loại đội; payload tạo mới cố định HOME nội bộ, không sửa kind khi PATCH. Bỏ props hasHome/onlyHome và ID thừa khỏi form/callsite; giữ quyền 1:1 theo coach và dữ liệu OPPONENT cũ. Không đổi API/DB. Hướng dẫn và D110 cập nhật.
npm run build (gồm TypeScript), npm run lint, git diff --check đạt. npm run test:e2e -- tests/e2e/team-assignment.spec.ts tests/e2e/roster.spec.ts --workers=1 đạt6/6,22.8s; regression xác nhận không còn combobox Loại đội và bản ghi tạo từ UI có kind HOME, gán HLV/sửa đội vẫn hoạt động. Không chạy lại unit/integration toàn bộ vì không đổi domain/backend; không deploy Docker/public.

### UI · Header đội hiển thị HLV được gán · 13-12-2026
Theo yêu cầu, bỏ nhãn Đội nhà/Đối thủ trên header chi tiết đội, thay HLV: email tài khoản được gán và giữ khu vực. User hiện chỉ có email, chưa có tên hiển thị HLV riêng; không giả tên. Chưa gán hiển thị Chưa gán HLV. Dùng coach relation hiện hành, không suy từ storage owner; nhãn giữ đúng hoa/thường và wrap trên mobile. Chỉ truy vấn server page đã kiểm quyền đọc đội; không đổi API directory, quyền sửa hay DB.
npm run build (strict TypeScript), npm run lint, git diff --check đạt. E2E roster+assignment đạt6/6,24.3s; kiểm tra header trước gán và khi HLV mở đội đã gán. Không chạy lại unit/integration toàn bộ vì chỉ thay hiển thị/selector đọc; không deploy Docker/public.

### UI · Bỏ trạng thái Đã lưu cũ khi mở lại popup thêm thành viên · 13-12-2026
Nguyên nhân: MutationForm giữ saved=true sau POST, trong khi CreationDialog giữ component mounted khi đóng. Lần mở tiếp theo còn thông báo thành công của lần trước. Sửa: form trong creation dialog không đặt saved=true sau thành công (popup tự đóng); các form chỉnh sửa ngoài popup vẫn giữ trạng thái Đã lưu. Không đổi dữ liệu, API hay thông báo lỗi.
Regression roster E2E thêm thành viên thành công, xác nhận popup đóng, mở lại không có role status và nút thêm sẵn sàng, đóng Escape rồi tiếp tục sửa vai trò. npm run build (strict TS), npm run lint và git diff --check đạt; npm run test:e2e -- tests/e2e/roster.spec.ts --workers=1 đạt5/5,19.1s. Không chạy lại unit/integration vì chỉ trạng thái UI; không deploy Docker/public.

### UI/API · Đồng bộ mặc định20 trận · 13-12-2026
Theo yêu cầu, SyncPanel bỏ state/dropdown số trận, POST mới cố định count20 cho cả420/440, hiển thị20 trận gần nhất. Backend createInput default20/range20–50, giữ compatibility explicit30/40/50 và job cũ. analyzeInput mở min20 để auto-analysis không lỗi422; auto-analysis lấy job.requestedCount, giữ giới hạn cũ khi resume. Không đổi scoring/confidence hay xóa lịch sử/DB.
npm run test đạt76/76,15 file, gồm test default20/bounds/analytics20/explicit50compatibility. Build (strict TS)/lint/diff check đạt. Integration sync+player-analytics đạt10/10,2file,4.32s. E2E sync+analytics đạt2/2,18.2s, kiểm tra cả hai queue không combobox/count20, job.persisted20, empty fixture job resume tạo5 profile RIOT với limit20. Lượt E2E đầu1/2 do assertion profile.limit viết nhầm filters.limit; sửa theo hợp đồng thực (limit top-level), giữ kiểm tra20 và queue420, chạy lại đạt.
Chỉ keyless/offline fixtures, không gọi Riot live hoặc tuyên bố dữ liệu live đã được đồng bộ. Không cần migration; không deploy Docker/public. Tài liệu spec/architecture/workflow và D112 đã cập nhật. Không chạy lại các suite ngoài sync/analytics vì không thay phần khác.

### UI · Thời lượng trận theo phút và giây · 13-12-2026
Danh sách trận đã nhập ở hồ sơ cầu thủ đổi durationSeconds sang floor(seconds/60) phút và seconds%60 giây, ví dụ1484 thành24 phút44 giây; áp dụng cả420/440 cùng component. Giá trị lưu DB và thời điểm trận không đổi. npm run typecheck và git diff --check đạt; không chạy lại test/build vì chỉ đổi biểu diễn số nguyên hiện có.

### W20 · Giới hạn mọi cửa sổ trận mới ở20 · 13-12-2026
**VERIFIED cục bộ.** Theo yêu cầu mới, src/config/match-window.ts là nguồn giới hạn20 cho sync/API/Riot IDs, auto-analysis worker/UI, analytics raw loaders/pure engines, scouting cá nhân/Flex, synergy/lineup và fixture/release DEMO. API mới default20 và nhận1–20, không còn nhận30/40/50. Ngưỡng confidence5/15/30, half-life30 ngày và scoring giữ nguyên; không gắn HIGH cho mẫu20.

Cache tuyển thủ cũ limit>20 được tính lại từ raw matches tại asOf gốc khi đọc hoặc lập lineup mới, giữ override; không cắt aggregate hay sửa snapshot. Job cũ requestedCount>20 được fencing sang FAILED/WINDOW_CHANGED, checkpoint và trận đã nhập giữ nguyên; tạo job20 mới để tiếp tục. Lineup/báo cáo chưa chốt dùng cửa sổ>20 yêu cầu sinh lại trước khi xác nhận/gắn (409 WINDOW_CHANGED). Parser và thao tác lặp trên bản đã chốt vẫn đọc lịch sử50. Migration20261213004000 chỉ đổi DEFAULT requested_count20, không rewrite dữ liệu. D113 thay phần window/API compatibility của D112; spec/architecture/algorithms/README/workflow/release và plans/MATCH-WINDOW.md đã cập nhật.

Bằng chứng thực chạy:
- npm run test:78/78,15file,3.75s. API rejects>20, pure newest20, URL Riot count cap, symmetry/duplicates/coverage/confidence nguyên vẹn.
- npm run test:integration:74/74,14file,49.20s. Thêm regression cache50/raw giữ nguyên, context/pair20, legacy job fencing và chốt lại context50. Sau bổ sung assertion scouting current-version50 vẫn đọc/idempotent nhưng gắn mới bị chặn, chạy riêng npm run test:integration -- tests/integration/scouting.test.ts đạt10/10,3.96s.
- npm run test:e2e -- --workers=1:19/19,1.5m trên production build; cả420/440 POST20, không selector, profile.limit20. Lượt đầu18/19 do test click trước navigation commit, sửa chờ aria-current/heading rồi riêng sync1/1 và full19/19. Không tăng timeout hoặc bỏ assertion. Các failure ban đầu do test kỳ vọng cửa sổ30/50 đã cập nhật theo contract20, vẫn giữ kiểm tra ngưỡng confidence30 và dữ liệu legacy50.
- npm run build (strict TS), npm run lint, npm run typecheck, git diff --check đạt.
- node scripts/verify-tournament-migrations.mjs: fresh và upgrade đều16 migration, hash24 bảng cũ giữ nguyên. DB tạm riêng trong db-test giữ lại, không reset/delete volume/DB.
- Dev backup tại backups/20261213-211800-window-dev.dump + .json (Git ignored), npm run db:migrate áp dụng migration16. node backups/window-migrate-dev.mjs dev 20261213-211800 after xác nhận26 bảng gốc giữ nguyên; npm run db:status báo up-to-date.

Chưa chạy Riot live, hosted GitHub CI, Docker release rebuild/deploy/migration hoặc HTTPS public trong thay đổi này; các gate release M11/R01 đang chờ vẫn giữ nguyên. Không commit/push/reset dữ liệu thật. Dừng W20; dùng luồng đồng bộ mới20 hoặc sinh lại báo cáo/phương án chưa chốt khi gặp WINDOW_CHANGED.

### UI · Nút Quay lại trên mọi header màn con · 13-12-2026
Theo yêu cầu, thêm BackButton dùng chung tại11 route chi tiết: đội, cầu thủ, phân tích tuyển thủ, scouting, đội hình (cả nhánh yêu cầu đăng ký sáu người), giải đấu, hồ sơ chuẩn bị, chiến thuật, Draft Studio, series và bản chuẩn bị cuối. Không thêm vào /coach hoặc các màn gốc của menu, kể cả khi đổi tab/query. Nút quay về lịch sử thực bằng router.back; khi không có entry trước có thể điều hướng thì replace về màn cha canonical. Ưu tiên Navigation API.canGoBack, fallback history.length cho browser cũ. Giữ các link nghiệp vụ hiện có; không đổi API/DB/quyền. D114 ghi quyết định cùng nguồn Next/MDN đã đối chiếu.

Build cuối (strict TypeScript) và npm run lint đạt; npm run typecheck đạt trong lần đầu tích hợp component, build cuối kiểm tra strict TS sau sửa. git diff --check đạt. Regression mới kiểm tra không có nút ở năm màn menu User, từ Sync vào cầu thủ rồi quay đúng Sync, phân tích Flex quay lại hồ sơ còn queue440, mobile390 không overflow và nút nằm trong viewport, print ẩn nút, tab mới vào trực tiếp dùng fallback về màn cha. Đã xem screenshot back-button-mobile.png và draft-desktop.png.

Lượt test riêng đầu phát hiện print chưa ẩn ngoài màn final: thêm CSS print chung. Lượt full đầu18/20 phát hiện giả định sai history.length=1 ở tab mới (thực tế2 dù không có entry trước có thể quay về), và nút thêm một hàng đẩy catalog Draft khỏi viewport. Sửa dùng canGoBack và kiểm tra khả năng quay thực tế; đưa nút vào WorkflowNav hiện có, giữ assertion catalog trong viewport. Không tăng timeout/bỏ kiểm tra in hoặc viewport. Chạy lại riêng back-navigation+draft đạt2/2,23.8s.
Bản build cuối: npm run test:e2e -- --workers=1 đạt20/20,1.6m. Toàn bộ luồng auth/roster/analytics/scouting/lineup/tactics/Standard/Fearless/tournament và regression Quay lại đạt trên Chromium với fixture offline/DB test riêng.
Không chạy lại unit/integration vì thay đổi chỉ header/client navigation/CSS; không đổi engine, dữ liệu hay backend. Không migrate, deploy, commit/push; giữ các blocker release và thay đổi có sẵn.

### UI · Quay lại đúng màn cha và bỏ link trở về trùng · 13-12-2026
Theo yêu cầu làm rõ, thay D114 bằng D115: BackButton chuyển thành Next Link server-rendered dùng href cha tường minh; bỏ client hook, Navigation API và lịch sử trình duyệt. Từ Sync mở cầu thủ vẫn quay về danh sách cầu thủ; từ phân tích quay về hồ sơ cùng queue. Series về Draft Studio; bản cuối về đúng revision chiến thuật. Scouting/lineup có prep quay về hub hồ sơ đó, standalone về đội. Các màn menu không thêm nút. Bỏ toàn bộ link “← …” cũ trong header, các link tiến độ trùng đích cha và link “Quay lại hồ sơ chuẩn bị” cũ cuối scouting; giữ shortcut giữa các bước, link thao tác khác và in.

Kiểm tra quyền ownedPage của scouting vẫn thực thi dù không còn sử dụng tên đội trong breadcrumb; không thay quyền/data/API/schema. Lint lần đầu phát hiện biến opponent không còn dùng; bỏ binding, giữ await ownedPage. Lint chạy lại đạt. npm run typecheck đạt; npm run build cuối đạt và strict TS hoàn tất; git diff --check đạt.
Regression back-navigation cập nhật để xác nhận từ trang khác vẫn về cha, href đúng, phân tích440 reload rồi quay lại hồ sơ440, không còn breadcrumb trùng, tab mới cùng đích; giữ mobile/print/menu-root assertions. Scouting regression dùng Quay lại về hub rồi vào lại đội hình/báo cáo đã chốt bằng điều hướng hiện có.
npm run test:e2e -- --workers=1 đạt19/20,2.1m: scouting test chưa bấm link hành động sau khi mở mốc Chọn đội hình. Cập nhật test theo hai thao tác UI thực; lần riêng tiếp theo1/2 vì nhãn exact thiếu ký tự →, sửa nhãn theo DOM thật (không bỏ assertion/tăng timeout). Chạy cuối npm run test:e2e -- tests/e2e/back-navigation.spec.ts tests/e2e/scouting.spec.ts --workers=1 đạt2/2,17.5s. Các19 kịch bản còn lại đã đạt ở lượt full; không tuyên bố full20/20 trong một lượt sau chỉnh test. Lint/typecheck chạy lại đạt. Đã xem ảnh mobile mới, nút hiển thị rõ và không tràn ngang.
Không chạy lại unit/integration vì chỉ thay UI/navigation, không thay domain/backend. Không migrate/deploy/commit/push, giữ mọi thay đổi đã có và trạng thái release đang chờ.

### UI · Quay lại đội đã mở hồ sơ cầu thủ · 13-12-2026
Bổ sung ngữ cảnh theo D116: link tuyển thủ trong danh sách thành viên hiện tại và lịch sử đội có fromTeam=UUID. Hồ sơ dùng đích cha đúng đội đã mở; không có ngữ cảnh vẫn về danh sách cầu thủ theo D115. Giữ ngữ cảnh qua đổi Solo/Flex, phân tích, role/source/pagination, reload và link trở về hồ sơ, tạo chuỗi Đội → Cầu thủ → Phân tích → Cầu thủ → Đội. Không sử dụng lịch sử browser hoặc URL trở về tùy ý, không thêm lại breadcrumb cũ.

fromTeam chỉ nhận một UUID; URL ngoài/giá trị sai/duplicate bị bỏ qua và dùng cha mặc định. Không cấp quyền từ context, giữ kiểm tra server ở trang đích và không đổi API/DB. Ngữ cảnh được tách khỏi profileQuery strict ở lớp page; schema analytics/filter backend không nới lỏng. Lượt E2E đầu6/7 phát hiện strict profileQuery từ chối tham số fromTeam và trả not-found khi mở phân tích; đã sửa root cause bằng tách context trước parse, không bỏ assertion hay nới strict schema.

npm run lint, npm run build cuối (strict TypeScript) và git diff --check đạt.
npm run test:e2e -- tests/e2e/back-navigation.spec.ts tests/e2e/roster.spec.ts tests/e2e/player-analytics.spec.ts --workers=1 đạt7/7,35.4s trên production build/DB test offline. Regression kiểm tra đội→cầu thủ→Flex→phân tích→đổi vai trò→reload→cầu thủ→reload→đúng đội; standalone/direct entry vẫn đúng, query URL ngoài/lặp không thành đích, mobile/print/menu root giữ nguyên.
Không chạy lại unit/integration/toàn bộ E2E ngoài các màn liên quan vì chỉ đổi link/query UI; không migrate, deploy, commit/push. Giữ dữ liệu thật và các thay đổi sẵn có.

### UX · Tiến độ đồng bộ Riot tách Solo/Duo và Linh hoạt · 13-12-2026
Nguyên nhân: PlayerPage đọc SyncService.latest theo owner/player mà không lọc queue, nên tab440 chưa đồng bộ hiển thị job420. Sửa latest bắt buộc queueId, query parameterized theo owner/player và queue trong checkpoint, order created_at/id LIMIT1; checkpoint legacy thiếu queue vẫn là420. Caller truyền queue đang chọn; SyncPanel phòng vệ bỏ candidate lệch queue và hiện Chưa đồng bộ Solo/Duo hoặc Linh hoạt khi chưa có job. Không hiển thị tiến độ/lỗi/nút retry của tab kia. Không đổi giới hạn20, luật một job active mỗi cầu thủ, retry/lease, endpoint Riot hoặc dữ liệu đã lưu. D117 và architecture đã cập nhật.

Nghiệm thu: npm run typecheck, npm run build (strict TS), npm run lint, git diff --check đạt. npm run test:integration -- tests/integration/sync.test.ts đạt9/9,3.71s, gồm lấy đúng job420/440 dù queue kia có job mới hơn, tab chưa có job trả null cả hai chiều, checkpoint cũ thiếu queue→420, không đọc chéo owner/player. npm run test:e2e -- tests/e2e/sync.spec.ts tests/e2e/back-navigation.spec.ts --workers=1 đạt2/2,19.5s. Browser kiểm tra tab Flex chưa có job không hiện Hoàn tất/Queue420/retry, tạo jobFlex20, chuyển qua lại/reload giữ đúng trạng thái riêng; điều hướng theo đội vẫn đạt.

Fixture offline và DB test riêng; không Riot live, không full unit/integration/E2E ngoài sync/navigation vì không sửa engine hoặc nghiệp vụ khác. Không cần migration mới; pretest xác nhận16 migration đã đủ. Không migrate DB thật, deploy hoặc commit/push.

### UI · Thanh chọn đội theo banner ngang · 13-12-2026
PlayersPage bỏ hậu tố Đội khác + mã đội, ưu tiên đội HOME đang gán cho HLV trước các đội còn lại. Chỉ truyền id/name sang TeamTabs client. Component dùng một hàng ngang, giữ Các cầu thủ khác ở cuối, hai nút ‹/› xuất hiện khi danh sách tràn và disabled tại đầu/cuối. Bấm mũi tên chỉ đổi nhóm đang nhìn, chọn tab mới đổi URL/tải dữ liệu đội. ResizeObserver cập nhật phạm vi và đưa tab đang chọn vào vùng nhìn; tên dài có ellipsis/title đầy đủ, scroll cảm ứng/native keyboard, giảm chuyển động theo thiết lập browser. Card Dữ liệu tuyển thủ hai đội dùng chung component, thứ tự đội nhà trước giữ nguyên. D118 ghi nhận.

npm run typecheck, npm run build (strict TS), npm run lint và git diff --check đạt. npm run test:e2e -- tests/e2e/roster.spec.ts tests/e2e/draft.spec.ts --workers=1 đạt6/6,33.0s. Regression tạo8 đội HOME chưa gán có tên AAA đứng trước theo alphabet, kiểm tra đội của actor vẫn đầu, không hậu tố mã, mũi tên next cuộn thật/previous quay đầu và disabled đúng, chỉ danh sách đội chọn tải, tab Các cầu thủ khác, reload/keyboard và mobile390 không tràn ngang. Đội trùng tên xác định bằng href UUID trong test, UI vẫn chỉ tên theo yêu cầu. Đã xem screenshot player-team-tabs-mobile.png; desktop và preparation screenshots cũng được tạo qua suite.

Không chạy lại unit/integration/full E2E vì chỉ đổi UI và thứ tự trình bày, không sửa logic/DB/quyền. Fixture nằm trên DB test riêng, cleanup theo owner; không dữ liệu giả sản xuất, migrate/deploy/commit/push.

### UI · Đăng ký tuyển thủ: trạng thái đủ điều kiện rõ ràng · 13-12-2026
RegistrationForm đổi card tuyển thủ với tên/vai trò, chữ cái từ tên thật, badge rank và bốn trạng thái Có thể chọn/Đã chọn/Không đủ điều kiện/Đã đủ6 người. Viền riêng cho đã chọn và không hợp lệ; reason hiển thị sát card, link Hồ sơ Riot tách khỏi label checkbox. Thêm thanh tiến trình0–6, đếm đủ/chưa đủ, thông báo thiếu người hợp lệ và footer hướng dẫn trước nút chốt toàn chiều rộng. Mobile giữ bố cục không tràn ngang, danh sách cuộn riêng. CSS scoped tại tournaments/registration.css. D119 ghi quyết định.

Không đổi công thức điều kiện hoặc dịch vụ: reason từ server vẫn quyết định đủ điều kiện; FREE không bị chặn chỉ vì chưa rank. Người đã đăng ký nhưng rank nay không hợp lệ vẫn bỏ chọn được, người không hợp lệ chưa chọn bị khóa; đủ6 khóa lựa chọn thêm, vẫn bỏ chọn được. Submit UI chỉ gửi khi đúng6 người không có reason, cùng điều kiện nút chốt trước đây; backend kiểm tra rank/owner/revision như cũ.

npm run typecheck, npm run build cuối (strict TS), npm run lint cuối và git diff --check đạt. npm run test:e2e -- tests/e2e/tournaments.spec.ts --workers=1 đạt1/1,16.2s, gồm toàn luồng Admin/tournament/HLV và đăng ký thực qua HTTP. Regression mới kiểm tra missing rank disabled + lý do,6 badge Đã chọn, bỏ một người hiện Có thể chọn, selected invalid rank vẫn uncheck được và submit bị khóa, thay bằng người đủ điều kiện thành công, người thứ7 hợp lệ hiện Đã đủ6 và disabled. Screenshot desktop/blocked/mobile đã tạo và xem trực tiếp. Lượt E2E đầu assertion text exact bị dính ký tự icon trong cùng node; tách icon trang trí và nhãn thành span riêng rồi chạy lại đạt, không bỏ assertion hoặc tăng timeout.

Không chạy lại unit/integration/full E2E vì chỉ thay UI và guard khớp điều kiện đã có, không sửa engine/DB/API. Fixture offline/DB test riêng, không gọi Riot live, không migrate/deploy/commit/push, giữ toàn bộ thay đổi có sẵn.

### Release · Migrate DB và chạy bản build hiện tại · 13-12-2026
Theo yêu cầu trực tiếp, nâng stack esports-coach-release hiện hữu, giữ dữ liệu và không mở public. Prerequisite: Compose config --quiet đạt, DB/private network healthy,14 migration; một HOME, không duplicate HOME/owner gây lỗi backfill. Đọc runbook/skills release+quality gate; kế hoạch tại plans/RELEASE-UPGRADE.md. Image40e của container cũ không còn trong image store, docker tag exact hash trả No such image; không export/commit container có env secrets. Giữ image3777 đang có bằng tag before-build-20261213-225631, ghi rõ không phải exact rollback.

npm run release:build hoàn tất npm ci/Prisma7.10.1 generate/Next16.5 build strict TS, image esports-coach:m11-local = sha256:99cca7a13ba34975182166527e940f95d5f793485b5bcf16cd74a1eb776ef25c. npm ci báo0 vulnerabilities cho npm packages; không coi đây là OS/image audit. Không sửa lockfile hoặc cài dịch vụ mới.

Dừng app/worker để ngưng ghi, lưu SHA256 của26 bảng và chạy npm run release:backup -- backups/20261213-225631-release.dump. Dump218940 byte, SHA256 BB2CBCAB716E7503F35B9066961FD821C0A87D42114E9ECC9534DA311D2947E3; dump/JSON/helpers đều trong backups được Git ignore. Helper vận hành backups/release-upgrade-20261213-225631.mjs có trước/restore/rehearse/after, không in secret/row contents. Restore vào DB mới release_verify_20261213_225631 trên service restore-db, hash26 bảng đầy đủ khớp. Không reset/ghi đè esports_restore cũ hoặc volume thật.

Dùng image mới migrate DB phục hồi14→16; so dữ liệu bỏ đúng hai cột mới coach_id/prepared_for_team_id và hai bản ghi migration mới, mọi trường cũ/hash26 bảng giữ nguyên, HOME backfill đúng owner, requested_count default20. Staging app chạy loopback4181 với DB phục hồi/Riot key trống; helper release-check login/logout bằng credentials hiện hữu (không log), GET API teams/players/tournaments và trang đội/cầu thủ/giải/chuẩn bị/đồng bộ/chi tiết/hai queue/analytics đều200. Chỉ sessions đăng nhập trên bản phục hồi, không seed hoặc tạo kế hoạch giả trên release thật.

Sau rehearsal đạt, docker compose --env-file .env.release -f compose.release.yaml run --rm --no-deps migrate áp dụng20261213003000_team_assignments và20261213004000_match_window vào esports_release thành công. Helper after xác nhận16 migration, default20,26 bảng dữ liệu gốc giữ nguyên và HOME gán owner đúng. npm run release:up recreate app/worker cùng image99cca7, cả hai healthy/user node. Chạy migrate status báo schema up-to-date. GET http://127.0.0.1:4180/api/v1/health và /coach đều200. Inspect DB5432 không publish, app chỉ127.0.0.1:4180; image không có .env hoặc .env.release. Staging app4181 đã dừng, DB phục hồi giữ lại.

Release cục bộ đã nâng thành công. Không full unit/integration/E2E trên DB thật, không chạy release-smoke tạo dữ liệu, không Riot live smoke/seed/reset/CLI Admin/password change, không public tunnel/HTTPS/OS scan/commit/push. Các gate HTTPS/public của M11 và CLI bootstrap R01 chưa được coi là đạt. Docs RELEASE và kế hoạch cập nhật.

### Release · Cập nhật script Start Quick Tunnel · 13-12-2026
Theo yêu cầu, giữ origin release4180, bổ sung CmdletBinding + Protocol ValidateSet auto/http2/quic, CheckOnly không download/khởi động public, và thông báo app/DB chưa ready kèm release:up. Chạy thật giữ foreground và in hướng dẫn /coach/http2. Không đổi pin/checksum, runtime/API/DB/image; tài liệu RELEASE và D120 cập nhật.

Phương án mở rộng tải qua file tạm kèm test fixture bị tool execution policy chặn ngay ở lệnh ghi file, không cung cấp lý do; lệnh không chạy, không có test script mới được tạo. Không retry cùng payload hoặc cố mở public. Chuyển sang patch tối thiểu chỉ thêm kiểm tra/tùy chọn, giữ flow download/start cũ; bản thu gọn được tool cho phép. Không tuyên bố đã triển khai atomic-download hoặc test tải file.

Bằng chứng thực: GitHub release metadata asset windows-amd64 và Get-FileHash cache cùng SHA256 d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba. Local health status ready. PowerShell5.1 AST parse PASS; powershell -NoProfile -File scripts/start-quick-tunnel.ps1 -CheckOnly PASS (release ready/checksum, không public). Ba negative checks cục bộ PASS: mock readiness không ready, mock hash sai, protocol invalid bị ValidateSet từ chối trước khi chạy. Không sửa binary thật. Binary tunnel --protocol http2 --help exit0 xác nhận CLI nhận option, không khởi động tunnel. git diff --check đạt.

Không tải cloudflared, không chạy tunnel thật, không có URL mới, chưa xác minh HTTPS/login public; không đánh dấu public gate M11 đạt. Không chạy app lint/build/unit/E2E vì chỉ sửa script host/docs, không thay app/image; release app/worker đang chạy được giữ nguyên. Không đọc/in secrets, migrate/reset/deploy/commit/push trong lượt này.

### Release · Nhận diện lỗi Quick Tunnel provisioning429 · 13-12-2026
Người dùng chạy script, Cloudflare trả quick tunnel provisioning failed with status429:[10000] Tunnelstore request failed trước khi cóURL. Đối chiếu source chính thức cloudflared2026.12.0: provisioning POST/parse thành công mới gọi StartServer, nên lỗi này không liên quan origin4180, DB hoặc QUIC/HTTP2 transport. Local health kiểm tra trực tiếp vẫn status ready.

Script cập nhật tail để đọc native stderr/stdout theo dòng dưới PowerShell5.1 mà không dừng ở INFO/ErrorRecord, khôi phục ErrorActionPreference bằng finally. Chỉ nhận diện429 của provisioning, báo chưa tạoURL/chờ rồi thử lại một lần; không retry tự động và không gán nhầm429 của origin sau kết nối. Exit khác giữ lỗi kèm code. Không đổi checksum/pin/download/DB/app. RELEASE và D121 đã ghi nguyên nhân/giới hạn.

Kiểm tra thực: AST parse PASS, start-quick-tunnel.ps1 -CheckOnly PASS với health/cache thật; git diff --check PASS. Offline test dùng function fixture thay executable, không chạy cloudflared: log429/Tunnelstore qua stderr→message đúng, đúng1 lần gọi/không retry và preference được khôi phục; origin429→generic exit1, không phân loại sai; native stderr INFO và exit0→thành công. Không sửa binary thật hoặc dùng fixture thay cho production. Không trực tiếp chạyCtrl+C/live tunnel/retry Cloudflare; chưa cóURL công khai mới và không hứa429 đã hết. Không npm build/unit/E2E vì chỉ script/docs, không app. Không migrate/deploy/commit/push.

### Release · Tạo Admin đầu tiên theo yêu cầu · 13-12-2026
Người dùng yêu cầu tạo Admin cho release. Preflight DB chỉ1 USER, không Admin/email admin@localhost.test. Tạo backup custom-format riêng trước bootstrap (đường dẫn trong backups/release-admin-created.json, Git ignored). Dùng CLI scripts/bootstrap-admin.ts có advisory lock/không promote USER/không overwrite account, chạy qua service migrate image hiện tại với ADMIN_EMAIL/ADMIN_PASSWORD truyền qua environment, không command args chứa secret. Tài khoản mới admin@localhost.test, ADMIN active; không tạo đội hoặc đổi tài khoản HLV.

Mật khẩu mạnh ngẫu nhiên32 ký tự được tạo và lưu ADMIN_PASSWORD trong .env.release đã Git ignore; ADMIN_EMAIL cùng file. Không in mật khẩu/hash/cookie hoặc sửa RELEASE_ADMIN_PASSWORD của PostgreSQL, không đổi DEMO credentials. Helper vận hành ở backups/bootstrap-release-admin.mjs được ignore; receipt chỉ email/backup/hash đối chiếu, không plaintext secret.

Kiểm tra thực trên loopback4180: POST auth/login200; GET auth/session200 xác nhận ADMIN active; GET accounts200; GET /coach/accounts200 có tiêu đề Quản lý tài khoản; POST logout200 thu hồi phiên kiểm tra. Hash toàn bộ row USER trước/sau bootstrap khớp; DB sau cùng USER1/ADMIN1, email Admin đúng. git check-ignore và git diff --check đạt. Không chạy suite test trên dữ liệu thật; đây là smoke vận hành và kiểm tra account mới được cho phép rõ ràng. Không migrate/seed/reset/rebuild/deploy/tunnel/public trong lượt tạo tài khoản, không commit/push.


### FLEX-SYNERGY · Ma trận Linh hoạt và nhóm 2–5 người · 14-12-2026
Theo yêu cầu mới, thêm hai tab Ma trận Đơn/đôi và Ma trận Linh hoạt. Hai nhóm là đồng đội cùng bên, không trùng người; tổng 2–5 người, mọi cách chia hợp lệ, vai trò phải khai báo và không trùng. Giữ nguyên ma trận/generator Solo420. Kế hoạch và acceptance tại plans/FLEX-SYNERGY.md; quyết định D122, công thức A04-F. Không mở milestone khác.

Triển khai engine thuần/config version flex-synergy-1.0.0, context/API/service riêng queue440, intersection tối đa 20 trận/người, source/patch/asOf rõ. Observed dựa kết quả và credit kill/objective chéo hai nhóm; prediction dùng profile440, không lấy cache Solo. Null khác 0, thiếu bằng chứng không tự cho điểm trung lập; hiển thị mẫu/coverage/confidence/version, không xác suất thắng hoặc suy ra party. UI chọn vai trò, kiểu nhóm, bảng tổ hợp có cuộn riêng và chi tiết bằng chứng/đóng góp. Tab chỉ tải nhánh tương ứng, giữ filter/preparation. Cách dùng tại docs/TOURNAMENT-WORKFLOW.md.

Quyền truy cập kiểm tra team và actor thực tế khi có preparation; public team không cho phép đọc preparation riêng của HLV khác. Đội >6 phải dùng sáu người đăng ký giải, kiểm tra ID/vai trò với snapshot; lệch đăng ký hoặc legacy báo rõ. Không ghi cache pair cũ hoặc thay confirmed snapshots. Không migration/schema mới.

Bằng chứng thực thi:
- npm run test: 85/85, 17 files, 3.55s; gồm 6 engine tests và guard legacy-service. Có oracle enumeration độc lập, các kiểu nhóm 2–5, symmetry, điểm số đã tính trước, overlap/role/opposing/future/cap20/null/recency.
- npm run test:integration: 77/77, 15 files, 72.86s trên DB test riêng. Sau extract config chạy lại Flex + lineup: 6/6, 10.13s. Xác minh queue/source/patch, roster đăng ký, IDOR và cache/snapshot không đổi.
- npm run test:e2e: 21/21, 1.8 phút trên build trước bổ sung thông báo registration drift/legacy. Sau bổ sung thông báo, build lại và chạy riêng Flex E2E: 1/1, 9.8s; API auth/private prep/unknown IDs, empty data, filter/tab/group/role/mobile, roster drift và DB từ chối tạo preparation thiếu giải đều đạt. Không tuyên bố chạy lại toàn bộ 21 ca sau chỉnh sửa cuối.
- npm run build và npm run typecheck đạt trên bản cuối; lint đạt; git diff --check đạt. Đã xem screenshot desktop/mobile; bảng cuộn riêng không đẩy phần bằng chứng quá xa.
- Các lần thất bại được sửa: orderBy id trên composite key đổi đúng các cột khóa; selector alert scoped main để tránh Next announcer. DB trigger từ chối tạo legacy mới là đúng: giữ trigger, E2E kiểm tra từ chối; unit mock kiểm tra đọc bản legacy đã tồn tại. Không tắt validation/test.

Trạng thái: VERIFIED cục bộ cho phạm vi Flex mới. M11/R01 và các blocker đã ghi trước giữ nguyên trạng thái; không dùng gate này để đóng milestone khác. Chưa chạy Riot live smoke, chưa xác minh dữ liệu tài khoản thật cho công thức mới; fixtures đều DEMO. Không reset/seed DB thật, migrate, rebuild release4180, deploy/public tunnel, commit/push. Công thức provisional có bias theo kích thước nhóm; chỉ so cùng kiểu nhóm. Flex chỉ hỗ trợ phân tích, generator/chốt đội hình vẫn dùng luồng Solo hiện tại. Dừng tại phạm vi này.


### FLEX-UI · Hàng chờ cầu thủ và năm ô lane · 14-12-2026
Theo yêu cầu tiếp theo, thay chọn vai trò/kiểu nhóm bằng hàng cầu thủ ngang và năm vị trí TOP/JUNGLE/MID/ADC/SUPPORT trong tab Flex. Bấm cầu thủ tự điền primaryRole còn trống, rồi eligibleRoles còn trống theo thứ tự cấu hình. Không còn vị trí phù hợp hoặc đủ5 thì disable người chưa chọn, giữ người đã chọn có thể bỏ bằng card hàng chờ/ô lane; hỗ trợ Enter. Không tự di chuyển người khác, không suy eligibility từ lịch sử. Từ2 người, tự phân tích các phân hoạch hai nhóm của đúng danh sách đang chọn; đủ5 có15 tổ hợp không trùng. Bảng có cột kiểu nhóm và gom theo kiểu chia trước điểm, không so điểm khác kích thước. Đội hình chọn ở đây chỉ phục vụ phân tích, không ghi DB/chốt lineup.

Files chính: flex-matrix.tsx, lineups.css, tests/e2e/flex-synergy.spec.ts. Kế hoạch FLEX-SYNERGY bổ sung acceptance; D123 ghi cách xử lý role collision và fallback; TOURNAMENT-WORKFLOW cập nhật thao tác. Giữ các thay đổi trước trong working tree.

Bằng chứng mới: npm run lint PASS; npm run typecheck PASS (chạy lại trên bản cuối); npm run test -- tests/unit/flex-synergy.test.ts đạt6/6; npm run build PASS, build lại sau chỉnh width ô lane cũng PASS. npm run test:e2e -- tests/e2e/flex-synergy.spec.ts đạt1/1 (11.4s, test7.6s) trên build cuối: empty selection, chọn/bỏ bằng bàn phím, ưu tiên primary, fallback secondary, trùng vai trò bị khóa, đủ5 khóa dự bị, bỏ ô mở khóa/thay người,15 tổ hợp cho5 người, không dropdown kiểu nhóm; giữ tests source/queue/private prep/roster drift/Solo/mobile. Đã xem ảnh desktop/mobile, kiểm tra không tràn trang. git diff --check PASS.

Không chạy lại toàn bộ integration/E2E hoặc Riot live trong lượt UI này vì backend/engine/schema/quyền không đổi; test browser dùng DB test và DEMO fixtures riêng, không phải kiểm chứng dữ liệu Riot thật. Không migrate/reset DB thật, rebuild Docker release4180, deploy/public, commit/push. VERIFIED cục bộ; dừng tại UX chọn đội hình Flex.


### FLEX-UI-POPUP · Chọn theo lane và nút phân tích · 14-12-2026
Yêu cầu mới thay hàng chờ ngoài màn: chỉ5 lane có icon từ assets positions hiện hữu. Mỗi lane mở popup lọc eligibleRoles, avatar/cấp độ và Game name#tag từ snapshot đã lưu; tối đa5 người/trang, ‹/› disable đúng đầu/cuối. Người đã chọn ở lane khác bị khóa; có thể thay trong lane hoặc bỏ chọn. Nút Phân tích tổ hợp chỉ enable từ2 lane, chỉ tính khi bấm; mọi thay/bỏ người xóa kết quả cũ. Không auto-fill hoặc tự chuyển người. Popup dùng CreationDialog chung, hỗ trợ Escape/focus/scroll lock; mobile cuộn danh sách trong popup, không tràn trang.

Files: flex-matrix.tsx, lane-picker.tsx, lineups.css; flex-types.ts thêm identity optional, FlexSynergyService đọc gameName/tagLine/icon/level của chính roster owner-scoped đã xác minh. Không trả PUUID/mastery/raw profile, không gọi Riot mới. Account JSON thiếu/sai trả null; avatar có fallback, cấp không giả0. Kế hoạch FLEX-SYNERGY, kiến trúc và hướng dẫn workflow đã cập nhật; D124 thay D123. Giữ nguyên các thay đổi trước của người dùng.

Bằng chứng thực thi bản mới:
- npm run lint PASS (chạy lại sau cập nhật test); npm run typecheck PASS; npm run build PASS.
- npm run test: 85/85,17files,5.38s.
- npm run test:integration -- tests/integration/flex-synergy.test.ts: 2/2,5.87s; test DB esports_coach_test riêng,16 migrations không pending. Giữ kiểm tra source/queue/cap20/IDOR/registration/snapshot/cache, thêm metadata missing/legacy JSON trả null.
- npm run test:e2e -- tests/e2e/flex-synergy.spec.ts: 1/1,17.2s (test10.8s). Kiểm tra5 icon,0/1 lane disable và2 enable, không có kết quả trước khi bấm, đổi người ẩn kết quả, role filter/duplicate block,6 ứng viên chia5+1, nút đầu/cuối, avatar cấp734 và M05 An#DEMO fixture, chọn đóng popup/Escape/thay người,15 tổ hợp khi đủ5, Solo/source/private prep/roster drift và mobile.
- Đã xem screenshot popup desktop/mobile (flex-picker-desktop.png, flex-picker-mobile.png), không page overflow; git diff --check PASS.

VERIFIED cục bộ cho UI mới; không chạy lại full integration/full E2E hoặc live Riot, không coi fixture là live validation. Không migration/schema mới, không sửa DB thật/reset, không rebuild Docker release4180/deploy/public/commit/push. M11/R01 và các gate chưa đạt trước đó giữ nguyên trạng thái. Dừng tại chọn lane/popup/phân tích chủ động.


### RIOT-ID-INPUT · Gộp trường tạo hồ sơ · 14-12-2026
Thay Game name/Tag line bằng một input Riot ID placeholder name#tag ở shared PlayerFields: áp dụng popup Tạo hồ sơ và Thêm thành viên mới. Màn sửa dùng cùng định danh combined disabled, chỉ tên hiển thị được sửa. Frontend gửi riotId; playerCreateInput/memberCreateInput strict kiểm tra đúng một #, trim từng phần, nonempty/Unicode/internal spaces, giới hạn gameName64/tagLine32 và NUL; transform về gameName/tagLine trước xác minh/lưu. Giữ legacy payload tách trường cho caller cũ, chặn trộn hai dạng và snapshots từ client. Không đổi ownership/role/PUUID verification hoặc semantics DB/response. D125 và ARCHITECTURE/workflow cập nhật; kế hoạch plans/RIOT-ID-INPUT.md.

Files: forms.tsx, teams/contracts.ts, hai POST route player/roster, lỗi hướng dẫn verified.ts; tests/unit/riot-id.test.ts, integration/player-registration.test.ts, e2e/roster.spec.ts. Không schema/migration hoặc rewrite dữ liệu cũ.

Bằng chứng:
- npm run typecheck PASS, npm run lint PASS; npm run build PASS.
- Lần npm run test đầu chạy cùng build/lint/integration:87 pass/1 fail vì auth.test.ts salts password timeout5000ms (5.661s). Không đổi timeout, hash logic hoặc test. Sau build hoàn tất, chạy lại riêng npm run test:88/88,18files,3.59s PASS.
- npm run test:integration -- tests/integration/player-registration.test.ts tests/integration/roster.test.ts:18/18,9.49s, DB test riêng16 migrations không pending. Mock Riot fixtures xác minh handler tách Unicode name/tag trước gọi API, invalid input không gọi network, avatar/level/hai rank lưu đúng, nested roster và client-snapshot rejection; giữ checks transaction/ownership.
- npm run test:e2e -- tests/e2e/roster.spec.ts:5/5,20.8s. Hai popup dùng Riot ID, không còn hai label cũ, patternMismatch thiếu#, outgoing nested payload đúng, valid input vẫn chặn nếu thiếu key, không tạo dữ liệu một phần; disabled edit và tên hiển thị/roster/role/history/mobile giữ đúng.
- git diff --check PASS.

VERIFIED cục bộ. Không live Riot smoke/full integration/full E2E trong lượt này; mock/fixture không chứng minh key thật. Không DB thật/reset/migrate/rebuild Docker release4180/deploy/public/commit/push. Các trạng thái milestone/gate cũ giữ nguyên, dừng tại form và contract Riot ID.


### SYNC-AUTO-RESUME · Giữ loading và tiếp tục checkpoint · 14-12-2026
Theo yêu cầu, SyncPanel không dừng ở PAUSED/RATE_WAIT mà giữ busy, hiển thị đếm ngược và tự chạy tiếp cùng job. Chờ ít nhất10s hoặc retryAt/Retry-After dài hơn (kể cả HTTP429 body không phải JSON). ContinueSync đọc lại job sau response bị mất/409 JOB_NOT_READY/LEASE_LOST hoặc worker đang giữ lease; không tạo job mới khi đã biết job ID, không gọi manual retry để reset attempts. Timer/request hủy khi rời màn hoặc đổi queue; chỉ bấm lại nếu lỗi terminal hoặc vượt budget transport. Refresh profiles retry riêng, không bắt nhập lại trận.

Backend giữ checkpoint/claim/fencing/idempotency hiện có; đổi RATE_WAIT và RIOT_429 thành pacing không tiêu failure budget, known network/5xx chờ tối thiểu10s và vẫn FAILED sau4 lỗi liên tiếp. Credential/identity/invalid-data/checkpoint faults không tự retry. Không đổi regional routing/quota gate/ownership/schema; tài liệu Riot chính thức xác nhận phải chờ đủ Retry-After, tham chiếu D126. File chính continuation.ts, sync-panel.tsx, sync/service.ts; kế hoạch SYNC-AUTO-RESUME, ARCHITECTURE/workflow/DECISIONS đã cập nhật.

Bằng chứng bản mới:
- npm run lint PASS; npm run typecheck PASS; npm run build PASS (build lại sau thêm xử lý Retry-After trên body không JSON cũng PASS).
- npm run test:93/93,19files,3.55s.5 ca continuation dùng clock/wait giả: pause/min10/long30, same job/read recovery/lease conflict, transport bounds/fatal auth, terminal attempts và cancellation; giữ88 ca trước.
- npm run test:integration -- tests/integration/sync.test.ts tests/integration/release.test.ts:13/13,9.40s. DB test riêng16 migration không pending; cursor sau lỗi giữ nguyên, resume không nhập lại trận đã commit,429 pacing5 lần không FAILED, tối thiểu10/RetryAfter30,5xx không hint vẫn PAUSED, network budget4/credential terminal, quota shared host/fencing/concurrency và worker không chạy trước hạn.
- npm run test:e2e -- tests/e2e/sync-resume.spec.ts tests/e2e/sync.spec.ts:2/2,12.7s trên build cuối. Browser routes/clock fixtures xác minh loading không alert,30s không chạy ở10s, HTTP429 non-JSON vẫn chờ30, network loss đọc checkpoint không tạo job mới, profile refresh, đổi queue hủy bộ chờ; existing real HTTP/DB test giữ isolation, fatal missing-key, queue separation, empty resume và history.
- E2E lần đầu đã pass2/2 nhưng RSC navigation còn chạy khi cleanup xóa fixture gây server404; sửa test chờ màn Flex render xong trước cleanup, lượt cuối không còn log đó. Không thay auth guard.
- Đã xem screenshot sync-waiting.png, có tiến độ và đếm ngược, button disabled khi busy; git diff --check PASS.

VERIFIED cục bộ trong phạm vi auto-resume. Không live Riot hoặc full integration/full E2E trong lượt này; browser retry path mocked/offline, không coi là live quota validation. Không migrate/reset DB thật, Docker release4180 rebuild/deploy/public/commit/push. Server retry budget vẫn chặn lỗi tạm thời kéo dài; rate pacing tiếp tục chờ theo Riot, không spam request. Rời màn dừng theo dõi browser, worker release nếu đang chạy vẫn theo checkpoint. Các milestone/blocker trước giữ nguyên, dừng tại UX đồng bộ.


### FLEX-SHARED-MATCHES · Phân tích trực tiếp2–5 cầu thủ · 14-12-2026
Theo yêu cầu thay cách phân tích cũ và đính chính3 chỉ là ví dụ, báo cáo Flex dùng đúng toàn bộ2/3/4/5 người đã chọn. Bỏ bảng chia A/B/1+2 và điểm observed/predicted/combined; không dùng style profiles hoặc ghép các trận cá nhân thành bằng chứng cả nhóm. Giữ popup5 lane/min2 Phân tích tổ hợp/đổi người xóa kết quả. Default tính mọi lane lịch sử, kể cả UNKNOWN, nếu đủ cùng bên; checkbox exact-role để lọc khi cần.

Engine thuần sharedMatchReport version flex-shared-1.0.0 thống kê kết quả đã biết/chưa biết, thời lượng, K/D/A trung bình/KDA gộp, KP/DPM/GPM/CSM/VSPM/damage share từng người, DPM/GPM cả nhóm; mỗi metric có số trận nguồn. Timeline báo số sự kiện có ít nhất1/2/toàn bộ thành viên được credit và tổng sự kiện usable, coverage timeline riêng. Mẫu số cần đủ5 đồng đội có dữ liệu; null khác0, không prior/ước lượng hoặc xác suất thắng. Danh sách trận hiển thị actual role và K/D/A. Không có trận chung thì hướng dẫn sync/filter rõ.

Service giữ actor/owner/private preparation/registration guards, đọc stats/championId/timeline availability từ raw shared matches; bỏ tính profile/style ở Flex. Shared loader chỉ nới roleUNKNOWN cho440, Solo420 giữ filter cũ. Cửa sổ vẫn là giao tối đa20 trận hợp lệ gần nhất/người dưới source/queue440/patch/asOf và tối đa20 trận chung. Trận đủ người phía đối thủ không được tính. Không sửa cache/Solo generator/confirmed snapshots/schema. Engine nhóm cũ chỉ giữ tương thích và test lịch sử, không dùng cho Flex UI mới.

Files chính: engines/lineup/shared-report.ts, flex-types.ts; modules/lineups/evidence.ts, flex.ts; flex-matrix.tsx, shared-report.tsx, lineups.css. Test mới shared-report.test.ts; integration/E2E Flex cập nhật theo hành vi mới, giữ gates ownership/cache/registration/Solo. PROJECT_SPEC/ARCHITECTURE/ALGORITHMS A04-G/DECISIONS D127/workflow/plan FLEX-SHARED-MATCHES cập nhật.

Bằng chứng:
- npm run lint PASS; npm run typecheck PASS; npm run build PASS (build cuối sau chỉnh metric cards/table/duration cũng PASS).
- npm run test:99/99,20files,4.76s.6 ca engine mới bao phủ tập2/3/4/5, numeric oracle KDA5/DPM600/groupDPM1800/KP50%, timeline2+/all, role optional, opposing/missing/duplicates/future/short/cap20, null/0/missing timeline/unknown result và invalid selections.
- npm run test:integration -- tests/integration/flex-synergy.test.ts tests/integration/lineup.test.ts:6/6,11.08s. DB test riêng16 migrations không pending. Đọc parsed stats và raw IDs,2–5 đều tính cùng match set; roleNULL cả trong DB vẫn thuộc mẫu mặc định và bị exact-role loại; max20, source/patch/owner/private prep/registered6/drift, cache và confirmed row giữ nguyên.
- npm run test:e2e -- tests/e2e/flex-synergy.spec.ts:1/1,15.5s (test11.4s) trên build cuối. Chọn lần lượt2/3/4/5 và analyze có báo cáo đúng kích thước, không A/B/style labels, không kết quả trước bấm, empty RIOT/shared set rõ, raw metrics table/sample, exact-role toggle xóa kết quả/chạy lại, swap/identity popup pagination/mobile, Solo và private prep guards.
- Đã xem screenshot desktop/mobile của báo cáo mới; cards align stretch, bảng chỉ số cuộn riêng không tràn trang. git diff --check PASS.

VERIFIED cục bộ; không live Riot hoặc full integration/full E2E trong lượt này, fixtures DEMO không phải bằng chứng dữ liệu thi đấu thật. Nếu lịch sử20/người không giao nhau thì không có trận chung để tính, không tự thêm điểm bù. Không migrate/reset DB thật, Docker release4180 rebuild/deploy/public/commit/push. Các milestone/gate cũ giữ nguyên, dừng tại báo cáo trận chung.


### FLEX-LINEUP-PRIMARY · Flex làm cơ sở chính chốt đội hình · 14-12-2026
Hoàn tất theo yêu cầu và lượt tiếp tục: hồ sơ mới/chưa chốt mở tab Flex ở đầu, bước Chọn đội hình trỏ Phân tích Flex và chọn đội hình. Chọn2–4 chỉ phân tích; đủ5 lane và bấm phân tích mở Xác nhận đội hình Flex, người thứ6 đăng ký tự làm dự bị. Solo/Duo giữ làm tham khảo/phương án phụ khi HLV ưu tiên bộ đôi, không bắt sinh Solo trước Flex. Hồ sơ420 đã chốt trước đây mở đúng tab lịch sử nếu không chỉ rõ matrix; không thay snapshot cũ.

Endpoint mới POST /preparations/:id/lineups/flex/confirm kiểm tra actor/private prep qua resource-session, strict5 unique IDs/roles, eligibleRoles và registration membership, expectedRevision, cutoff không future; server recompute report tại asOf đã xem và so SHA256 schema-normalized evidence để ngăn chốt dữ liệu khác bản phân tích. Team-before-prep locks, RepeatableRead, atomic option/six members/context/confirmation; cùng request replay trả bản đã lưu, hai lựa chọn khác nhau không cùng thắng. Không còn trận chung cả5 thì chặn chốt mặc định; chỉ HLV tick và ghi lý do10–500 ký tự mới tiếp tục; không dùng Solo/prior làm điểm bù. NUL reason bị từ chối.

Snapshot queue440/basisFLEX/version lineup-flex-1.0.0 giữ raw report/source/patch/asOf/sáu membership/roster và note, điểm option aggregate null/coverage0, pair list rỗng, confidence thiếu mẫu INSUFFICIENT. Fresh440 role profiles hỗ trợ chiến thuật/bể tướng, không thay cơ sở trận chung hoặc ghi cache pair420. Bản đã chốt đọc từ snapshot kể cả khi raw stats/roster đổi. Tactics/Draft/Series/Final dùng cùng5 người+dự bị; queue/report/note đi theo chiến thuật và bản cuối, nhãn đội nhà Flex đúng; khuynh hướng Solo của đối thủ ghi riêng. Không migration/schema DB mới, tận dụng JSONB tương thích và trigger bất biến hiện có.

Files chính: lineup types/shared-snapshot, evidence-digest, lineups contracts/service/flex transaction reader và route confirm mới; tactical types/evaluate/layers, draft advice queue và series parse; lineups page/FlexMatrix và preparation page. Test mới unit/flex-confirmation, integration/flex-confirmation, E2E/flex-lineup-primary và fixture input helper; giữ regression Solo/scouting/navigation. PROJECT_SPEC/ARCHITECTURE/ALGORITHMS A05-F/DECISIONS D128/workflow và plan FLEX-LINEUP-PRIMARY đã cập nhật.

Bằng chứng thực chạy:
- npm run lint PASS; npm run typecheck PASS trên bản cuối; npm run build PASS trên bản cuối.
- npm run test:103/103,21files,4.11s cuối; schema legacy420/Flex440, no fake score/coverage/missingconfidence,5-role validation, mixed payload, NUL và stable digest sau JSONB key order.
- npm run test:integration:84/84,16files,55.75s trên bản cuối. Test DB riêng16 migration không pending;5 ca Flex-confirmation gồm IDOR/revision/foreign player/digest/cutoff/drift/no-data reason/atomic6/concurrency/idempotence/immutable snapshot/no cache pollution, Flex→tactics→Standard draft→final và Fearless series. Các integration cũ đầy đủ cũng đạt.
- npm run test:e2e:23/23,1.1 phút trên build cuối. Primary Flex default/min5 confirm/reopen frozen after stats+roster change, zero-data explicit note, unauthorized nested prep, Solo secondary unchanged, scouting/tactics links/legacy420 parent navigation, mobile no overflow và toàn bộ suite auth/roster/sync/draft/series/tournament đạt.
- Đã xem ảnh flex-confirmed-desktop.png của bản cuối; ảnh mobile được E2E tạo và kiểm tra không tràn ngang. git diff --check PASS.

Lỗi đã phát hiện/sửa có bằng chứng: integration đầu3/5 do Zod không cho .pick trên refined confirmation trong Series; đổi sang full parse, không bỏ validation. E2E targeted đầu2/3 do thao tác chọn filter trước khi tab Solo load xong; thêm chờ ma trận đúng (không đổi timeout). Full E2E đầu21/23 phát hiện thiếu navigation ở Flex và label step mới: thêm scouting/tactics links, preserve reopen legacy420, sửa selector nhãn đúng; full suite sau đó23/23 và chạy lại23/23 trên build cuối sau siết no-data schema. pg adapter có DeprecationWarning client.query khi chạy tests transaction, không phải test failure; không cài/sửa dependency hoặc tắt cảnh báo.

VERIFIED cục bộ cho Flex primary. Không real Riot smoke/hosted CI/migrate/reset DB thật/rebuild Docker release4180/deploy/public/commit/push. Fixture DEMO không phải kiểm chứng trận Riot thật; cửa sổ20 có thể không có trận chung đủ5 nên cần quyết định HLV có ghi lý do. Giữ milestone/blocker cũ, dừng tại phạm vi chuyển cơ sở chọn đội hình sang Flex.
