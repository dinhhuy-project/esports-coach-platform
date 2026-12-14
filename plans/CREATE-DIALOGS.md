# Form tạo mới dạng popup
Yêu cầu người dùng: toàn bộ form tạo mới mở khi bấm nút thay vì chiếm card thường trực. Giữ form sửa, đăng ký/chốt roster, ghi nhận kết quả thực tế và thao tác tính toán hiện tại.
Phạm vi: giải, tài khoản, đội, hồ sơ cầu thủ, thêm thành viên, hồ sơ chuẩn bị, Standard draft, Fearless series, draft từng ván và báo cáo scouting.
Dùng dialog native chung, focus trap/Escape/khôi phục focus, khóa scroll nền, cuộn nội dung trên mobile. Giữ quyền hiện có, API/validation và thông báo lỗi trong popup; chỉ đóng khi lưu thành công. Không thay domain/DB.
Thực hiện: tạo CreationDialog + utility đóng sau lưu; gắn nút vào header/vùng tạo tương ứng, chuyển form vào popup; cập nhật E2E theo thao tác mở trước khi nhập/submit, giữ nguyên assertions nghiệp vụ.
Nghiệm thu: build/lint, toàn bộ E2E hiện có trên DB test; xem ảnh desktop/mobile. Không chạy lại unit/integration khi chỉ thay UI, trừ khi phát hiện lỗi domain. Không public deploy hoặc commit.
Trạng thái: đã hoàn tất và kiểm chứng cục bộ.
- typecheck, build, lint đạt; full E2E cuối 18/18, 1.4 phút.
- Đã xem ảnh desktop/mobile và lỗi xác minh bên trong popup.
- Lượt full đầu có bốn lỗi locator substring nhầm nút đóng, sửa scope/exact, giữ assertions, chạy lại toàn bộ đạt.
- Không thay domain/API/DB, không chạy lại unit/integration. Không deploy Docker/public.
- Bằng chứng và danh sách file/luồng: PROGRESS.md; component chung creation-dialog.tsx.
