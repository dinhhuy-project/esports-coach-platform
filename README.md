# Esports Coach Platform

Nền tảng hỗ trợ huấn luyện viên chuẩn bị trước trận theo giải đấu cho Liên Minh Huyền Thoại PC. Admin quản lý tài khoản/giải/luật; HLV quản lý đội và chọn sáu tuyển thủ đủ điều kiện dự giải. Trang chủ dẫn tới không gian HLV và endpoint kiểm tra kết nối PostgreSQL.

## Chạy trên máy phát triển

Cần Node.js 22.23.5 (xem `.nvmrc`), npm 10.9.9 và Docker Engine có Compose. Chạy các lệnh sau từ thư mục gốc.

```sh
npm ci
npm run env:init
docker compose up -d --wait db
npm run db:migrate
npm run dev
```

Mở [trang chủ](http://127.0.0.1:3000). Liên kết trên trang mở kết quả kiểm tra DB. Khi truy vấn thành công, API trả HTTP 200 và `{"status":"ready"}`. Khi kết nối lỗi, API trả HTTP 503, mã `DATABASE_UNAVAILABLE` và `requestId`. Trang chủ vẫn mở được khi DB tạm dừng.

`env:init` lấy mẫu từ `.env.example`, sinh hai mật khẩu riêng bằng bộ sinh số ngẫu nhiên và chỉ tạo `.env` nếu file chưa tồn tại. Giữ lại `.env` khi dùng lại volume phát triển. PostgreSQL dùng mật khẩu tại thời điểm khởi tạo volume. Prisma CLI và Next.js đọc `DATABASE_URL` trên máy chủ. Nếu shell đã đặt biến này cho dự án khác, bỏ biến đó khỏi phiên shell trước khi chạy migration.

| Dịch vụ | Kết nối trên máy | Lưu dữ liệu |
|---|---|---|
| `db` | `127.0.0.1:55432/esports_coach`, user `coach` | Volume `dev-data` |
| `db-test` (profile `test`) | `127.0.0.1:55433/esports_coach_test`, user `coach_test` | `tmpfs`, dữ liệu hết hiệu lực khi container dừng |

`npm run db:status` hiển thị trạng thái migration. Migration đầu tiên thiết lập schema `public` và Prisma ghi lịch sử vào `_prisma_migrations`. Nếu thay đổi schema trong các milestone sau, chạy `npm run db:generate` để cập nhật client. Dừng dịch vụ bằng `docker compose --profile test down` để giữ volume phát triển.

## Kiểm tra

```sh
npm ci
npm run env:init
npm run lint
npm run typecheck
npm test
docker compose --profile test up -d --wait db-test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest kiểm tra HTTP 200/503 và cách tạo URL kiểm thử. Lệnh integration áp dụng migration vào DB test trước khi xác minh tên DB, tài khoản, phiên bản PostgreSQL và lịch sử migration. Playwright khởi động bản build trên `127.0.0.1:4173`, mở trang chủ bằng Chromium và theo liên kết kiểm tra kết nối. Hai bộ test dùng tài khoản và địa chỉ DB test cố định. Hãy để cổng 4173 trống khi chạy E2E.

Workflow [Foundation checks](.github/workflows/ci.yml) chạy các bước này trên Ubuntu với PostgreSQL cục bộ và quyền đọc repository.

## Đăng nhập DEMO

Sau khi áp dụng migration, đặt `DEMO_EMAIL` và `DEMO_PASSWORD` trong môi trường cục bộ hoặc trong file `.env` đã được Git bỏ qua. Dùng email hợp lệ và mật khẩu riêng từ trình quản lý mật khẩu, dài 16–128 ký tự. Chạy `npm run db:seed` cho DB phát triển đã chọn, mở `/coach` và đăng nhập. Lệnh tạo tài khoản cùng một đội nhà có nhãn DEMO. Chạy lại với cùng thông tin sẽ giữ nguyên tên đội đã chỉnh sửa. Để kiểm tra seed trên DB test, dùng `npm run db:seed:test` sau `npm run test:integration`.

Integration test kiểm tra FK cùng chủ, tính duy nhất, lịch sử roster, ghi đồng thời và seed lặp. E2E tự cấp hai HLV riêng trên DB test để kiểm tra phiên, giới hạn đăng nhập và quyền truy cập qua HTTP. Bản production đặt cookie Secure. Quy trình local dùng loopback trên Chromium. Chi tiết các endpoint, mã lỗi và bảng dữ liệu nằm trong [hợp đồng M01](docs/ARCHITECTURE.md#hợp-đồng-đã-triển-khai-ở-m01).

Migration M01 thêm bảng, enum, index và ràng buộc trong một transaction. Khi nâng cấp DB đã có dữ liệu, giữ bản sao lưu và đối chiếu `npm run db:status` trước và sau `npm run db:migrate`. Nếu cần quay lại ứng dụng M00, có thể giữ schema mở rộng. Với dữ liệu M01 đã phát sinh, ưu tiên migration sửa tiếp. Khi cần phục hồi từ backup, khôi phục sang DB riêng và kiểm tra trước khi chuyển kết nối.

## Quản lý đội và cầu thủ

Sau khi đăng nhập tại `/coach`, mở **Đội của tôi** để thêm cầu thủ mới hoặc chọn hồ sơ đã có, khai báo vai trò chính và các vai trò phụ. **Danh sách đội** mở đội nhà và đội khác; HLV chỉ sửa đội nhà, Admin quản lý mọi đội. **Cầu thủ** mở danh bạ để xem đội hiện hành và sửa tên hiển thị. Tạo hồ sơ mới xác minh Riot ID trước khi lưu avatar, cấp và hai hạng; định danh Riot đã tạo không chỉnh sửa qua form.

Rút cầu thủ giải phóng chỗ và lưu thời điểm kết thúc. Có thể thêm lại từ hồ sơ cũ. Đổi vai trò cũng giữ giai đoạn trước trong lịch sử của đội. Đội có thể quản lý hơn sáu thành viên. Vào Giải đấu để chốt đúng sáu người hợp lệ; chỉ danh sách này dùng để sinh đội hình trong hồ sơ chuẩn bị. Xem các mã lỗi và cách kiểm tra qua HTTP trong [hợp đồng M02](docs/ARCHITECTURE.md#hợp-đồng-m02).

## Đồng bộ Riot và danh mục tướng

Áp dụng migration bằng `npm run db:migrate` trên DB phát triển đã chọn, đặt `RIOT_API_KEY` trong môi trường server hoặc file `.env` cục bộ, rồi khởi động lại ứng dụng. Mở **Đồng bộ** tại `/coach/sync` để cập nhật danh mục tiếng Việt từ Data Dragon hoặc chọn hồ sơ cầu thủ. Riot ID của hồ sơ gồm game name, tag line và máy chủ thực tế, ví dụ `VN2`. Hệ thống tra PUUID từ Riot ID.

Trong hồ sơ, chọn tab **Solo/Duo** hoặc **Linh hoạt**, rồi **Đồng bộ lịch sử Riot** để lấy 30–50 trận của hàng chờ đã chọn (mặc định 50). Trang đang mở sẽ gửi lần lượt các lô tối đa hai trận. Trong stack phát triển chỉ chạy web, mở lại hồ sơ và chọn **Chạy lô tiếp theo** khi đến hạn. Stack Docker M11 có worker tiếp tục các lô đến hạn kể cả khi đóng trang; vẫn tôn trọng Retry-After. Nếu khóa hết hạn, cập nhật khóa trên server rồi chọn **Thử lại từ điểm đã lưu**. Hồ sơ hiển thị số trận thực lưu, số thiếu timeline, hạng và năm trận đã nhập gần nhất.

`npm test`, `npm run test:integration` và `npm run test:e2e` dùng fixture hoặc dữ liệu cục bộ. Lệnh riêng `npm run test:riot:live -- --reporter=verbose --disableConsoleIntercept` gọi Riot và Data Dragon thật cho ba Riot ID trên bảng xếp hạng VN, tối đa hai trận mỗi tài khoản mỗi lượt. Lệnh sử dụng PostgreSQL test trên cổng 55433 và dọn workspace vừa tạo. Chi tiết giao thức và giới hạn nằm trong [hợp đồng M03](docs/ARCHITECTURE.md#hợp-đồng-m03).

## Phân tích cầu thủ

Mở **Cầu thủ → hồ sơ cầu thủ → Phân tích theo vai trò**. Chọn nguồn, hàng chờ và vai trò để đọc hồ sơ đã lưu; trang phân tích không còn card nhập cửa sổ/tính lại. Luồng đồng bộ cập nhật hồ sơ phân tích khi hoàn tất. Trang hiển thị mẫu, độ phủ, độ tin cậy và bằng chứng từng trận, tách riêng Solo/Duo và Linh hoạt. Để thử đầy đủ offline và có sẵn hồ sơ DEMO, dùng seed Docker M11 bên dưới.

Để thử bằng dữ liệu tổng hợp trên DB test đã migrate, đặt thông tin đăng nhập DEMO như hướng dẫn phía trên rồi chạy `npx prisma db seed --config prisma.test.config.ts -- --analytics`. Seed analytics lưu sẵn hồ sơ; trong ứng dụng trỏ đến DB đó, mở **Minh · DEMO Flex** và chọn nguồn **DEMO**. Fixture có 7 trận TOP và 5 trận SUPPORT. Chạy lại lệnh giữ nguyên lịch sử đã tạo.

## Phối hợp và đội hình

Mở **Đội nhà → Phối hợp và đội hình**. Chọn nguồn và patch khớp với hồ sơ đã tính ở M04. Chọn vai trò và bấm ô trong ma trận để xem hai cầu thủ đã chơi chung bao nhiêu trận. Tạo hồ sơ từ **Chuẩn bị trận** với giải và hai đội đã đăng ký; mở **Chọn đội hình**, khóa vị trí HLV đã chọn rồi bấm **Sinh đội hình**. Có thể so sánh mọi phương án khả thi theo ba mục tiêu, xem dự bị và chênh lệch trước khi xác nhận. Hồ sơ đã xác nhận mở lại từ mục **Hồ sơ đã lưu**.

Để thử offline trên DB test đã migrate với tài khoản DEMO riêng và đội nhà trống, chạy `npx prisma db seed --config prisma.test.config.ts -- --lineups`. Fixture tạo sáu cầu thủ và 12 trận DEMO. Seed lineups riêng tạo lịch sử mẫu; cần tính hồ sơ qua API profiles trước khi dùng điểm đội hình, hoặc dùng release:seed M11 để chuẩn bị tự động toàn bộ. Trang đội hình chọn nguồn DEMO. Chạy lại seed giữ nguyên roster và lịch sử mẫu đã tạo.

## Phiên bản

| Thành phần | Phiên bản |
|---|---|
| Node.js / npm | 22.23.5 / 10.9.9 |
| Next.js App Router / React | 16.5.0 / 19.3.1 |
| TypeScript / ESLint | 5.9.3 (strict) / 9.39.5 |
| Tailwind CSS / PostCSS | 4.3.5 / 8.5.34 |
| Recharts | 3.11.3 |
| PostgreSQL / Prisma ORM | 16.16 (Alpine) / 7.10.1 |
| Vitest / Vite / Playwright | 5.1.2 / 7.3.8 / 1.65.2 |

Các phiên bản npm trực tiếp nằm trong `package.json`. Dùng `npm ci` để cài đúng cây phụ thuộc trong `package-lock.json`. Xem [tiến độ](PROGRESS.md), [quyết định kỹ thuật](docs/DECISIONS.md) và [đặc tả V1.1](docs/PROJECT_SPEC.md).

## Báo cáo đối thủ

HLV mở đội đối thủ từ danh sách để xem/đồng bộ dữ liệu đã biết, không sửa roster đối thủ. Admin hoặc HLV sở hữu đội quản lý tuyển thủ. Có thể chọn **Chưa rõ vai trò**. Trong hồ sơ cầu thủ, đồng bộ **Solo/Duo** để xem xu hướng cá nhân hoặc **Flex** để tìm trận cả đội chơi cùng bên. Mở **Báo cáo đối thủ**, chọn nguồn, patch và số trận rồi bấm **Tạo báo cáo**. Mở tên tướng hoặc mục bằng chứng để xem các trận và mẫu số.

Để lưu bản đang xem, chọn một hồ sơ chuẩn bị có đúng đối thủ rồi bấm **Chốt bản đang xem**. Có thể tạo hồ sơ chuẩn bị từ **Đội nhà → Phối hợp và đội hình**. Khi mở lại hồ sơ đó, liên kết **Mở báo cáo đối thủ đã chốt** dẫn về đúng phiên bản.

Trên DB test đã migrate và được cấu hình tài khoản DEMO, chạy `npx prisma db seed --config prisma.test.config.ts -- --scouting`. Mở **Sông Hồng · DEMO M06**, chọn nguồn **DEMO**. Bộ mẫu có năm cầu thủ, 16 trận cá nhân và ba trận Flex, trong đó hai trận đủ năm người cùng bên.

## Kế hoạch chiến thuật

Mở **Đội nhà → Phối hợp và đội hình**, chọn hồ sơ chuẩn bị và xác nhận năm người xuất phát. Nếu đã có báo cáo đối thủ, chốt báo cáo vào cùng hồ sơ. Mở **Kế hoạch chiến thuật → Sinh chiến thuật** để xem bằng chứng đội nhà, đối thủ, hướng chính và nhiệm vụ cho từng vai trò.

Trong **Chỉnh chỉ dẫn của HLV**, nhập chiến lược hoặc hướng dẫn riêng theo vai trò, bấm **Lưu chỉnh sửa** rồi **Chốt chiến thuật đã lưu**. **Phiên bản trước** mở lại đúng nội dung từng lần lưu. Có thể sinh bản mới khi có thêm báo cáo. Giao diện giữ riêng nội dung hệ thống và phần HLV chọn. [Quy tắc và giới hạn bằng chứng](docs/DECISIONS.md#m07--09-12-2026)

## Draft Standard

Mở **Đội nhà → Phối hợp và đội hình**, chọn hồ sơ có đội hình đã chốt, rồi vào **Kế hoạch chiến thuật → Mở Draft Studio**. Chọn bên nhà và tạo kịch bản. Bản Standard dùng 20 lượt cấm/chọn theo A08. Mỗi lượt và mỗi lần phân vai được lưu ngay. Mở **Kịch bản trong hồ sơ** để chuyển giữa các bản.

Sau lượt 20, gán năm tướng đội nhà cho năm người đã chốt. Chọn một tướng đang gán cho vai trò khác để đổi chỗ. Có thể để trống vai trò đối thủ. **Chốt draft** lưu kịch bản và tạo một phiên bản chiến thuật từ đúng lượt chọn. **Nhân bản** mở một bản có thể chỉnh tiếp. Với hồ sơ DEMO cũ, chạy lại seed `--lineups` trên DB test như hướng dẫn phía trên để bổ sung danh mục 20 tướng. [Hợp đồng Draft Standard](docs/ARCHITECTURE.md#hợp-đồng-m08)

## Series Fearless

Từ **Draft Studio**, chọn **Thể thức series**, bấm **Tạo series Fearless**, rồi mở ván cần chuẩn bị. **Mở draft ván** tạo một kịch bản. Để ghi các tướng đã chơi, vào **Ghi nhận lượt chọn thực tế** tại ván vừa chơi, nhập năm tướng xanh, năm tướng đỏ và xác nhận. Ván sau hiển thị từng tướng bị khóa cùng số ván và bên đã sử dụng. Nếu thiếu ván trước, draft hiển thị **Chỉ mô phỏng**.

Dùng **Hiệu chỉnh lượt chọn thực tế** khi cần sửa dữ liệu. Đọc tác động hiển thị trước khi lưu. Sau khi sửa, mở lại các ván sau để xác nhận lượt thực tế và tạo kịch bản với lịch sử mới. **Phiên bản lịch sử trước** mở lại bản cũ. Với bộ mẫu M08 đang có 20 tướng, chạy lại seed `--lineups` trên DB test như hướng dẫn ở mục đội hình để bổ sung đủ 60 tướng cho BO5. [Hợp đồng M09](docs/ARCHITECTURE.md#hợp-đồng-m09)

## Gợi ý draft và bản chuẩn bị cuối cùng

Trong **Draft Studio**, đến lượt đội nhà, mở **Phân tích draft** để xem **Must-Ban** ở lượt cấm hoặc **Smart Pick** ở lượt chọn. Mở **Cơ sở tính điểm** để xem trọng số, cỡ mẫu và phần dữ liệu còn thiếu. Độ phủ 10% nghĩa là gợi ý chỉ sử dụng được 10% trọng số. Bấm vào gợi ý sẽ ghi một lượt. HLV vẫn chọn vai trò trong phần phân vai.

Sau khi chốt draft, mở **Xem chiến thuật từ bản draft này**, đối chiếu bốn lớp và vào **Phiên bản hiện tại**. Kiểm tra đúng kịch bản, lưu các chỉnh sửa của HLV rồi chọn **Lưu bản chuẩn bị cuối cùng**. Dùng **In bản chuẩn bị** để in hoặc lưu PDF từ trình duyệt. Liên kết theo phiên bản mở lại đúng bản đã lưu. [Hợp đồng M10](docs/ARCHITECTURE.md#hợp-đồng-m10)

## M11: chạy thử và bảo vệ bằng Docker

Stack này độc lập với DB phát triển, chỉ mở web tại http://127.0.0.1:4180; DB không publish port.

    npm run release:init
    npm run release:build
    npm run release:up
    npm run release:seed

Đăng nhập bằng DEMO_EMAIL/DEMO_PASSWORD trong .env.release. Không cần Riot key để thử sáu cầu thủ Flex, đối thủ và hồ sơ hai queue. Không commit/chụp file này.

[Runbook vận hành, backup và restore](docs/RELEASE.md) · [Kịch bản bảo vệ](docs/DEFENSE.md) · [Review và giới hạn nghiệm thu M11](docs/M11-REVIEW.md). HTTPS công khai mới là phương án, chưa triển khai/kiểm chứng.


## Admin, HLV và giải đấu (R01)

Xem [hướng dẫn nâng cấp, tạo Admin và thao tác từng bước](docs/TOURNAMENT-WORKFLOW.md).

Luồng mới: Admin tạo tài khoản/giải và cấu hình rank + BO + Standard/Fearless → HLV quản lý roster nhiều người → chốt sáu người dự giải → chọn giải và hai đội đã đăng ký → scouting → lineup → chiến thuật → draft → bản chuẩn bị cuối. Hồ sơ cũ giữ đọc/in, không tự gán vào giải. Các hướng dẫn standalone preparation trước R01 được thay bằng luồng này.

Giới hạn dữ liệu hiện tại: mọi lần đồng bộ/phân tích/scouting/synergy/đội hình mới dùng tối đa **20 trận**. Đồng bộ UI luôn lấy20 cho hàng chờ đang chọn. Nếu job cũ báo WINDOW_CHANGED, tạo lần đồng bộ mới; không tiếp tục job trên20 trận. Báo cáo hoặc phương án chưa chốt dùng cửa sổ cũ cần sinh lại trước khi chốt. Dữ liệu trận đã lưu và bản chuẩn bị đã chốt không bị xóa hay sửa ngược.
