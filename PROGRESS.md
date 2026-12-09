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
| M11 | NOT_STARTED | — |

## Next action
M10 đã nghiệm thu cục bộ trên nền M09 tại `4d8658b`. M11 là milestone tiếp theo và đang ở `NOT_STARTED`.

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
