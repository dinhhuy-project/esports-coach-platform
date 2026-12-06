# Implementation progress

Trạng thái ban đầu ngày 06-12-2026: nhánh `main` chưa có commit. Repo có bộ đặc tả, 12 kế hoạch milestone và 10 skill. Toàn bộ tài liệu ban đầu là file untracked. Chưa có ứng dụng, manifest hoặc lockfile.

| ID | Status | Evidence / blockers |
|---|---|---|
| M00 | VERIFIED | Dev và production build chạy được. 4 unit, 2 integration, 1 E2E đạt. Migration chạy trên PostgreSQL 16.16 mới. Kết quả chi tiết ở nhật ký bên dưới. |
| M01 | VERIFIED | PostgreSQL 16, migration mới và nâng từ M00, seed DEMO lặp, kiểm tra quyền với hai HLV. 12 unit, 8 integration, 5 E2E đạt trên máy phát triển. |
| M02 | NOT_STARTED | — |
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
M02 — Team roster and player management đã đủ phụ thuộc M01 và đang ở trạng thái `NOT_STARTED`. M03–M11 còn chờ các milestone theo [roadmap](ROADMAP.md).

Đề xuất thứ tự thực hiện khi mở [M02](plans/M02.md) trên nền dữ liệu hiện tại.

1. Định nghĩa hợp đồng tạo, sửa và lưu trữ membership trong module teams/players. Dùng owner từ session, xác thực cả team ID lẫn player ID, kiểm tra vai trò chính và danh sách vai trò có thể chơi. Viết test cho hai chủ sở hữu trước khi nối UI.
2. Cấp slot HOME trong transaction khóa dòng đội. Khi hai yêu cầu cùng tranh vị trí thứ sáu, một yêu cầu thành công và yêu cầu còn lại nhận 409. Khi rút cầu thủ, đặt `active_to` để giữ lịch sử và giải phóng slot.
3. Nối màn hình My Team và hồ sơ cầu thủ với API. Giữ được roster đang nhập dở, phân biệt đội nhà và đối thủ, hiển thị vai trò Flex và trạng thái chưa đủ sáu người cho bước tạo lineup sau này.
4. Chạy integration trên PostgreSQL test cho tranh chấp, trùng người, thay đổi role, bảo toàn lịch sử và truy cập khác chủ. Chạy E2E thêm/sửa/rút cầu thủ, tải lại trang rồi đối chiếu dữ liệu đã lưu.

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
