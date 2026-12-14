# Ma trận Linh hoạt và nhóm2–5 người · 14-12-2026
Theo yêu cầu mới, giữ nguyên Solo/Duo420 và thêm tab Flex440 với các tổ hợp đồng đội cùng bên, tổng2–5 người. Ví dụ2+1/3+2 chỉ là cách chia hai nhóm, không khóa vào vài mẫu. Không đưa sáu người cùng vào trận LoL5v5, không phân tích đối đầu/live hoặc tự thay snapshot đã xác nhận.
Prerequisite: M04/M05, data440 đã được M03 hỗ trợ, window20, roster tối đa6 hoặc sáu người của registration. Working tree có nhiều thay đổi đã xác minh: giữ nguyên; release đang chạy không tự deploy/reset.

## Contract và công thức version1
- FlexContext riêng read-only, source/patch/asOfUTC, queue440, limit20; đọc raw histories và intersection latest20/player, không đọc cache Solo hoặc ghi player_synergies (unique key cũ không có queue).
- Nhóm A/B disjoint, union2–5, vai trò phân biệt và thuộc eligibleRoles. Hoán đổi A/B không đổi điểm.
- Quan sát chỉ từ trận cả union hiện diện cùng bên/đúng vai trò/trong cửa sổ từng người, đã kết thúc; max20/distinct IDs. Kill/objective usable credits phải thuộc đội; numerator có ít nhất1 người từ mỗi nhóm, denominator sự kiện đội có credit rõ.
- Observed heuristic weights30 adjustedWR/35 cross-kills/35 cross-objectives, chỉ dùng khi coverage>=60%. Không suy đoán party/premade, không xác suất thắng. Nêu rõ grouping-size bias, chỉ so cùng kiểu nhóm.
- Ước lượng là mean cross-pair style predictions của profile440, không dùng prior50; coverage>=60%, thiếu thì null. Blend alpha=n/(n+10). Confidence5/15/30 + downgrade coverage/recency; predicted-only LOW.
- Không đổi generator420 hoặc confirmed lineup/scouting/draft/tactical snapshots. Flex hỗ trợ HLV đánh giá tổ hợp, không tự chốt đội hình.
- UI tabchỉ load branch tương ứng; source/patch/prep giữ qua tab. Flex role selectors, các cách chia với tổng<=5, bảng tổ hợp và chi tiết nguồn/mẫu/credit/đóng góp. Không đủ dữ liệu hiển thị thật, không DEMO fallback.
- API/private page kiểm tra actor/team/preparation và nested IDs. Không tin player IDs do client cung cấp.

## Files/gates
Pure engine/config/types mới; evidence shared loader thêm queue param default420; Flex service/API/page/component/CSS; tests unit/integration/E2E deterministic fixture.
Gates: all splits2–5, A/B symmetry, duplicate IDs/roles/opposing side, incomplete roster, missing credits/null, unknown result, future/old data, cap20/source/queue, estimates versus observed, IDOR/nested prep, no write to old cache/snapshots; lint/typecheck/unit/integration/build/E2E.
Không migration dự kiến (analysis không persist), không gọi Riot live hoặc sửa DB thật. Rollback chỉ thay đổi mới; giữ dữ liệu và snapshots.
Status: VERIFIED cục bộ; không deploy release/public.

## Evidence/outcomes
- Unit85/85,17files; gồm6 engine tests (mọi split2–5, symmetry, oracle bitmask, known weighted score, opposing/roles/duplicates/future/cap20, nulls/coverage/recency) và unit legacy-service guard.
- Integration77/77,15files,72.86s; sau extract cấu hình chạy lại Flex+lineup6/6,10.13s. Flex source/queue/patch, cache/confirmation unchanged, cap20, owner/private prep/roster>6/role drift.
- Full E2E21/21,1.8m trên bản trước thông báo lỗi trạng thái; build cuối bổ sung alert cho registration drift/legacy, E2E Flex cuối kiểm tra thêm các nhánh, đạt1/1,9.8s (chi tiết ở PROGRESS). API nested private prep404 dù actor có thể đọc public team, unknown playerIds422, direct links/filter/mobile/empty data và chuyểnSolo đúng.
- Typecheck/lint/build/diff checks đạt; không migration mới, test DB16 đã đủ. Không real Riot smoke/DB thật/reset/release rebuild/public/commit.
- Test sai đầu tiên orderBy id trên composite-PK PlayerSynergy đã sửa theo playerA/playerB/roles. Alert selector scoped main để tránh Next announcer. Không tắt trigger tạo prep thiếu giải: E2E xác nhận DB từ chối đúng, unit mock kiểm tra read guard cho bản legacy đã tồn tại.
- Đã xem screenshot mobile, bảng cuộn riêng để giữ chi tiết không bị đẩy quá xa. Công thức và khả năng missing/estimate chỉ là heuristic.


## UI follow-up · Hàng chờ và năm vị trí
Theo yêu cầu tiếp theo: bỏ dropdown vai trò/kiểu nhóm; hàng cầu thủ cuộn ngang, năm ô TOP/JUNGLE/MID/ADC/SUPPORT. Chọn ưu tiên primaryRole, rồi eligibleRoles còn trống theo thứ tự cấu hình; không tự dồn người đã chọn sang vai trò khác. Trùng hết vai trò thì khóa cầu thủ, đủ5 khóa người ngoài; người đã chọn luôn có thể bỏ, qua hàng chờ hoặc ô vị trí. Phân tích tự động mọi cách chia của đúng các cầu thủ đã chọn (2–5), nhóm đối xứng chỉ hiện một lần, gom theo kiểu chia để tránh so điểm khác kích thước. Không lưu/chốt lineup, không đổi engine/API/quyền. Kiểm tra E2E primary/secondary/trùng vai trò/đủ5/bỏ-thay/empty/reload/mobile, lint/typecheck/build và engine tests.

Kết quả UI follow-up: lint/typecheck/build PASS; engine unit6/6; Flex E2E1/1 trên build cuối (11.4s). Screenshot desktop/mobile, no horizontal page overflow; regression primary/secondary/collision/full5/remove/swap/keyboard và15 phân hoạch đạt. Không backend/schema/migration/deploy; không chạy lại toàn bộ suite hoặc Riot live trong lượt UI. Chi tiết PROGRESS FLEX-UI.


## UI revision · Popup chọn theo lane và phân tích chủ động
Yêu cầu mới thay thế hàng chờ ngoài màn và auto-fill: chỉ năm ô lane có icon vị trí (public/positions), mỗi ô mở popup riêng lọc eligibleRoles. Mỗi trang tối đa5 người, trước/sau disable ở đầu/cuối; trên mobile cuộn trong popup. Hiển thị avatar/cấp/Riot ID từ stored account snapshot, thiếu thì placeholder, không gọi Riot mới. Không chọn một người ở hai lane, cho đổi/bỏ; đủ5 vẫn đổi trong chính lane. Phân tích chỉ qua nút enable từ2 lane; mọi sửa roster đang chọn xóa kết quả cũ. Dùng dialog chung (focus/Escape/scroll lock).
Thay đổi: flex-matrix/lane-picker/CSS; FlexContext thêm identity optional (giữ fixtures cũ), service đọc account metadata owner-scoped chỉ trên IDs trong roster đã được phép; không PUUID/mastery/rank payload. Không schema/migration/cache write. Gates: lint/typecheck/build/unit, Flex integration và E2E; pagination6 ứng viên/5 card, eligibility/duplicate, avatar/level/RiotID, close/select/Escape, min2/explicit analyze/stale clear, mobile screenshots, snapshot/IDOR regressions. Chưa coi VERIFIED trước khi có kết quả.

Kết quả UI revision: VERIFIED cục bộ. Lint/typecheck/build PASS; unit85/85; Flex integration2/2 (5.87s); Flex E2E1/1 (17.2s), screenshot popup desktop/mobile đã xem. Không full integration/E2E/live Riot/release rebuild/deploy trong lượt này; D124 và PROGRESS ghi contract/evidence cụ thể.
