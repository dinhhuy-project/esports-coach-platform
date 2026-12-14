# Luồng Admin / HLV và chuẩn bị trận theo giải

## Quyền sử dụng

| Thao tác | Admin | User / HLV |
|---|---|---|
| Tạo tài khoản, đổi quyền, khóa/mở khóa, đặt lại mật khẩu | Có | Không |
| Tạo giải, sửa luật rank, hàng chờ, BO và Standard/Fearless | Có | Không |
| Quản lý đội và cầu thủ | Mọi đội | Đội nhà của mình |
| Xem và đồng bộ cầu thủ thuộc đội khác | Có | Có |
| Chỉnh tên/vai trò/phân loại tuyển thủ của đội khác | Có, theo hợp đồng dữ liệu hiện có | Không |
| Xem/sửa hồ sơ chuẩn bị riêng của HLV khác | Có | Không |
| Đăng ký sáu người | Đội nhà hoặc đội ngoài do Admin quản lý | Đội nhà của mình |

Admin vẫn tuân thủ các ràng buộc dữ liệu: Riot ID đã xác minh không chỉnh tùy ý, sáu người phải hợp lệ, draft phải đúng luật và snapshot đã chốt không sửa ngược. Khóa tài khoản thay hard-delete để giữ lịch sử. Thay quyền/mật khẩu/trạng thái thu hồi các phiên của tài khoản đó; không thể loại bỏ Admin hoạt động cuối cùng.

## Tình trạng kiểm chứng ngày 13-12-2026

Code đã đạt lint, typecheck, build, 75 unit, 68 integration và 18 E2E. Nâng cấp migration trên DB mới/bản phục hồi M11 giữ dữ liệu cũ. Sau khi người dùng cho phép khôi phục WSL/Docker, đã backup và migrate cả DB phát triển lẫn release lên 14 migration, giữ dữ liệu cũ. App/worker cũ đã chạy lại; image Docker code cuối và CLI Admin vẫn cần kiểm chứng. Các lệnh dưới đây là hướng dẫn vận hành, không phải bằng chứng đã chạy thành công trên DB thật. Chi tiết: PROGRESS.md.

## Nâng cấp bản Docker đang dùng

Chạy từ thư mục repository. Các lệnh này nâng cấp DB release hiện có; không dùng reset, db push hoặc down -v.

```powershell
npm run release:build
docker compose --env-file .env.release -f compose.release.yaml stop app worker
npm run release:backup -- backups/before-r01.dump
npm run release:up
```

Backup không ghi đè file đã có; nếu tên này đã tồn tại, chọn tên mới. release:up chạy migrate deploy trước khi mở app/worker. Bản mới có 15 migration; ba migration R01 giữ nguyên dữ liệu và thêm role/giải/đăng ký. Các tài khoản cũ vẫn là USER, không tự thành Admin. Hồ sơ cũ không có giải vẫn đọc/in được, khóa chỉnh sửa; tạo hồ sơ mới từ giải để tiếp tục.

Nếu dùng npm run dev với DB phát triển thay vì Docker release: sao lưu đúng DB đó, chạy npm run db:migrate, rồi khởi động lại ứng dụng. DB ở cổng 3000 và Docker 4180 là hai môi trường khác nhau.

## Khởi tạo Admin đầu tiên

Mở PowerShell tại repository. Chọn một email Admin mới; CLI không tự nâng quyền tài khoản USER hiện hữu và không ghi đè mật khẩu.

```powershell
$env:ADMIN_EMAIL = Read-Host 'Email Admin mới'
$adminSecret = Read-Host 'Mật khẩu Admin (16–128 ký tự)' -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminSecret).Password
try {
  docker compose --env-file .env.release -f compose.release.yaml run --rm -e ADMIN_EMAIL -e ADMIN_PASSWORD app node node_modules/jiti/lib/jiti-cli.mjs scripts/bootstrap-admin.ts
} finally {
  Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:ADMIN_EMAIL -ErrorAction SilentlyContinue
}
```

Với môi trường phát triển, thay lệnh docker trong try bằng npm run admin:bootstrap. Không gửi mật khẩu vào chat hoặc lưu giá trị thật trong file được Git theo dõi. Khi đã có Admin, tạo tài khoản tiếp theo trong giao diện Quản lý tài khoản.

## Thao tác của Admin

1. Đăng nhập, mở **Quản lý tài khoản**. Bấm **Tạo tài khoản** để mở popup, nhập thông tin và tạo User cho từng HLV. Có thể khóa/mở khóa, đổi quyền hoặc đặt lại mật khẩu bằng mục mở rộng của tài khoản.
2. Mở **Giải đấu → Tạo giải đấu**. Nhập tên giải, chọn **BO1 / BO3 / BO5** và **Standard / Fearless**.
3. Chọn **Tự do** để bỏ kiểm tra rank, hoặc **Theo khoảng rank** rồi chọn **Solo/Duo / Linh hoạt**, rank tối thiểu và tối đa. Bấm **Tạo giải đấu**.
4. Vào **Danh sách đội → Tạo đội**, có thể chọn **Chưa gán HLV** hoặc chọn một tài khoản HLV hoạt động trong ô **HLV được gán**. Admin tạo được nhiều đội chưa gán. Để gán đội đã có, vào **Quản lý tài khoản**, mở tài khoản HLV → **Đội được gán → Lưu gán đội**. Mỗi tài khoản tối đa một đội, mỗi đội một HLV. Nếu đổi người phụ trách, lưu **Chưa gán đội** ở tài khoản cũ trước, rồi gán đội cho người mới. Đội ngoài loại OPPONENT cũ do Admin quản lý; HLV xem/đồng bộ, không chỉnh sửa metadata đội đó.
5. Nếu đổi luật giải, các đội cần chốt lại đăng ký trước khi tạo hồ sơ chuẩn bị mới. Hồ sơ đã tạo giữ nguyên phiên bản luật cũ để bảo toàn bằng chứng.

## Thao tác của HLV

1. Sau khi Admin gán đội, mở **Đội của tôi** hoặc **Danh sách đội** để quản lý đội được phân công. HLV có quyền sửa thông tin đội, thêm/rút thành viên và khai báo vai trò của đội đó. Nếu chưa có đội được gán, luồng tự tạo đội nhà hiện có vẫn được hỗ trợ. Vào đội, bấm **Thêm thành viên** để mở popup thêm tuyển thủ và khai báo vai trò chính/phụ. Roster quản lý không còn giới hạn sáu. Tạo hồ sơ Riot vẫn phải xác minh tài khoản thật.
2. Mở từng cầu thủ, **Cập nhật tài khoản Riot** để lấy rank mới và đồng bộ lịch sử theo hàng chờ cần dùng. Mỗi lần đồng bộ mới lấy20 trận gần nhất, không cần chọn số trận. Có thể mở đội khác từ danh sách để xem/đồng bộ cầu thủ; nút chỉnh sửa đội khác không xuất hiện.
3. **Giải đấu → chọn giải → Đăng ký tuyển thủ**: chọn đúng sáu thành viên đang hoạt động rồi **Chốt danh sách sáu người**. Giải có rank yêu cầu rank đúng queue/máy chủ, trong khoảng cho phép và được cập nhật trong 24 giờ. Không có rank không đồng nghĩa rank thấp; chỉ giải Tự do mới bỏ kiểm tra đó.
4. Rank được lưu tại lúc chốt. Đồng bộ làm thay đổi rank hiện tại không tự đổi snapshot đã đăng ký. Khi thay danh sách, hệ thống kiểm tra lại toàn bộ sáu người. Có thể bỏ chọn người cũ không còn đủ rank để thay bằng người hợp lệ. Nếu thành viên rời đội/đổi vai trò, đăng ký lại rồi tạo hồ sơ chuẩn bị mới.
5. Khi cả hai đội đã đăng ký, vào **Chuẩn bị trận → Tạo hồ sơ chuẩn bị**: mở popup, chọn **Giải đấu → Đội nhà đã đăng ký → Đội đối thủ đã đăng ký → Bắt đầu chuẩn bị trận**. Không tạo được hồ sơ mới ngoài giải.
6. Tại hồ sơ, theo thanh tiến trình: **Đồng bộ/phân tích → Scouting → Chọn đội hình → Chiến thuật bốn lớp → Cấm/chọn → Bản chuẩn bị cuối**. Scouting và lineup dùng sáu tuyển thủ đã đăng ký, không lấy toàn bộ roster quản lý.
7. Scouting: mở liên kết trong hồ sơ rồi bấm **Tạo báo cáo** để chọn nguồn/bộ lọc trong popup để dùng đúng sáu người của đối thủ, rồi chốt báo cáo. Lineup: mở tab Flex mặc định, chọn nguồn RIOT hoặc DEMO phù hợp, chọn5 người đủ5 lane, bấm Phân tích tổ hợp, kiểm tra trận chung và người dự bị, rồi Xác nhận đội hình Flex. Solo/Duo là tham khảo bổ sung khi ưu tiên bộ đôi.
8. Sinh chiến thuật, lưu chỉ dẫn HLV, mở Draft Studio. **Standard** chỉ chọn ván trong BO của giải. **Fearless** tạo series đúng BO đã cấu hình; ván sau khóa tướng theo lượt chọn thực tế của các ván trước. Không thể đổi BO hoặc chuyển kiểu draft trái luật giải bằng UI hay API.
9. Chốt draft và phân vai; mở chiến thuật từ draft đó, kiểm tra/lưu chỉnh sửa rồi **Lưu bản chuẩn bị cuối cùng → In bản chuẩn bị**. Bản in hiển thị giải, BO, kiểu draft và phiên bản luật đã chốt.

## Thử offline

Sau khi nâng cấp image và DB, có thể chạy **npm run release:seed** để chuẩn bị DEMO có nhãn: sáu người đội nhà, sáu người đối thủ và hai giải Tự do riêng cho Standard/Fearless. Seed không tạo quyền Admin ngầm. Dùng thông tin DEMO trong .env.release để đăng nhập. Không đổi nguồn RIOT thành fixture khi API lỗi.

Khóa Riot cho bản Docker đặt trong .env.release; .env phát triển không tự được đưa vào Docker. Không thay mật khẩu DB đang gắn với volume.

## Popup tạo mới
Bấm nút tạo ở header hoặc vùng danh sách để mở form. Có thể đóng bằng nút × hoặc Escape; popup dài cuộn bên trong trên điện thoại. Tạo thành công sẽ đóng hoặc mở trang bản ghi mới. Nếu có lỗi, popup giữ nội dung để sửa và gửi lại. Các form chỉnh sửa/chốt xác nhận vẫn ở vị trí hiện tại.

## Gán đội và đổi HLV
- Admin tạo nhiều tài khoản HLV và nhiều đội độc lập. Form tạo không còn chọn loại đội; đội mới mặc định đủ loại để gán HLV/tham gia giải (HOME nội bộ). OPPONENT cũ được giữ tương thích, không chuyển/xóa dữ liệu.
- Tại Quản lý tài khoản, mở tài khoản HLV, chọn Đội được gán rồi Lưu gán đội. Đội đã được gán cho người khác không xuất hiện trong danh sách đội trống.
- Bỏ gán ở người cũ trước khi chuyển đội cho người khác. Không xóa tài khoản, đội hay dữ liệu để chuyển HLV. Có thể bỏ gán tài khoản đã khóa để giải phóng đội.
- HLV mới có quyền trên đội, cầu thủ đang thuộc đội và kế hoạch riêng của đội; HLV cũ mất quyền chỉnh sửa và truy cập kế hoạch ở các yêu cầu tiếp theo. Quyền xem/đồng bộ bằng chứng công khai của đội khác vẫn giữ.
- Thêm cầu thủ mới từ popup Thêm thành viên ngay trong đội được gán. Các hồ sơ riêng chưa thuộc đội của một tài khoản khác không được tự động chuyển sang HLV mới.
- Dữ liệu roster, rank đã chốt và snapshot chuẩn bị không thay đổi khi đổi HLV. Không cần đồng bộ lại chỉ vì đổi người phụ trách.

Giới hạn dữ liệu hiện tại: mọi lần đồng bộ/phân tích/scouting/synergy/đội hình mới dùng tối đa **20 trận**. Đồng bộ UI luôn lấy20 cho hàng chờ đang chọn. Nếu job cũ báo WINDOW_CHANGED, tạo lần đồng bộ mới; không tiếp tục job trên20 trận. Báo cáo hoặc phương án chưa chốt dùng cửa sổ cũ cần sinh lại trước khi chốt. Dữ liệu trận đã lưu và bản chuẩn bị đã chốt không bị xóa hay sửa ngược.

## Xem phối hợp nhóm Linh hoạt
Đồng bộ queue Linh hoạt cho các tuyển thủ cần phân tích, tối đa20 trận/người. Vào Phối hợp và đội hình, chọn Ma trận Linh hoạt, chọn nguồn/patch đúng rồi Áp dụng bộ lọc. Nếu đội quản lý>6 người, mở từ hồ sơ chuẩn bị có sáu người đăng ký.
Mỗi lane có icon và nút **Chọn cầu thủ**. Bấm nút để mở popup chỉ gồm người đã khai báo vai trò đó (chính hoặc phụ). Mỗi trang tối đa5 cầu thủ với avatar, cấp độ và Game name#tag; dùng ‹/› để chuyển trang. Người đang ở lane khác bị khóa để tránh trùng. Chọn người trong popup để điền vào lane, có thể mở lại để đổi hoặc bấm Bỏ chọn. Chọn từ2 lane sẽ bật **Phân tích tổ hợp**; bấm nút mới sinh kết quả. Đổi/bỏ người sẽ ẩn kết quả cũ và cần phân tích lại. Báo cáo lấy đúng toàn bộ2,3,4 hoặc5 người đã chọn cùng một bên trong các trận Flex thực tế: kết quả, K/D/A, chỉ số/phút và credit timeline cùng tham gia. Không chia nhóm A/B hoặc ước lượng phong cách. Mặc định tính mọi lane lịch sử; bật Chỉ tính trận đúng các lane đã chọn nếu cần.
Thiếu lịch sử440 sẽ hiện thiếu dữ liệu, không mượn Solo hoặc DEMO. Không có trận chung thì báo rõ, không ghép các trận riêng để bù dữ liệu. Flex là cơ sở chính để chốt nhân sự. Khi đã phân tích đủ5 lane trong hồ sơ theo giải, bấm Xác nhận đội hình Flex; người thứ6 đã đăng ký tự làm dự bị. Nếu không có trận chung cả5 người, cần tick xác nhận và ghi lý do quyết định HLV.2–4 người chỉ xem phân tích. Tab Ma trận Đơn/đôi là tham khảo/phương án phụ khi ưu tiên bộ đôi. Sau chốt, dữ liệu được giữ cố định để dùng cho chiến thuật, draft và bản cuối. Source/dev đã cập nhật; muốn dùng trong Docker release cần một lượt build/up riêng.


Tạo hồ sơ mới (trực tiếp hoặc trong popup Thêm thành viên): nhập một trường **Riot ID**, ví dụ **Số 10 Cổ Điển#4204**, thay cho Game name/Tag line riêng. Chọn đúng máy chủ LoL PC. Hệ thống vẫn xác minh tài khoản, lấy avatar/cấp độ/hạng trước khi lưu. Khi sửa hồ sơ, Riot ID bị khóa; chỉ tên hiển thị được chỉnh.


Khi bấm **Đồng bộ lịch sử Riot**, giữ màn mở để xem tiến độ. Nếu gặp giới hạn tốc độ hoặc lỗi tạm thời, card tiếp tục loading và đếm ngược, tự chạy tiếp từ trận đã lưu sau ít nhất10 giây; thời gian Riot yêu cầu dài hơn được giữ nguyên. Không cần bấm đồng bộ lại ở mỗi lần chờ. Rời màn/đổi tab queue dừng theo dõi phía trình duyệt; worker release nếu đang chạy vẫn theo checkpoint. Lỗi thiếu/sai key, dữ liệu không hợp lệ hoặc lỗi kết nối lặp quá giới hạn sẽ hiện để xử lý; checkpoint không bị xóa.


### Bước Chọn đội hình hiện tại
Từ hồ sơ chuẩn bị → **Phân tích Flex và chọn đội hình** → chọn5 lane → **Phân tích tổ hợp** → xem số trận thực tế/chỉ số/mẫu → kiểm tra dự bị → **Xác nhận đội hình Flex** → **Tiếp tục chiến thuật bốn lớp**. Có thể mở Ma trận Đơn/đôi để cân nhắc bộ đôi; không bắt buộc sinh Solo trước khi chốt Flex. Dữ liệu thay đổi giữa phân tích và xác nhận sẽ yêu cầu tải lại/phân tích lại. Bản đã chốt không tự cập nhật theo sync mới; muốn quyết định khác cần hồ sơ chuẩn bị mới.
