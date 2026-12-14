# Cửa sổ tối đa20 trận
Yêu cầu mới: mọi đồng bộ/phân tích/scouting/synergy/lineup/DEMO mới dùng tối đa20 trận. Không thay thang điểm, trọng số, half-life hay ngưỡng confidence.
Dùng config chung; API default/max20, pure engines/loaders cap20; cache cũ>20 tính lại từ dữ liệu gốc tại cutoff cũ khi đọc/làm đầu vào mới. Không cắt aggregate hoặc sửa snapshot đã chốt. Parser lịch sử vẫn đọc50 để giữ báo cáo/bản in cũ. Job cũ>20 dừng bằng fencing với WINDOW_CHANGED khi chạy/tạo lại, giữ checkpoint/dữ liệu; tạo job20 mới.
Nghiệm thu unit>20, integration cache/SQL/sync legacy, full E2E, lint/typecheck/build, fresh+upgrade migration; cập nhật docs/progress. Không public deploy/reset DB thật.
Trạng thái: VERIFIED cục bộ; không thay trạng thái nghiệm thu release/public của M11.

## Phạm vi và thứ tự thực hiện
1. Kiểm tra AGENTS, đặc tả, architecture, algorithms, decisions, roadmap/progress và skills; giữ toàn bộ thay đổi sẵn có.
2. Config chung20; API từ1 đến20/default20; UI sync cố định20. Riot transport chặn số trận lấy mới vượt20, không thay routing/rate-limit.
3. SQL/pure engines/player analytics/scouting/Flex/synergy/lineup/worker/DEMO cùng giới hạn. Cache legacy tính lại raw tại asOf cũ khi đọc; giữ override và snapshot chốt.
4. Thu hồi lease job cũ>20 với WINDOW_CHANGED; không xóa checkpoint/matches. Phương án/báo cáo chưa chốt>20 yêu cầu tạo lại. Parser và thao tác idempotent bản đã chốt giữ tương thích50.
5. Migration default20, thử fresh/upgrade trên DB test; backup/dev migrate không reset. Thay đổi chỉ DEFAULT, rollback default nếu cần không tác động dữ liệu, giữ dump cục bộ riêng.
6. Regression và gates, tài liệu D113; dừng ở phạm vi cửa sổ20.

## Nghiệm thu thực tế · 13-12-2026
- npm run test:78/78,15 file. Boundary API>20, pure engine newest20, Riot URL cap20, confidence không đổi.
- npm run test:integration:74/74,14 file,49.20s. Bao gồm cache50 được tính lại, raw history giữ nguyên, SQL/pair<=20, chặn chốt context50, legacy sync job fencing/checkpoint và cả ownership/draft.
- Bổ sung assertion scouting current-version limit50: đọc lịch sử/idempotent được, gắn mới409 WINDOW_CHANGED. Chạy lại riêng scouting:10/10,3.96s.
- npm run test:e2e -- --workers=1:19/19,1.5m, production build. Lượt trước18/19: test bấm nút trước khi tab navigation commit; bổ sung chờ aria-current/heading mới, riêng sync1/1 rồi full19/19. Không tăng timeout/bỏ assertion.
- npm run build, npm run lint, npm run typecheck và git diff --check đạt.
- node scripts/verify-tournament-migrations.mjs: fresh/upgrade đều16 migration,24 bảng cũ giữ nguyên, không reset/delete DB.
- Dev backup backups/20261213-211800-window-dev.dump + JSON (ignored); npm run db:migrate áp dụng migration16. Helper after xác nhận26 bảng giữ nguyên; npm run db:status up-to-date.
- Không Riot live/network smoke, hosted CI, Docker rebuild/deploy hoặc public HTTPS; không reset dữ liệu thật.
- Không thay confidence5/15/30, half-life30 ngày, điểm/thang100, số lượng hồ sơ50, rank cả mùa/mastery. Trên cửa sổ20, HIGH theo30 trận không khả dụng.
