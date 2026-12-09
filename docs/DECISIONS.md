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

## M01 · 07-12-2026

| ID | Trạng thái | Lựa chọn, lý do và hệ quả |
|---|---|---|
| D16 | Mặc định triển khai | HLV đăng nhập bằng email và mật khẩu, dùng scrypt của Node với salt ngẫu nhiên 16 byte, N=32768, r=8, p=3 và định dạng có version. Token phiên ngẫu nhiên 32 byte, thời hạn tuyệt đối 12 giờ và thu hồi qua DB. Cách này phù hợp một chủ sở hữu và cho phép đăng xuất có hiệu lực ngay. Tham số scrypt lấy từ [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). |
| D17 | Mặc định triển khai | Mỗi tiến trình xử lý tối đa 4 lần xác minh mật khẩu đồng thời. PostgreSQL đếm tối đa 10 lượt mỗi cửa sổ 10 phút theo hash email chuẩn hóa modulo 4096 bằng một câu UPSERT có điều kiện. Đếm cả email chưa tồn tại và lượt thành công. Hai email trùng bucket có thể cùng bị giới hạn tạm thời. |
| D18 | Mặc định triển khai | Lấy owner từ phiên và lọc owner ngay trong câu truy vấn đọc/ghi. FK ghép chặn liên kết khác chủ. Đọc và đổi tên đội là lát cắt kiểm chứng M01. Ràng buộc slot HOME dùng khóa duy nhất có điều kiện của PostgreSQL. Slot là vị trí lưu trữ nội bộ, độc lập với starter, bench và vai trò. Khi M02 cấp slot tự động, khóa dòng đội trong transaction trước khi chọn vị trí trống. |
| D19 | Mặc định triển khai | Seed chủ động qua Prisma 7, dùng credential cấu hình riêng, gắn DEMO trên tài khoản và tạo một đội nhà. Transaction và advisory lock theo email bảo vệ các lần seed đồng thời. Seed lặp bảo toàn mật khẩu và tên đội đã sửa, từ chối email trùng tài khoản thật hoặc sai mật khẩu. Runner test gắn cứng DB dùng riêng. Xem [Prisma ORM 7 seeding](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/seeding). |
| D20 | Mặc định triển khai | Tạo khóa, quan hệ và trạng thái nền cho chín bảng nghiệp vụ M01. Bổ sung payload JSONB khi có adapter và hợp đồng Zod cụ thể tại M03. Migration M01 chạy trong một transaction và chỉ tạo đối tượng mới. |

## M02 · 07-12-2026

| ID | Quyết định | Lý do và hệ quả |
|---|---|---|
| D21 | Dùng schema M01. Trong một transaction, khóa dòng đội theo owner và team ID, đọc các slot đang hoạt động rồi cấp slot HOME trống đầu tiên. | Cho phép lưu đội nhà từ 0 đến 6 người, đội đối thủ có số người thay đổi. Hai lần thêm đồng thời dùng cùng quy tắc như khi thêm tuần tự. Index duy nhất của M01 vẫn bảo vệ giới hạn ở DB. Đọc roster sử dụng một snapshot Repeatable Read cho thành viên hiện hành và lịch sử. [PostgreSQL 16 row locks](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-ROWS) |
| D22 | Dùng ID giai đoạn membership khi đổi vai trò hoặc rút cầu thủ. | Khóa đội, lấy thời gian DB sau khi có khóa, đóng giai đoạn cũ và mở giai đoạn mới trong cùng transaction khi vai trò thay đổi. Form cũ gặp giai đoạn mới nhận 409. Xóa đội/cầu thủ đã được tham chiếu bị FK từ chối. |
| D23 | Nhận hồ sơ mới hoặc player ID của HLV khi thêm thành viên. Chuẩn hóa platform và kiểm tra bộ game name, tag line, platform trong phạm vi owner, không phân biệt chữ hoa thường. | Trước khi có PUUID, các đường ghi hồ sơ của ứng dụng khóa dòng HLV để tránh tạo trùng đồng thời. DB bảo vệ PUUID đã biết bằng unique index. Tạo hồ sơ lồng và thêm vào đội dùng chung transaction. |
| D24 | Cung cấp chế độ đọc roster cho bước chọn lineup, yêu cầu đúng sáu thành viên HOME. | HLV vẫn lưu và mở lại đội đang nhập dở. Trạng thái UI diễn đạt số lượng còn thiếu. M05 sẽ kiểm tra khả năng phân vai và chọn năm người xuất phát. |

## M03 · 07-12-2026

| ID | Quyết định và hệ quả |
|---|---|
| D25 | Với VN2, dùng `asia` cho ACCOUNT-V1 by Riot ID, `vn2` cho LEAGUE-V4 entries by PUUID và `sea` cho MATCH-V5. Cả ba đã nhận phản hồi thật. Data Dragon dùng CDN riêng, phiên bản trả về từ versions.json và locale vi_VN. [API Riot](https://developer.riotgames.com/apis) · [Routing và Data Dragon](https://developer.riotgames.com/docs/lol) |
| D26 | Chọn job do client tiếp tục theo lô hai trận. Lưu checkpoint và lease token trong PostgreSQL để tiến trình mới tiếp quản được. Giữ snapshot ID trong cả job và phục hồi từ trận đã commit gần nhất. Ngân sách host/app/method và thời điểm cấm gọi lại được chia sẻ giữa các job. |
| D27 | Dùng owner + external match ID để khử trùng, giữ cả mười slot và liên kết theo PUUID trong workspace. Khóa player cho phép các FK của đồng đội cùng nhập một trận. PUUID đã gắn với hạng/lịch sử được bảo vệ khi sửa hồ sơ. |
| D28 | Lưu thống kê và timeline đã kiểm tra bằng Zod, chỉ giữ các trường phục vụ phân tích sau này. Timeline không có trả về trạng thái UNAVAILABLE, rank chưa xếp hạng có entry=null. Trận dưới năm phút bị loại theo ngưỡng kỹ thuật để lọc trận quá ngắn. Hệ thống cũng loại kết quả báo abort/remake và giữ cờ early-surrender riêng. |
| D29 | Fixture tự động dùng dữ liệu tổng hợp. Smoke thật là lệnh riêng dùng DB test, các Riot ID công khai đã biết và hai lượt đồng bộ nhỏ. Chỉ gửi khóa trong header tới các host Riot đã định tuyến. |

## M04 · 07-12-2026

| ID | Quyết định và hệ quả |
|---|---|
| D30 | Chọn bộ tham số thử nghiệm `player-1.1.0`. Ngưỡng, đơn vị và trọng số đầu vào được khai báo theo vai trò. Component và Performance dùng ngưỡng độ phủ 60%. Performance còn yêu cầu đủ thành phần cốt lõi. TOP/JUNGLE cần giao tranh, MID cần sát thương, ADC cần kinh tế, SUPPORT cần tầm nhìn. Bộ tham số chưa được hiệu chuẩn trên quần thể người chơi. [Cấu hình](../src/config/player-analytics.ts) |
| D31 | Lấy tối đa 30–50 trận Solo/Duo đã kết thúc trước thời điểm tính, mặc định 50, cùng nguồn và patch đã chọn. Loại vai trò chưa rõ trước khi giới hạn, rồi tách năm vai trò. Trọng số giảm nửa sau 30 ngày. Cỡ mẫu hiệu dụng Kish bằng bình phương tổng trọng số chia tổng bình phương trọng số của những trận có điểm. Độ tin cậy theo 5/15/30 trận có điểm, hạ một bậc nếu độ phủ dưới 80% hoặc trọng số gần đây trung bình dưới 0,5. |
| D32 | Ghép đối thủ cùng vai trò duy nhất để tính chênh lệch phút 15. Dùng frame thực cách mốc tối đa 5 giây. Mỗi giai đoạn cần ít nhất một phút và các frame cách nhau tối đa 75 giây. Điểm giai đoạn dùng delta vàng/phút và KP sự kiện. Mục tiêu chỉ xét quái lớn hoặc công trình được ghi công cho thành viên xác định. Khi thiếu bằng chứng tham gia, engine giữ null. |
| D33 | Phân loại tướng dùng số trận có điểm, hiệu suất theo độ gần đây và ngưỡng A03. Một ứng viên chuyên tướng cần ít nhất 10 trận có điểm, tỷ lệ chọn từ 40%, hơn ít nhất 5 điểm so với ít nhất 5 trận có điểm trên các tướng khác cùng vai trò. WR dùng mẫu có kết quả xác định. Nhãn HLV lưu riêng với chủ sở hữu, lý do và giờ UTC, có thể gỡ để dùng kết quả tự động. |
| D34 | HLV chủ động tính và lưu năm hồ sơ cùng lúc. Mỗi cầu thủ có một bộ hiện hành cho mỗi nguồn RIOT/DEMO. Đổi bộ lọc rồi tính lại thay bộ hiện hành của nguồn đó. GET chỉ đọc. Lệnh ghi dùng khóa cầu thủ, snapshot Repeatable Read và thử lại khi xung đột. Lịch sử phân trang lấy từ chính đầu vào đã tính điểm. Radar chỉ vẽ đa giác khi đủ năm trục, luôn có giá trị và cỡ mẫu dạng văn bản. [Recharts RadarChart](https://recharts.github.io/en-US/api/RadarChart/) |

## M05 · 08-12-2026

| ID | Quyết định và hệ quả |
|---|---|
| D35 | Khóa cặp sắp theo UUID và giữ vai trò gắn với từng người. Lấy giao hai cửa sổ tối đa 50 trận cùng nguồn và patch, queue 420, đã kết thúc. Đếm ID trận phân biệt khi hai người cùng bên và đúng vai trò. Mạng/mục tiêu cần killer thuộc bên đó cùng danh sách assist xác định. Trường hợp thiếu assist được loại khỏi mẫu credit. |
| D36 | Phiên bản thử nghiệm `lineup-1.1.0` có mười quy tắc độ tương hợp theo cặp vai trò. Lấy trung bình hai tín hiệu M04 khi mỗi tín hiệu có ít nhất 5 trận. Điểm quan sát dùng A04, chuẩn hóa lại trọng số có bằng chứng. Thành phần phong cách chỉ tham gia khi có ít nhất một chỉ số trực tiếp. Khi đủ cả hai điểm, hệ số trộn là `n/(n+10)`. Mốc PRIOR_ONLY 50 có độ tin cậy thấp và được loại khỏi trung bình đội. Danh sách tín hiệu, lý do và trọng số nằm trong [cấu hình](../src/config/lineup.ts). |
| D37 | Xét toàn bộ phương án phân năm vai trò trong sáu cầu thủ HOME, theo vai trò HLV khai báo và các khóa, gồm cả dự bị. Khi bất khả thi, trả nhóm vai trò có ít người phù hợp hơn số chỗ cần. Điểm mục tiêu dùng A05. Hồ sơ cần ít nhất 5 trận có Performance, chỉ số pha/tầm nhìn/mục tiêu cũng cần 5 trận tương ứng. Ngưỡng độ phủ 60% áp dụng ở thành phần và mục tiêu, có yêu cầu Performance khả dụng. Sắp phương án đủ dữ liệu theo độ phủ giảm dần, điểm giảm dần, rồi chuỗi ID theo TOP/JUNGLE/MID/ADC/SUPPORT tăng dần. Phương án thiếu điểm vẫn cho phép HLV xác nhận thủ công. |
| D38 | Mỗi bản sinh lưu tất cả phương án hợp lệ, sáu thành viên mỗi phương án và bộ bằng chứng chung. Sinh lại thay phương án nháp của cùng hồ sơ trong một transaction, có kiểm tra revision. Khi chốt, khóa dòng đội như M02 rồi khóa hồ sơ, kiểm tra lại cả sáu membership, vai trò, khóa và thành viên thực lưu. Bản xác nhận có mục tiêu HLV chọn, danh tính sáu người, bộ lọc, trọng số, dữ liệu đầu vào của hồ sơ vai trò, mười cặp, điểm và giờ UTC. Gửi lại cùng lựa chọn là idempotent. Trigger bảo vệ bản đã xác nhận. Muốn thử phương án khác sau khi chốt, HLV tạo hồ sơ mới. [Row-level locks](https://www.postgresql.org/docs/16/explicit-locking.html) · [PostgreSQL triggers](https://www.postgresql.org/docs/16/sql-createtrigger.html) |

## M06 · 08-12-2026

| ID | Quyết định và hệ quả |
|---|---|
| D39 | Hai mẫu lịch sử dùng chung nguồn RIOT hoặc DEMO, patch tùy chọn và thời điểm UTC. Mẫu cá nhân lấy 30–50 trận Solo/Duo gần nhất mỗi người, đủ 300 giây, đã kết thúc, có vai trò quan sát được. Dùng lại A02–A03 trên đúng cửa sổ khi lập báo cáo. Vai trò HLV khai báo cho đối thủ có thể để trống. Vị trí trong trận sắp tới vẫn do HLV xác định. |
| D40 | Mẫu cấp đội lấy tối đa 30–50 trận Ranked Flex phù hợp gần nhất. Một bên phải đủ năm tài khoản phân biệt trong roster đối thủ hiện tại. Nếu cả hai bên đều đủ thì loại trận nội bộ. Đây là bằng chứng năm người đã chơi cùng nhau trong Flex. Thành viên thực tế, bên, patch, giờ và kết quả được lưu theo trận. Tỷ lệ thắng dùng mẫu có kết quả. Thống kê người dẫn cả vàng và sát thương cần đủ số liệu của năm người và có người dẫn riêng biệt, duy nhất cho mỗi chỉ số. Job M03 giữ queue mặc định 420 và bổ sung lựa chọn 440 cho thành viên đối thủ. Checkpoint cũ đọc là 420. [Hàng chờ Riot](https://static.developer.riotgames.com/docs/lol/queues.json) · [Riot ID và routing](https://developer.riotgames.com/docs/lol) |
| D41 | `scouting-1.0.0` chấm tướng bằng 40% tỷ lệ chọn, 30% WR hiệu chỉnh và 30% hiệu suất. Thiếu một thành phần thì thiếu điểm. Nhãn ứng viên chuyên tướng dùng ngưỡng M04. Tử vong sớm đếm số trận có ít nhất một lần chết trước 15:00, mỗi trận tính một lần. Mẫu yêu cầu lịch sử từ đầu đến đủ 15 phút, khoảng cách frame tối đa 75 giây. Kill thiếu victim không chứng minh người chơi sống sót. GD15 lấy từ đối chiếu đúng vai trò M04. Giả thuyết yếu đường cần ít nhất 5 mẫu, tỷ lệ GD15 âm từ 60% và trung vị âm. Pha nổi bật cần 5 trận và 65 điểm. Hai tỷ trọng cá nhân cùng từ 25% hoặc cùng dưới hay bằng 15% trong trung bình ít nhất 5 trận đủ dữ liệu gợi ý chủ lực hoặc cánh ít tài nguyên. Các ngưỡng này là giả thuyết thử nghiệm. [Cấu hình](../src/config/scouting.ts) |
| D42 | Tạo báo cáo mới trong một giao dịch Repeatable Read, đóng băng roster, vai trò, tham số và bằng chứng. HLV chốt chính ID đã xem vào hồ sơ cùng owner và đúng đối thủ. Hai yêu cầu khác ID cùng chốt chỉ có một bên thắng. Gửi lại cùng ID trả bản cũ. Ràng buộc khóa ngoại ghép và trigger ngăn thay báo cáo đã gắn. Bước này độc lập với revision xác nhận đội hình M05. |

**D43 · Sửa sau rà soát M06.** Báo cáo `scouting-1.0.1` chỉ hiển thị Riot ID khi checkpoint của cầu thủ cùng HLV xác minh đúng tên, tag, máy chủ và PUUID. Có thể dùng lịch sử của PUUID đã liên kết khi tên mới còn chờ xác minh. Job báo xung đột danh tính yêu cầu HLV sửa hoặc đồng bộ lại. Bản RIOT 1.0.0 có bằng chứng trận cần tạo lại trước lần chốt đầu. Bản đã chốt vẫn đọc được theo ID cũ. Solo/Duo và Flex đều nhận diện slot chưa liên kết bằng PUUID trong phạm vi HLV.

GD15 dùng đối thủ duy nhất cùng vai trò ở phút 15 cho cả năm vai trò. Ngưỡng 15% và 25% áp dụng trên tỷ trọng trung bình trước khi định dạng. Độ tin cậy cho kết quả Flex dùng các mốc mẫu và thời gian của D31. Độ phủ là số trận biết kết quả trên số trận Flex xác minh, trọng số gần đây chỉ tính trên các trận biết kết quả. Seed M06 xác định K/D/A từ cùng chuỗi sự kiện với timeline và dùng mười lượt chọn tướng phân biệt. Khi chạy lại seed, chỉ trận DEMO đúng dấu hiệu của fixture M06 cũ mới được sửa tại chỗ.

**D44 · Danh mục tướng và hồ sơ có trận nhập trước.** M04, M05 và M06 chèn tướng DEMO theo thứ tự ID tăng dần, cùng thứ tự với luồng nhập Data Dragon. PostgreSQL xử lý tranh chấp khóa chính ngay trong câu lệnh chèn và giữ metadata của bản ghi đã có. Khóa HLV của seed scouting dùng `FOR NO KEY UPDATE` để hai lượt scouting của cùng HLV vẫn tuần tự và các seed khác có thể tham chiếu HLV bằng khóa ngoại.

Lịch sử cá nhân, bảo vệ danh tính và ma trận cặp áp dụng cùng quy tắc với M04 và M06. Slot đã gắn player ID thuộc về cầu thủ đó. Slot còn trống được đối chiếu PUUID trong phạm vi HLV. Ma trận vẫn lấy giao hai cửa sổ 50 trận, giữ đúng bên và vai trò. Bằng chứng của các bản đã xác nhận được đọc từ snapshot đã lưu.

## M07 · 09-12-2026

| ID | Quyết định và lý do |
|---|---|
| D45 | Mỗi lần sinh đọc bản xác nhận đội hình M05 và chính báo cáo M06 đã gắn vào hồ sơ. Khi đội hình chưa chốt, server trả 409. Khi chưa có scouting, khác nguồn, khác bộ lọc patch hoặc gặp báo cáo RIOT 1.0.0 có danh tính chưa xác minh, engine vẫn dùng được bằng chứng đội nhà. Bản chốt mới của M05 lưu thêm ID, tên và số trận của từng tướng theo vai trò. Với bản cũ thiếu danh sách này, giao diện báo thiếu và giữ bằng chứng lịch sử. |
| D46 | Bộ luật thử nghiệm `tactics-1.0.0` dùng R01–R07 và R11. Một tín hiệu cần ít nhất 5 trận, độ phủ của hồ sơ từ 60% và mức tin cậy khác INSUFFICIENT. Ngưỡng thử nghiệm là 55 cho khả năng hỗ trợ, 65 cho điểm mạnh, 80 cho điểm áp đảo và 40 trở xuống cho điểm yếu hiệu suất. R02/R03 dùng giả thuyết theo từng người chơi đối thủ và yêu cầu tín hiệu phù hợp từ đội nhà. R04/R05 cần cả điểm cặp quan sát và điểm phối hợp từ 65, cùng độ phủ quan sát từ 60%. Tỷ lệ thắng cấp đội chỉ hiển thị từ các trận Flex đủ năm người của M06. |
| D47 | Chọn một chiến lược chính theo độ tin cậy thấp nhất của các tín hiệu, số trận nhỏ nhất, độ phù hợp, ưu tiên rồi mã luật. Khi cùng một luật có nhiều bộ bằng chứng ngang hạng, so chuỗi bằng chứng theo thứ tự mã ký tự. R07 là gợi ý cân nhắc cấm trước draft và không tranh hướng bản đồ. Năm nhiệm vụ dùng đúng năm starter cùng hướng chính, mỗi nhiệm vụ có điều kiện và dự phòng. Khi thiếu tín hiệu, dùng BASE và ghi rõ chưa đủ mẫu. R08–R10 cần metadata về tuyến trước, loại sát thương và khả năng lao vào. R12 cần lịch sử lượt chọn Fearless trong series. M07 giữ các luật này ngoài bộ luật hoạt động cho đến khi có bằng chứng tương ứng. |
| D48 | Revision chiến thuật độc lập với revision M05. Sinh, sửa và chốt đều thêm một hàng, khóa hồ sơ theo owner, so revision kỳ vọng và giữ bản gốc bên cạnh chỉ dẫn HLV. Một revision đã chốt vẫn mở lại sau lần sinh mới. Bản sinh mới bắt đầu với chỉnh sửa trống. Hook nội bộ nhận đủ mười tướng đã xác nhận theo vai trò cho đúng hồ sơ và phương án. Khi sinh lại, giữ bộ tướng đã xác nhận gần nhất nếu không có dữ liệu mới. HTTP M07 chỉ nhận yêu cầu thao tác chiến thuật. |

## M08 · 09-12-2026

| ID | Quyết định và lý do |
|---|---|
| D49 | Dùng bộ luật cộng đồng `standard-1.0.0` theo A08. Ở bản này bên xanh có lượt đầu. HLV chọn bên nhà khi tạo kịch bản. ID phiên bản luật, bên nhà, đội hình và danh mục được cố định cho cả kịch bản lẫn bản nhân. Các giải áp dụng First Selection 2026 có thể chọn thứ tự draft riêng với bên bản đồ. [Thông báo chính thức của LoL Esports](https://lolesports.com/vi-vn/news/season-start-2026-lol-esports) |
| D50 | Kịch bản RIOT dùng danh mục M03 có phiên bản Data Dragon mới nhất theo bộ số phiên bản. Kịch bản DEMO chỉ dùng 20 ID đã khai báo và có mặt trong bảng tướng. Nếu thiếu tướng để hoàn thành 20 lượt, trả 409. Lưu ID, tên, slug và phiên bản catalog khi tạo. Ảnh DEMO được lưu cục bộ từ Data Dragon 16.24.1 để chạy offline. Ảnh RIOT lấy theo slug và phiên bản đã lưu, có chữ thay thế khi không tải được. [Danh mục Data Dragon 16.24.1](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/champion.json) |
| D51 | Mỗi draft gắn với đúng HLV, hồ sơ và đội hình đã xác nhận. Lượt cấm/chọn có thứ tự, ID tướng duy nhất trong draft và khóa ngoại tới catalog. Phân vai lưu riêng theo bên. Chuyển một tướng sang vai trò đang có tướng sẽ đổi chỗ nếu cả hai đã được gán. Hoàn tác bỏ lượt cuối cùng và phân vai của chính tướng vừa bỏ. Bản nhân có ID mới, revision 0, giữ danh mục, lượt và phân vai. |
| D52 | Khóa dòng draft, so revision và ghi các thay đổi trong một giao dịch. Khi chốt, khóa thêm hồ sơ như M07, ghi phiên bản chiến thuật mới rồi liên kết đúng phiên bản đó với draft. Cần 20 lượt hợp lệ và năm vai trò nhà. Vai trò đối thủ có thể chưa biết, năm tướng đã chọn vẫn được lưu. Hợp đồng M07 tiếp tục đọc được các bản cũ chỉ có hai bảng phân vai đầy đủ. Chốt kịch bản ghi nhận phương án chuẩn bị của HLV. |

## M09 · 09-12-2026

| ID | Quyết định và lý do |
|---|---|
| D53 | `hard-fearless-1.0.0` dùng cùng 20 lượt và thứ tự bên của A08. Mười tướng đã chơi ở mỗi ván trước bị loại khỏi danh mục khả dụng của cả hai bên cho cả cấm lẫn chọn. Lượt cấm thường hết hiệu lực sau mỗi ván. BO1/3/5 giới hạn số ván, HLV tự chọn bên từng ván. Kích thước catalog tối thiểu lần lượt là 20, 40 và 60 để vẫn chơi đủ 20 lượt ở ván cuối. [LoL Esports mô tả khóa của hai đội và 10 lượt cấm thường](https://lolesports.com/en-US/news/fst-2025-primer) |
| D54 | Mỗi series thuộc một hồ sơ đã chốt đội hình, dùng chủ sở hữu, đội nhà và đối thủ của hồ sơ đó. Nhiều series cùng hồ sơ độc lập. Giữ catalog cố định khi tạo. Standard DEMO vẫn dùng 20 ID, Fearless DEMO có 60 ID chính tắc. Fixture bổ sung 40 ID từ [Data Dragon 16.24.1](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/champion.json). |
| D55 | HLV ghi riêng ván thực tế theo thứ tự liên tục, xác nhận bên nhà và 5 ID riêng biệt mỗi bên. Thứ tự trong 5 ID không mang nghĩa phân vai. Sinh, chốt hoặc nhân bản draft chỉ tác động đến kịch bản. Khi thiếu lịch sử, HLV vẫn được mô phỏng với các khóa đã biết. Server trả 409 nếu yêu cầu chốt. |
| D56 | Lưu lịch sử thực chiến thành các phiên bản chỉ thêm, ghi số ván thay đổi và thời điểm server. Hiệu chỉnh có xác nhận riêng. Thay đổi thực sự ở ván n giữ nguyên các ván trước n, yêu cầu xác nhận lại các ván sau n và làm mất hiệu lực các draft phụ thuộc vào lịch sử cũ. Gửi lại cùng hai tập tướng và bên nhà ở revision hiện tại giữ nguyên lịch sử. Các phiên bản trước cùng chiến thuật liên kết vẫn đọc được. Khi sinh lại chiến thuật từ draft đã mất hiệu lực, dùng bối cảnh trước draft cho đến khi có bản draft mới đã chốt. |

## M10 · 10-12-2026

| ID | Quyết định và lý do |
|---|---|
| D57 | `champion-tags-16.24-v1` là bộ nhãn biên tập cho 12 ID tướng. Mỗi mục có vai trò, mở giao tranh, tuyến trước, bảo kê, dọn lính, cơ động, thiên hướng sát thương và giai đoạn. Chỉ áp dụng cho catalog DEMO hoặc Data Dragon cùng patch 16.24. Tướng ngoài phạm vi hiện “Chưa có nhãn”. Các con số thành phần đếm tướng trong phần đã biết. Kit của tướng là cơ sở tham khảo, việc gán nhãn và giai đoạn là lựa chọn của dự án. [Leona](https://www.leagueoflegends.com/en-us/champions/leona/) và [Janna](https://www.leagueoflegends.com/en-us/champions/janna/) |
| D58 | `draft-advice-1.0.0` dùng trọng số A09. Smart Pick xếp cặp tướng–vai trò của starter. Must-Ban dùng bằng chứng Solo/Duo của từng người ở báo cáo scouting tương thích. Nếu nhiều đối thủ có bằng chứng cho cùng tướng, giữ trường hợp xếp cao nhất và hiển thị người cùng vai trò. Máy xét các cách phân vai một-một cho những lượt chọn đang để trống trước khi gợi ý. Vai trò ứng viên cần nhãn phù hợp hoặc trận đã ghi nhận ở vai trò đó. Nút chọn gợi ý gửi lệnh PLAY của lượt đang mở. HLV phân vai riêng. |
| D59 | Kinh nghiệm đạt 10 điểm mỗi trận với tướng theo vai trò, tối đa 100. Tín hiệu phù hợp dùng hướng chính M07. Điểm bổ sung đội hình dùng tỷ lệ nhu cầu đã biết mà ứng viên đáp ứng. Linh hoạt đạt 50 điểm cho một vai trò còn xếp được và 100 cho từ hai vai trò. Điểm chung là trung bình có trọng số của các tín hiệu đã biết. Độ phủ là tổng trọng số ấy. Ví dụ 100 điểm với độ phủ 10% có thể chỉ dựa vào tính linh hoạt. Khi bằng điểm, ưu tiên độ phủ, cỡ mẫu rồi khóa sắp xếp ổn định. Chưa có tập kèo đối đầu nên thành phần matchup luôn để trống. Chi phí cơ hội khi cấm tối đa 20 điểm, tính theo tỷ lệ sử dụng cao nhất trong các bể tướng nhà có mẫu ở vị trí còn mở. |
| D60 | `tactics-1.1.0` giữ bốn lớp và năm nhiệm vụ. R08 và R09 cần đủ nhãn của năm tướng nhà để cảnh báo thiếu tuyến trước hoặc đồng nhất thiên hướng sát thương. R10 cần ít nhất hai tướng địch có nhãn mở giao tranh và một tướng có nhãn cơ động. R12 chỉ xét Fearless với scouting so sánh được, một đối thủ khai báo đúng vai trò và mỗi bên có ít nhất 10 trận vai trò. Mỗi tướng được tính cần từ ba trận, thuộc catalog và còn khả dụng sau khóa thực tế trước ván. Cần ít nhất một lựa chọn có mẫu của đối thủ và đội nhà nhiều hơn ít nhất hai. Chú thích theo vai trò giữ nguyên hướng chính của chiến thuật. |
| D61 | Chốt chiến thuật có draft đã xác nhận sẽ lưu `preparation-1.0.0` cùng revision chiến thuật bất biến. Trong cùng giao dịch, server kiểm tra owner, hồ sơ, đội hình, draft, phân vai, revision và hiệu lực lịch sử. Bản in lấy tên, 20 lượt, khóa series, dự bị và phiên bản từ bản đã lưu. Hiệu chỉnh Fearless sau đó gắn cảnh báo khi mở lại. Bản M09 có draft đã chốt nhưng thiếu phân tích có thể tạo revision cuối mới mà vẫn giữ nguyên bản cũ. Chốt chiến thuật trước draft tiếp tục lưu kế hoạch bốn lớp và chưa tạo bản in cuối. |
