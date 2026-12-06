# Esports Coach Platform

Nền tảng hỗ trợ huấn luyện viên chuẩn bị trước trận cho Liên Minh Huyền Thoại PC. Ở M00, trang chủ hiển thị bằng tiếng Việt và `GET /api/v1/health` kiểm tra kết nối PostgreSQL qua Prisma.

## Chạy trên máy phát triển

Cần Node.js 22.23.5 (xem `.nvmrc`), npm 10.9.9 và Docker Engine có Compose. Chạy các lệnh sau từ thư mục gốc.

```sh
npm ci
npm run env:init
docker compose up -d --wait db
npm run db:migrate
npm run dev
```

Mở [trang chủ](http://127.0.0.1:3000). Liên kết trên trang mở kết quả kiểm tra DB. Khi truy vấn thành công, API trả HTTP 200 và `{"status":"ready"}`. Khi kết nối lỗi, API trả HTTP 503, mã `DATABASE_UNAVAILABLE` và `requestId`. Trang chủ vẫn mở được khi DB tạm dừng.

`env:init` lấy mẫu từ `.env.example`, sinh hai mật khẩu riêng bằng bộ sinh số ngẫu nhiên và chỉ tạo `.env` nếu file chưa tồn tại. Giữ lại `.env` khi dùng lại volume phát triển. PostgreSQL dùng mật khẩu tại thời điểm khởi tạo volume. Prisma CLI và Next.js đọc `DATABASE_URL` trên máy chủ. Nếu shell đã đặt biến này cho dự án khác, bỏ biến đó khỏi phiên shell trước khi chạy migration.

| Dịch vụ | Kết nối trên máy | Lưu dữ liệu |
|---|---|---|
| `db` | `127.0.0.1:55432/esports_coach`, user `coach` | Volume `dev-data` |
| `db-test` (profile `test`) | `127.0.0.1:55433/esports_coach_test`, user `coach_test` | `tmpfs`, dữ liệu hết hiệu lực khi container dừng |

`npm run db:status` hiển thị trạng thái migration. Migration đầu tiên thiết lập schema `public` và Prisma ghi lịch sử vào `_prisma_migrations`. Nếu thay đổi schema trong các milestone sau, chạy `npm run db:generate` để cập nhật client. Dừng dịch vụ bằng `docker compose --profile test down` để giữ volume phát triển.

## Kiểm tra

```sh
npm ci
npm run env:init
npm run lint
npm run typecheck
npm test
docker compose --profile test up -d --wait db-test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest kiểm tra HTTP 200/503 và cách tạo URL kiểm thử. Lệnh integration áp dụng migration vào DB test trước khi xác minh tên DB, tài khoản, phiên bản PostgreSQL và lịch sử migration. Playwright khởi động bản build trên `127.0.0.1:4173`, mở trang chủ bằng Chromium và theo liên kết kiểm tra kết nối. Hai bộ test dùng tài khoản và địa chỉ DB test cố định. Hãy để cổng 4173 trống khi chạy E2E.

Workflow [Foundation checks](.github/workflows/ci.yml) chạy các bước này trên Ubuntu với PostgreSQL cục bộ và quyền đọc repository.

## Phiên bản

| Thành phần | Phiên bản |
|---|---|
| Node.js / npm | 22.23.5 / 10.9.9 |
| Next.js App Router / React | 16.5.0 / 19.3.1 |
| TypeScript / ESLint | 5.9.3 (strict) / 9.39.5 |
| Tailwind CSS / PostCSS | 4.3.5 / 8.5.34 |
| PostgreSQL / Prisma ORM | 16.16 (Alpine) / 7.10.1 |
| Vitest / Vite / Playwright | 5.1.2 / 7.3.8 / 1.65.2 |

Các phiên bản npm trực tiếp nằm trong `package.json`. Dùng `npm ci` để cài đúng cây phụ thuộc trong `package-lock.json`. Xem [tiến độ](PROGRESS.md), [quyết định kỹ thuật](docs/DECISIONS.md) và [đặc tả V1.1](docs/PROJECT_SPEC.md).
