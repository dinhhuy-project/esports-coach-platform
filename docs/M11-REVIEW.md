# M11 — Review và bằng chứng · 13-12-2026

Phạm vi: diff từ 6e9fce1, prerequisites M00–M10 VERIFIED. Kiểm tra theo AGENTS, ba skill milestone/quality-gate/release; chỉ LoL PC và chuẩn bị trước trận. Không thay schema/domain đã nghiệm thu.

## Findings theo mức độ

Không còn P0/P1 đã xác minh trong phạm vi review này; đây không phải chứng nhận an toàn toàn hệ thống.

| Mức | Vị trí | Tái hiện / kết quả / sửa |
|---|---|---|
| P2, đã sửa | compose.release.yaml:13 | Worker/seed CLI Jiti nạp server-only/index.js và không khởi động. Chạy release:up/seed trên Linux container tái hiện; alias sang export react-server chính thức cho CLI, không thay marker Next. Worker healthy/idle không key, seed chạy hai lần đạt. |
| P2, đã sửa | deploy/init-db.sh:5 | Cấu hình thử đầu dùng app làm bootstrap superuser rồi demote: PostgreSQL từ chối demote bootstrap user, DB init lỗi. Tách postgres bootstrap và coach_release thường; volume thử lỗi giữ nguyên, volume mới release-data-v1 migrate 11/11, role flags f/f/f. |
| P2, đã sửa | vitest.config.ts:16 | Integration mặc định bốn worker timeout foundation.test.ts:46 ở 5 giây (58/59), lặp lại khi không còn build. Một worker đạt 59/59; đặt mặc định một worker để giới hạn hash/fixture load trên PostgreSQL chung. Giữ nguyên Promise.all/giao dịch cạnh tranh, assertions và timeout test cũ. |
| P3, đã sửa | eslint.config.mjs:8 | lint toàn repo bắt bốn unused-vars trong cache Git-ignored .github/modernize/.runtime. Chỉ exclude cache công cụ; không sửa hook ngoài diff hay bỏ source/tests. Full lint đạt. |
| P3, đã sửa | next.config.ts:8 | Thêm nosniff, DENY framing, referrer cùng origin và permissions policy; E2E foundation kiểm tra regression. Không tuyên bố CSP/TLS đã audit. |

Lỗi trong chính công cụ smoke cũng đã sửa: đọc Fearless locks tại series.locks, thay vì root locks; trước sửa server trả đúng FEARLESS_LOCK. Một lỗi newline trong script verify-restore bị lint bắt, đã sửa trước nghiệm thu. Lệnh kiểm chứng sau restart từng thất bại do PowerShell pipe làm hỏng chuỗi tiếng Việt, chạy lại với codepoint Unicode xác nhận bản cuối HTTP 200; không sửa app để né lỗi công cụ.

## Ma trận review

- Ownership/nested IDs/Origin/session: integration foundation, lineup, scouting, tactics, draft, series cùng E2E auth kiểm tra owner khác, input sai, phiên hết hạn. Worker nhận owner từ job DB, không tạo endpoint công khai; seed không có HTTP bypass Riot.
- Domain/concurrency: sáu roster/năm unique starter/vai trò, lock và revision conflict, draft legality/role assignment/Fearless từ actual history, snapshot bất biến được kiểm tra bằng các suite hiện có. Scheduler test mới dùng barrier để ép tranh chấp claim, phục hồi lease hết hạn, không chạy sớm PAUSED, không tự retry FAILED.
- Rate/missing data: sync integration kiểm tra shared DB gate, Retry-After, timeout hữu hạn, fencing và missing timeline; analytics suite kiểm tra null/coverage/queue/source. Worker dùng lại service, không gọi live assistance.
- Injection/secrets: không thêm HTTP input hoặc SQL interpolation cho dữ liệu người dùng. verify-restore chỉ dùng tên bảng được regex kiểm tra; pg_dump/restore gọi argv shell=false. .env* và backups không vào Git/image; runtime uid 1000, không có .env/.env.release trong image. Quyền Docker có thể đọc env; Windows mode 0600 không thay thế ACL.
- Deployment: app chỉ 127.0.0.1:4180, DB/recovery không publish port; migrate deploy trước app/worker, health và restart được kiểm chứng. Restore so cả 24 bảng, gồm 10 tactical revisions, 6 draft plans, 80 actions; lần thứ hai từ chối DB đích không rỗng.
- Accessibility: E2E hiện có bao phủ keyboard, focus/tooltips, tabs, mobile không tràn và PDF; không phải audit WCAG đầy đủ.
- Performance: bounded sync hai trận/batch, tối đa 720 đội hình được suite hiện có kiểm tra. Smoke Docker local hoàn tất đủ workflow; chưa đo p95/load/concurrent-user SLA hay bộ dữ liệu lớn.

## Chưa thực hiện / giới hạn

- Không chạy GitHub Actions cho diff này; không tuyên bố CI remote pass.
- Không public deploy, DNS/certificate/TLS/proxy thực, không xác nhận production policy/key approval. Chỉ có Caddyfile.example domain .invalid và runbook, chờ quyền/phương án hạ tầng.
- Riot smoke mới 1/1 chỉ xác minh Account/Summoner/League cho tài khoản VN trên DB test; Match/Timeline live chưa chạy lại M11, evidence cũ M03/M04 không tính là lượt mới. Worker xử lý dữ liệu qua fixture; container không có Riot key.
- npm ci trong Docker báo 0 vulnerabilities; chưa có OS image scan, pentest, full WCAG hoặc load test.
- Trọng số là heuristic versioned chưa calibration độc lập; baseline DEMO không chứng minh chất lượng quyết định thực tế.
- Chưa tách role DB runtime/migration, chưa tự retry analytics lỗi, chưa cấu hình backup ngoài máy/retention/RPO/RTO. Image khoảng 1,89 GB, apt chưa ghim snapshot nên không bit-for-bit reproducible.
