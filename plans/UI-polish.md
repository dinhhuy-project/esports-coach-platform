# Cải thiện UI/UX chung · 12-12-2026

Phạm vi: trình bày và tương tác trên các màn hiện có M00–M10; không triển khai M11, không đổi domain/API/DB, không thêm dữ liệu mẫu.
Đã đọc AGENTS, đặc tả, kiến trúc, thuật toán, roadmap, progress và skill tactical-ui. Working tree có thay đổi người dùng từ trước, giữ nguyên.

1. Danh sách đội/cầu thủ/chuẩn bị/đồng bộ dùng hàng bấm cả vùng, nhận diện ban đầu, metadata, badge; tìm kiếm cục bộ trên dữ liệu đã tải, giữ owner/tab server.
2. Thiết kế chung: màu/spacing/type, card/header, field focus/disabled, nút chính/phụ/nguy hiểm; details summary rõ open/closed, bàn phím native.
3. Chỉnh card roster, dữ liệu hai đội, bảng analytics/lineup và lớp scouting/tactics/draft tương thích, giữ bản in.
4. Build/lint và toàn bộ Chromium hiện hành; bổ sung kiểm thử tìm kiếm/clear/empty/keyboard và details; đọc ảnh desktop/mobile, sửa lỗi thực tế.
5. Ghi evidence vào PROGRESS và DECISIONS, không commit/push/deploy.

Rủi ro: CSS cascade với screen-specific chart/draft, overflow trên mobile, giảm tương phản disabled, selectors dựa cấu trúc, style bản in.
Giảm thiểu: namespace, CSS chỉ screen cho phần polish, không đổi state/permissions/snapshot.
Rollback: gỡ import polish.css và Directory ở bốn trang, giữ toàn bộ nghiệp vụ.

## Kết quả

Đã hoàn tất các bước 1–5. Build/TypeScript, targeted ESLint, diff-check đạt. Toàn bộ E2E 17/17 đạt với --workers=2 trên build cuối; lượt 4 workers sau bổ sung có 1 ca analytics timeout 30 giây, giữ nguyên timeout/assertion và ghi nhận trong PROGRESS. Đã xem ảnh desktop/mobile trên danh sách, roster, analytics, lineup, draft và login. Không chạy unit/integration/Riot live vì không thay domain hoặc persistence. Không commit/push/deploy. Rủi ro còn lại: thời gian bộ E2E 4 workers biến động trên máy hiện tại; search chỉ áp dụng dữ liệu của tab/danh sách đã tải.

## Bổ sung theme từ ảnh người dùng

Đã áp dụng token teal/red/gold/purple/blue tại theme.css, chuyển màu của các màn và radar, giữ layout cùng nghiệp vụ. Build/TypeScript, ESLint radar và diff-check đạt; toàn bộ E2E 17/17 với 2 workers (1,4 phút). Đã xem ảnh desktop/mobile sau đổi theme và kiểm tra độ tương phản các cặp token chính. Chi tiết ở PROGRESS, D89.
