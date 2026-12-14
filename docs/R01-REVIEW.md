# R01 — Review và kiểm chứng

Phạm vi: phân quyền Admin/HLV, giải đấu, chốt sáu tuyển thủ và luồng chuẩn bị theo luật giải. Đây là mở rộng trực tiếp theo yêu cầu người dùng, không mở milestone kế tiếp. Diff M11 có sẵn được giữ lại.

## Findings đã xác minh và sửa

| Mức | Vị trí | Cách tái hiện và xử lý |
|---|---|---|
| P1 | src/modules/auth/session.ts:51 | Dừng login sau bước kiểm tra mật khẩu, Admin reset mật khẩu và thu hồi phiên rồi tiếp tục login: trước sửa vẫn sinh phiên từ mật khẩu cũ. Khóa hàng user, kiểm tra lại hash/disabled trước tạo phiên; regression điều phối đồng thời bằng barrier. |
| P1 | src/modules/auth/accounts.ts:18; authorization.ts:9 | Dừng tạo account ở bước hash, hạ quyền Admin rồi tiếp tục: trước sửa actor cũ vẫn tạo được account. Kiểm tra quyền đang có trong transaction dưới cùng advisory lock với thay đổi role; áp dụng cả ghi luật giải/đăng ký. Regression xác minh không tạo account mới. |
| P2 | src/modules/auth/resource-session.ts | Quyền read/sync đội khác không được kéo theo write metadata hoặc truy cập preparation riêng. Kiểm tra HTTP với hai HLV: đọc/đồng bộ công khai được phép; PATCH và tài nguyên kế hoạch riêng bị chặn. |
| P2 | src/modules/tournaments/service.ts; prisma/migrations/20261213002000_registration_integrity/migration.sql | Roster >6 phải chốt đúng sáu người, đúng đội/vai trò và phiên luật; không được giả snapshot khi tạo preparation. Service và trigger kiểm tra identity, revision, membership và snapshot; test ghi DB trực tiếp và tranh chấp. |
| P2 | src/modules/drafts/service.ts; src/modules/series/service.ts | Không được tạo Fearless/BO khác luật đã snapshot hoặc bỏ qua series. Kiểm tra backend lẫn E2E; hồ sơ cũ không có giải chỉ đọc lịch sử. |
| P2 | src/app/coach/(management)/tournaments/forms.tsx | Người đã chọn nhưng rank mới không hợp lệ phải bỏ chọn được; thành viên rời đội không được chiếm suất ẩn. Cho bỏ chọn, lọc danh sách cũ theo membership hiện tại; E2E thay người thứ bảy rồi đăng ký lại. |

## Giới hạn bằng chứng

Rank và quyền đồng bộ trong regression dùng fixture xác định, không phải kiểm chứng Riot trực tiếp. Hai snapshot rank 420/440 không được trộn. Giải FREE bỏ kiểm tra rank nhưng vẫn bắt buộc đúng sáu người trong đội.

Migration được kiểm tra trên DB mới và bản phục hồi M11 độc lập: 14 migration, đối chiếu hash 24 bảng cũ sau nâng cấp, giữ dữ liệu và hồ sơ cũ. Không migrate DB thật, không tự nâng quyền account hiện hữu. Các tài khoản hiện tại vẫn USER; tạo Admin đầu tiên bằng CLI được hướng dẫn trong TOURNAMENT-WORKFLOW.md.

Kết quả suite cuối và Docker được ghi trong PROGRESS.md. CI GitHub, public HTTPS và Riot live không được coi là đã chạy cho diff này.
