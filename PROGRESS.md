# Implementation progress

Trạng thái ban đầu ngày 06-12-2026: nhánh `main` chưa có commit. Repo có bộ đặc tả, 12 kế hoạch milestone và 10 skill. Toàn bộ tài liệu ban đầu là file untracked. Chưa có ứng dụng, manifest hoặc lockfile.

| ID | Status | Evidence / blockers |
|---|---|---|
| M00 | VERIFIED | Dev và production build chạy được. 4 unit, 2 integration, 1 E2E đạt. Migration chạy trên PostgreSQL 16.16 mới. Kết quả chi tiết ở nhật ký bên dưới. |
| M01 | NOT_STARTED | — |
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
M01 — Authentication and data foundation đủ điều kiện bắt đầu khi được giao. Trạng thái hiện tại là `NOT_STARTED`.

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
