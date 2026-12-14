# R02 — Admin tạo và gán đội cho HLV
Yêu cầu: Admin tạo nhiều tài khoản/đội, gán một tài khoản HLV với một đội; HLV sửa đội được gán.
Quyết định: tách coachId (quyền quản lý hiện tại, unique nullable) khỏi ownerId (workspace lưu dữ liệu/khóa ngoại bất biến). Không chuyển dữ liệu/snapshot khi đổi HLV. Admin có thể giữ nhiều đội chưa gán. Mỗi HLV một HOME, mỗi HOME một HLV; OPPONENT cũ vẫn dữ liệu ngoài do Admin quản lý.
Migration additive, backfill HOME hiện có về owner tương ứng; bỏ cap HOME theo owner, giữ cap coach bằng unique. Trigger giữ mặc định cho tạo đội HLV hiện tại. Gán/bỏ gán Admin-only, optimistic expectedTeamId và lock chống double assignment, recheck live Admin.
Quyền team/player/preparation/draft/series/lineup dựa coach hiện hành; chia sẻ read/sync đội khác giữ nguyên. Snapshot/owner không đổi. HLV cũ mất write và truy cập kế hoạch sau đổi gán.
UI tài khoản dropdown gán đội; UI tạo đội Admin có lựa chọn chưa gán; directory/home/roster/preparation theo coachId.
Nghiệm thu: unique/foreign actor/disabled/nonUSER/reassignment/race; regression E2E Admin tạo nhiều đội, gán HLV, HLV sửa, HLV khác bị chặn; lint/typecheck/unit/integration/build/full E2E; migration DB test mới và upgrade snapshot. Không reset DB thật, không public deploy hay commit.
Trạng thái: VERIFIED cục bộ.
- 75/75 unit;71/71 integration;19/19 E2E toàn bộ; assignment E2E cuối1/1 sau sửa cleanup.
- Lint/typecheck/build/diff check đạt.
- Migration15: fresh/restore M11 giữ24 bảng cũ; dev backup/nâng cấp giữ26 bảng cũ,1USER/1ADMIN.
- Đã tái hiện/sửa nested-player IDOR404/201, giữ HOME ROLE_REQUIRED422 và sửa cleanup fixture khi context dispose lỗi. Không nới assertion.
- Đã xem ảnh giao diện gán đội, hướng dẫn vận hành cập nhật.
- Chưa cập nhật image/release DB (vẫn14), không public deploy/commit. Chi tiết commands/failures/fixes trong PROGRESS.md.
