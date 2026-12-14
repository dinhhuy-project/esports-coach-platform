# R01 — Admin, HLV và chuẩn bị trận theo giải

Yêu cầu trực tiếp của người dùng thay thế giới hạn workspace chỉ một actor và đội nhà tối đa sáu người trong V1.1. Không thay Wild Rift/post-match/live/ML. Giữ nguyên diff M11 chưa commit và dữ liệu thật.

## Quyết định đã chốt
- Hai role ADMIN/USER. Chỉ ADMIN quản lý tài khoản, giải và luật; USER sửa đội/cầu thủ của mình, được xem và đồng bộ cầu thủ đang thuộc đội khác. Kế hoạch/draft riêng vẫn private.
- Đội có nhiều tuyển thủ. Mỗi đăng ký giải chọn đúng sáu thành viên đang hoạt động, không trùng; luật rank theo queue và khoảng rank Admin chọn, hoặc FREE. Rank được chốt khi đăng ký, không âm thầm đổi snapshot.
- Luật gồm BO1/3/5 và Standard/Fearless. Hồ sơ mới bắt buộc chọn giải và hai đăng ký của cùng giải; engine vẫn chỉ nhận sáu tuyển thủ. Luật và danh sách được snapshot vào hồ sơ, không đổi bản đã xác nhận.
- Không tự gán giải cho hồ sơ cũ; giữ đọc lại dữ liệu cũ, UI đánh dấu lịch sử. Không reset hoặc tự migrate DB thật.

## Triển khai
1. Schema/migration additive cho roles, disable account, tournaments/enrollments/snapshots; bỏ cap roster tổng, giữ cap sáu ở registration/generator.
2. Rank policy thuần, RBAC tập trung, quản lý account có khóa chống mất Admin cuối và revoke sessions. CLI bootstrap Admin có xác minh mật khẩu, không tự nâng quyền tài khoản hiện hữu.
3. CRUD giải có revision, chốt sáu người và rank snapshots; transaction locks chống race roster/rules/registration. Luật mới yêu cầu đăng ký lại, không sửa preparation cũ.
4. Team directory dùng đội thật HOME; quyền read/sync cross-owner riêng, không mở quyền chỉnh metadata/private preparation. Scouting được đọc bằng chứng đội đối thủ nhưng report thuộc HLV tạo.
5. Tạo preparation từ registrations, lineup chỉ dùng sáu người; chặn BO/draftMode trái luật trên backend. UI Admin/account/tournament/registration và luồng chuẩn bị.
6. Regression unit/integration/E2E: rank missing/free/queue/bounds; actor matrix, disable/revoke/last Admin; roster >6/registration duplicates/cross-team/race; tournament/rules snapshot, BO/draft bypass, legacy snapshots. Build/lint/typecheck và suites hiện có; sửa test có invariant đã được thay đổi, không bỏ kiểm tra.
7. Cập nhật docs/PROGRESS và hướng dẫn luồng mới. Fresh migration + upgrade disposable DB, không public deploy hoặc thay stack đang chạy trong công việc này.

## Phụ thuộc/rủi ro
- Riot rank thiếu/hết hạn không coi là hợp lệ trong giải có rank; kiểm tra snapshot còn mới tại đăng ký, yêu cầu refresh. Chỉ FREE bỏ rank.
- FK cũ buộc opponent cùng owner và loại OPPONENT; mở đúng quan hệ team public HOME, vẫn giữ quyền sở hữu preparation/report/lineup riêng.
- Preview dữ liệu cũ không đủ giải: giữ lịch sử để đọc, không hợp thức hóa bằng giải giả.
- Rollback: giữ migration mở rộng, không down/reset; rollback code chỉ sau đánh giá dữ liệu đã phát sinh.

## Evidence
Implementation đã xong; còn gate vận hành do môi trường Docker/DB không phản hồi, giữ IN_PROGRESS.

| Gate | Kết quả thực tế |
|---|---|
| lint / typecheck / host production build | Đạt |
| unit | 75/75, 14 file |
| integration | 68/68, 13 file, PostgreSQL test |
| E2E | 18/18 Chromium, production build, 2.3 phút |
| fresh và upgrade M11 | 14 migration cả hai DB chuyên dụng; hash 24 bảng cũ giữ nguyên |
| kiểm tra UI | Ảnh tournament registration desktop/mobile đã xem |
| secret / diff | 521 file không khớp secret thực; git diff --check đạt |
| Docker image cuối | Chưa đạt: npm ci/esbuild ETXTBSY; lần lại treo, hủy riêng build client |
| seed hai lần / release smoke image cuối | Chưa chạy: chưa tạo stack kiểm chứng 4181 |
| CLI bootstrap Admin | Chưa xác minh: thử trên DB fresh nhưng kết nối timeout trước CLI |
| Riot live / GitHub CI / public HTTPS | Chưa chạy cho R01 |

Không dùng image build trước bản sửa auth làm bằng chứng cuối. Không reset DB thật hay restart Docker daemon. Tiếp tục khi Docker/DB phục hồi: build image cuối, tạo project esports-r01-verify bằng override loopback 4181 và Riot key trống, seed hai lần, release smoke, CLI bootstrap/idempotence; dừng stack kiểm chứng không xóa volume. Sau đó mới đánh dấu gate vận hành đạt.

Xem PROGRESS.md, docs/R01-REVIEW.md và docs/TOURNAMENT-WORKFLOW.md để biết lỗi đã sửa, giới hạn và hướng dẫn sử dụng.

## Cập nhật sau yêu cầu migrate DB
Ngày 13-12-2026: người dùng cho phép restart Docker và toàn bộ WSL. Engine đã phục hồi bằng restart WSLService. Đã backup rồi migrate cả dev và release từ 11 lên 14 migration, kiểm tra giữ nguyên 24 bảng cũ (release đối chiếu trực tiếp bản phục hồi backup). App/worker cũ đã chạy lại healthy. Không reset, không đổi quyền account, không cập nhật image Docker cuối. Blocker kết nối đã gỡ; các gate image cuối/CLI ở bảng trên vẫn chưa đạt và có thể tiếp tục khi được triển khai. Xem log PROGRESS.md.
