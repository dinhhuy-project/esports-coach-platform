# Kịch bản bảo vệ — League of Legends PC

## Chuẩn bị
Dùng stack riêng trong RELEASE.md, nâng cấp R01 theo TOURNAMENT-WORKFLOW.md và seed DEMO offline. Hai giải DEMO Tự do có sẵn đăng ký sáu người, không cần rank giả hoặc Riot key. Đăng nhập bằng .env.release, không chiếu mật khẩu/key/PUUID. Bật app/worker trước buổi bảo vệ. Không dùng dữ liệu thật để thử sửa/xóa.

## Luồng 10–15 phút
1. Đăng nhập Admin để giới thiệu Quản lý tài khoản và tạo/đổi luật giải (queue, rank hoặc Tự do, BO1/3/5, Standard/Fearless). Sau đó đăng nhập HLV. Danh sách đội → Đội nhà DEMO: sáu người, năm vai trò, có Flex, dự bị theo phương án (không bench cố định). Mở quản lý vai trò bằng bàn phím.
2. Cầu thủ → tab đội → tìm → hồ sơ → phân tích. Chọn DEMO; tài khoản mẫu không phải Riot thật. Queue/vai trò độc lập; thiếu mẫu giữ trống, không số 0 giả. Mở tooltip/cỡ mẫu/coverage và radar.
3. Giải đấu → chọn giải DEMO Standard → xem đăng ký sáu người; Chuẩn bị trận → chọn giải, đội nhà và Sông Hồng DEMO đã đăng ký → bắt đầu. Xem tab dữ liệu hai đội, tạo scouting nguồn DEMO, phân biệt cá nhân và mẫu đội, chốt báo cáo.
4. Sinh đội hình DEMO, ma trận 15 cặp, ba mục tiêu/khóa vị trí. So với baseline trong seed report. Năm người/năm vai trò/dự bị duy nhất; xác nhận.
5. Sinh chiến thuật bốn lớp, trigger/evidence/fallback và năm nhiệm vụ; sửa ý HLV và lưu revision.
6. Standard Draft đủ 20 lượt đúng bên. Tướng đã cấm không chọn được, undo/clone, phân vai rồi chốt. Must-Ban/Smart Pick có coverage, không phải dự đoán xác suất thắng.
7. Từ draft → chiến thuật → phiên bản hiện tại → lưu bản chuẩn bị cuối → in/PDF. Reload mở đúng revision.
8. Tạo hồ sơ mới trong giải DEMO Fearless riêng (không đổi Standard sang Fearless trong cùng hồ sơ). Series Fearless BO3: ghi mười lựa chọn đã chơi cho ván 1 (DEMO minh họa, không trận thật); ván 2 khóa mười tướng cho cả hai bên. Kịch bản mô phỏng không khóa lịch sử thực, thiếu lịch sử thì chỉ mô phỏng. Hiệu chỉnh phải xác nhận, draft phụ thuộc invalidated.
9. Mở lại bản cuối Standard cũ chứng minh snapshot giữ nguyên. Giới thiệu evidence backup/restore DB riêng; không restore trên hệ thống đang dùng.

## Baseline / giới hạn
Seed report so phương án DEFAULT của engine với một phương án hợp lệ chỉ dùng vai trò chính (thứ tự enumeration ổn định trong cùng dữ liệu). Hai phương án có thể trùng/chênh 0. Report có điểm/coverage/component delta, không phải tỷ lệ thắng hoặc cải thiện thực nghiệm.
Trọng số/ngưỡng/tactical tags/rules là heuristic có version; chưa có tập độc lập để calibration/cross-validation. Không khẳng định tăng thành tích. Data Dragon không cung cấp tactical/counter rating; matchup thiếu bỏ/renormalize với coverage rõ.
RIOT khác DEMO, Solo/Duo khác trận đội; recency/sample/patch ảnh hưởng kết quả. Personal key có giới hạn, có thể hết hiệu lực; smoke endpoint không chứng minh production approval.
Không Wild Rift, post-match review, live assistance, auto-play hoặc ML.

## Fallback
- Key lỗi: dùng DEMO có nhãn, không thay fixture âm thầm trong RIOT.
- Thiếu dữ liệu: trình bày coverage/reason, không sửa số để đẹp.
- Roster sai: sửa role/slots và sinh mới, không bỏ validation.
- Revision conflict: reload, không lặp mutation với revision cũ.
- Host/Internet hỏng: dùng cục bộ/PDF đã lưu; không hứa public URL.
