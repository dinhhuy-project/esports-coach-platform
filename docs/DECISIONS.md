# Decision log
Status: ACCEPTED means user explicitly selected; PROPOSED means implementation default, open to review; VERIFIED requires evidence. Record date, options, choice, rationale and consequences for future decisions.

| ID | Status | Decision |
|---|---|---|
| D01 | ACCEPTED | LoL PC only; no Wild Rift; no Post-Match Review. |
| D02 | ACCEPTED (carried from retained V1 scope) | Six home players; five starters and one bench; Flex roles; scouting; four-layer tactics; Standard/Fearless. |
| D03 | PROPOSED | Next.js modular monolith, Prisma/PostgreSQL 16; npm for new repo only. |
| D04 | PROPOSED | Simplified coach ownership; one account per player; 17 logical tables plus auth/checkpoint extensions if justified. |
| D05 | PROPOSED | Heuristic scoring version v1.1.0; thresholds require reference-data calibration; no ML. |
| D06 | PROPOSED | Local Docker development, private DB; production deployment topology pending user decision. |
| D07 | PROPOSED | Hard Fearless variant with both sides' confirmed actual picks; validate target ruleset. |
| D08 | PROPOSED | Vietnamese UI, English code, desktop-first, browser print for final plan. |
| D09 | PROPOSED | Default 50 recent Ranked Solo/Duo matches; exclude invalid/remakes; clearly expose sample filters. |
| D10 | PROPOSED | MVP sync bounded batches; durable checkpoints and worker/resume; no extra queue service unless justified. |

## M00 · 06-12-2026

| ID | Trạng thái | Lựa chọn, lý do và hệ quả |
|---|---|---|
| D11 | PROPOSED (mặc định triển khai M00) | Dùng npm cho repo mới. Ghim Node 22 LTS trong `.nvmrc`, phụ thuộc trực tiếp trong `package.json` và cây phụ thuộc trong lockfile. Chọn Prisma 7 ổn định. Giữ ESLint 9 vì các plugin React, import và JSX accessibility trong bộ cấu hình Next hiện khai báo tương thích đến major 9. Theo dõi khả năng nâng major của cả bộ. |
| D12 | PROPOSED (mặc định triển khai M00) | Chạy Next.js trên host để phát triển. Compose dùng image PostgreSQL 16 ghim digest, volume riêng cho dev và container tmpfs cho test. Cả hai cổng chỉ gắn vào loopback. Lệnh test dựng URL từ địa chỉ DB test cố định và mật khẩu riêng để tránh tác động vào DB của ứng dụng. |
| D13 | PROPOSED (mặc định triển khai M00) | Migration nền tạo schema `public` nếu cần. Các bảng nghiệp vụ bắt đầu ở M01. Trang chủ độc lập với DB. Endpoint readiness mở được trong môi trường local, dùng Prisma thực hiện `SELECT 1`, tắt cache và trả lỗi 503 đã lược bỏ thông tin kết nối. |
| D14 | PROPOSED (mặc định triển khai M00) | Ghim riêng phụ thuộc `effect` của `@prisma/config@7.10.1` lên 3.22.6 để xử lý cảnh báo GHSA-7589-6fvf-x4pw. Bỏ override khi phiên bản Prisma được chọn đã chứa bản vá. Kiểm tra lại bằng `npm audit`, generate, migrate và integration test khi cập nhật. |
| D15 | VERIFIED (M00 local) | Tắt `agentRules` và `experimental.agentUpgrade` trong Next.js để các lần chạy dev giữ nguyên file hướng dẫn mà repo đã có. Đã kiểm tra lại nội dung `AGENTS.md` theo từng byte. |
