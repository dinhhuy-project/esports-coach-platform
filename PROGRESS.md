# Implementation progress

Trạng thái ban đầu ngày 06-12-2026: nhánh `main` chưa có commit. Repo có bộ đặc tả, 12 kế hoạch milestone và 10 skill. Toàn bộ tài liệu ban đầu là file untracked. Chưa có ứng dụng, manifest hoặc lockfile.

| ID | Status | Evidence / blockers |
|---|---|---|
| M00 | VERIFIED | Dev và production build chạy được. 4 unit, 2 integration, 1 E2E đạt. Migration chạy trên PostgreSQL 16.16 mới. Kết quả chi tiết ở nhật ký bên dưới. |
| M01 | VERIFIED | PostgreSQL 16, migration mới và nâng từ M00, seed DEMO lặp, kiểm tra quyền với hai HLV. 12 unit, 8 integration, 5 E2E đạt trên máy phát triển. |
| M02 | VERIFIED | PostgreSQL 16 và HTTP xác nhận tranh chấp slot cuối, lưu lịch sử, sửa vai trò Flex, chặn roster thiếu người và kiểm tra owner. 15 unit, 11 integration, 9 E2E đạt. |
| M03 | NOT_STARTED | — |
| M04 | NOT_STARTED | — |
| M05 | NOT_STARTED | — |
| M06 | NOT_STARTED | — |
| M07 | NOT_STARTED | — |
| M08 | NOT_STARTED | — |
| M09 | NOT_STARTED | — |
| M10 | NOT_STARTED | — |
| M11 | NOT_STARTED | — |

## Next action
[M03 — Riot sync and champion catalog](plans/M03.md) đã đủ phụ thuộc M02, trạng thái `NOT_STARTED`. M04–M11 chờ các phụ thuộc theo [roadmap](ROADMAP.md).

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
