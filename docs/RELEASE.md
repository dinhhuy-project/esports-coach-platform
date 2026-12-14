# M11 — Vận hành cục bộ và phương án phát hành

## Ranh giới
Stack esports-coach-release tách khỏi stack phát triển. Chỉ app mở 127.0.0.1:4180; PostgreSQL không publish port. Lượt nghiệm thu M11 ban đầu không chạy tunnel/public TLS; yêu cầu sau đó cho phép Quick Tunnel tạm thời, trạng thái thực tế ghi ở phần cuối. Không dùng down -v, db push, reset hoặc restore đè DB hiện hành.

## Khởi động
Cần Docker Desktop Linux engine, Compose và Node 22.23.5/npm 10.9.9 trên host.

    npm run release:init
    npm run release:build
    npm run release:up
    npm run release:seed

Mở http://127.0.0.1:4180/coach. Lấy DEMO_EMAIL/DEMO_PASSWORD từ .env.release; không chụp/commit mật khẩu. Init không ghi đè file đã có. Seed có nhãn DEMO, tạo sáu cầu thủ Flex, đối thủ sáu người và hồ sơ hai queue. Không cần key, không gọi Riot. Tạo hồ sơ RIOT mới vẫn bắt buộc xác minh.

Migrate chỉ chạy prisma migrate deploy trước app/worker. Image ghim digest Node/PostgreSQL, npm ci theo lockfile, build không cần DB thật. Giữ CLI dependencies trong image cho migration/seed/worker, đánh đổi kích thước. Runtime user node, drop capabilities, no-new-privileges. Database owner không có superuser/createdb/createrole; vẫn sở hữu schema để migrate, chưa tách runtime/migration DB roles.

.dockerignore loại secrets/Git/output. Env runtime không thành NEXT_PUBLIC. Người có quyền Docker vẫn xem được environment: giới hạn quyền Docker/đọc file. Dump chứa dữ liệu riêng tư, hash và phiên; giữ ngoài source control, trên ổ có kiểm soát truy cập.

## Worker
Worker dùng SyncService/databaseRateGate, một batch hai trận mỗi lượt, lease/fencing và Retry-After. Chỉ nhận PENDING/PAUSED đến hạn/RUNNING hết lease, không tự retry FAILED. Key trống: idle, vẫn probe DB/heartbeat. Batch kết thúc thử lưu analytics đúng owner/player/queue; lỗi analytics ghi FAILED, không tạo điểm giả. Chưa có hàng đợi retry analytics riêng; HLV có thể đồng bộ lại.
SIGTERM dừng nhận lượt mới sau batch. Kill thì lease cho phép phục hồi. Không cam kết tiến độ khi worker/DB tắt.

    docker compose --env-file .env.release -f compose.release.yaml ps
    docker compose --env-file .env.release -f compose.release.yaml logs --tail=50 app worker migrate
    docker compose --env-file .env.release -f compose.release.yaml stop app worker
    docker compose --env-file .env.release -f compose.release.yaml up -d --wait app worker

Health web chỉ ready/lỗi DB lược bỏ; health worker kiểm tra heartbeat. Không log login body, cookie, key hay upstream body.

## Backup / rehearsal
Dừng ghi trước khi so sánh hai DB. pg_dump có snapshot nhất quán; dừng app/worker giúp source không đổi trong lúc so.

    docker compose --env-file .env.release -f compose.release.yaml stop app worker
    npm run release:backup -- backups/defense.dump
    npm run release:restore-test -- backups/defense.dump
    node scripts/verify-restore.mjs
    docker compose --env-file .env.release -f compose.release.yaml up -d --wait app worker

Dump custom-format/no-owner/no-acl, file tạo độc quyền không ghi đè, binary stream không qua PowerShell redirection. Restore chỉ service restore-db / esports_restore trên tmpfs, không mở port; từ chối nếu đích đã có bảng, không có override/clean/create. verify-restore so SHA-256 từng bảng public sau sắp xếp row JSON, gồm migrations/draft/tactical revisions. Chỉ dùng dump tin cậy: archive có thể thực thi SQL.

Lặp rehearsal: xác minh đúng restore-db tmpfs rồi stop/rm riêng container đó bằng Compose; không xóa db hoặc volume release-data-v1. Recovery thật luôn restore sang DB/volume mới, kiểm chứng rồi mới đổi kết nối sau phê duyệt. Giữ image/schema tương thích, ưu tiên forward-fix; không tự migration down. RPO/RTO chưa cam kết. Lịch backup, retention và bản sao mã hóa ngoài máy cần thiết trước public release.

## HTTPS sau phê duyệt
Chuẩn bị reverse proxy trên host -> 127.0.0.1:4180, giữ Host/Origin, TLS hợp lệ, firewall chỉ web, DB private. deploy/Caddyfile.example dùng domain .invalid tránh vô tình publish. Chưa chạy proxy, mở cổng Internet hoặc xin certificate. Cần chốt domain/host, Riot key được duyệt cho sản phẩm, DNS/TLS, proxy rate/body/time limits, backup ngoài máy và test Secure cookie/Origin qua HTTPS thật. Không tắt Secure cookie cho public HTTP. Loopback Chromium hỗ trợ thử local; ngoài loopback cần HTTPS.

## Kiểm chứng
npm run lint / typecheck / test / test:integration / build và npm run test:e2e -- --workers=1 (lượt nghiệm thu M11). Integration mặc định một worker để giới hạn tranh tài nguyên trên DB test chung; test giao dịch đồng thời bên trong giữ nguyên.
node scripts/release-smoke.mjs đi qua HTTP: roster Flex, scouting, lineup, tactics, Standard, Fearless và bản cuối; lưu đường dẫn trong backups/release-smoke.json. Đây là API+server-page smoke, browser/PDF được kiểm tra riêng bằng Playwright. Bằng chứng thật và checks chưa chạy ở PROGRESS.md; local pass không có nghĩa GitHub CI đã pass.

Nguồn:
- https://nextjs.org/docs/app/guides/self-hosting
- https://docs.docker.com/compose/how-tos/use-secrets/
- https://www.postgresql.org/docs/16/app-pgdump.html
- https://www.postgresql.org/docs/16/app-pgrestore.html

### Lưu ý cấu hình đã kiểm chứng

- .env.release có hai mật khẩu độc lập: RELEASE_ADMIN_PASSWORD chỉ cấp DB bootstrap, RELEASE_DB_PASSWORD cấp role ứng dụng coach_release. Không đổi mật khẩu file khi tái sử dụng volume; thay đổi cần quy trình rotation riêng.
- Worker/seed TypeScript chạy Jiti với export react-server của server-only qua JITI_ALIAS; đây là CLI server tin cậy. Bundle Next và marker ngăn import phía trình duyệt giữ nguyên.
- Worker khỏe khi DB probe/heartbeat hoạt động; key trống được báo idle, không đồng nghĩa đã đồng bộ Riot thật.
- verify-restore đọc dữ liệu mỗi bảng trong bộ nhớ (maxBuffer 64 MiB); rehearsal này dùng DEMO nhỏ, chưa chứng minh restore dữ liệu lớn.
- Base image đã ghim digest, npm dùng lockfile; apt cài OpenSSL từ Debian repository nên build chưa phải bit-for-bit reproducible. Kích thước image nghiệm thu khoảng 1,89 GB; chưa scan lỗ hổng OS.
- Backup ngày 13-12-2026: backups/m11-defense.dump, 196.997 byte; 24 bảng khớp SHA-256 sau restore. Lặp restore từ chối DB đích không rỗng. Không xóa volume để thử lại.

Để thử đồng bộ RIOT trong stack này, cấu hình RIOT_API_KEY trong .env.release rồi recreate app/worker bằng release:up; không thay các mật khẩu đang gắn volume. File .env phát triển không tự được đưa vào image/stack release. Chỉ đồng bộ Riot ID đã biết và có quyền sử dụng; DEMO vẫn tách nguồn.

## Quick Tunnel theo yêu cầu người dùng · 13-12-2026

Người dùng đã cho phép dùng hostname Cloudflare ngẫu nhiên. Chạy trực tiếp tại thư mục project:

    powershell -NoProfile -File .\scripts\start-quick-tunnel.ps1

Script kiểm tra local health, tải cloudflared Windows amd64 2026.12.0 chính thức vào backups/tools (Git ignore), xác minh SHA-256 từ GitHub release metadata rồi chạy foreground tới http://127.0.0.1:4180. Giữ cửa sổ mở; Ctrl+C dừng. Lấy URL https://*.trycloudflare.com từ terminal, thêm /coach và đăng nhập bằng credentials trong .env.release. Không gửi credentials/API key cho người xem thử.

URL đổi khi tạo tunnel mới, không cam kết uptime; dành cho thử nghiệm. DB không mở port. Sau khi có URL phải kiểm tra health, login/session Secure/Origin, ghi dữ liệu và logout qua HTTPS; chưa tính là production deployment đã nghiệm thu.

Trong phiên agent, lệnh tải/khởi động bị hệ thống thực thi chặn bằng "blocked by policy", không có lý do chi tiết. Script chỉ được kiểm tra cú pháp PowerShell, chưa thực thi; chưa có URL và chưa kiểm chứng HTTPS public. Người dùng cần chạy script trực tiếp rồi cung cấp URL để kiểm chứng tiếp. Không lặp lệnh bị chặn bằng cách khác.

Nguồn: https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/


## Nâng cấp R01
Luồng hiện hành có Admin/HLV và bắt buộc giải đấu. Đọc [TOURNAMENT-WORKFLOW.md](TOURNAMENT-WORKFLOW.md) để backup/nâng image, migrate, bootstrap Admin đầu tiên và thao tác. Seed hiện hành tạo 6 home/6 opponent, 120 hồ sơ và hai giải Tự do DEMO có đăng ký riêng Standard/Fearless. Những số liệu 5 opponent/110 profiles ở nhật ký M11 phía trên là bằng chứng lịch sử trước R01, không phải cấu hình seed mới.

release-smoke hiện hành dùng hai preparations ở hai giải khác kiểu draft; RELEASE_SMOKE_ORIGIN chỉ chấp nhận HTTP loopback để tránh gửi credentials ra host ngoài. Khi kiểm chứng image R01 ở stack riêng có thể đặt 127.0.0.1:4181, mặc định vẫn là 4180. Không dùng script này để đăng nhập qua URL Internet tùy ý.

## R02 — Gán tài khoản với đội
Code hiện tại cần 16 migration, mới nhất 20261213004000_match_window (chỉ đổi sync_jobs.requested_count default thành20, giữ dữ liệu cũ). Nâng cấp theo quy trình backup/migrate đã có trước khi mở image mới. Migration thêm coach_id và provenance scouting, giữ owner_id cùng snapshot cũ; backfill HOME hiện có sang HLV cũ. Admin có thể tạo nhiều đội HOME chưa gán, sau đó gán HLV từ Quản lý tài khoản. Xem TOURNAMENT-WORKFLOW.md. Dev đã nâng cấp trong phiên R02; release Docker chưa được tự nâng cấp trong thay đổi này.

Dev đã áp dụng migration cửa sổ20 sau backup trong phiên13-12-2026; Docker release chưa rebuild/deploy/migrate trong thay đổi này. Khi nâng cấp release, vẫn phải backup và chạy đủ16 migration theo runbook.

## Nâng cấp release hiện tại · 13-12-2026
Đã build working tree hiện hành và recreate app/worker trên loopback4180 bằng image99cca7a13ba3. DB esports_release nâng14→16 migration, mới nhất team_assignments và match_window, mặc định đồng bộ20. Hai service healthy và chạy user node, DB không publish port. Bằng chứng chi tiết: plans/RELEASE-UPGRADE.md và PROGRESS.md.

Backup trước migrate: backups/20261213-225631-release.dump (Git ignored), đã phục hồi thử và đối chiếu26 bảng; sau migrate dữ liệu cũ giữ nguyên, chỉ thêm hai cột/backfill theo migration và log migration mới. Staging dùng bản phục hồi riêng đã smoke GET có đăng nhập, không chạy seed hoặc luồng smoke tạo dữ liệu trên release thật. Cổng4181 thử đã dừng; DB phục hồi giữ lại để kiểm chứng.

Kho Docker không còn image40e của container trước nâng cấp; đã giữ image có sẵn3777 bằng tag esports-coach:before-build-20261213-225631, không coi đó là exact rollback của bản40e. Khi cần phục hồi ưu tiên forward-fix; không tự migration down/restore đè DB. Lượt này không bootstrap Admin, không đổi mật khẩu/key, không mở/restart tunnel hoặc nghiệm thu HTTPS public.

## Script Quick Tunnel cập nhật · 13-12-2026
Origin vẫn cố định http://127.0.0.1:4180 của stack release hiện tại. Không cần rebuild Docker chỉ để dùng script host mới.

Kiểm tra release và checksum binary có sẵn, không tải file/khởi động tunnel:

    powershell -NoProfile -File .\scripts\start-quick-tunnel.ps1 -CheckOnly

Khởi động như trước (protocol auto), hoặc ép HTTP/2 nếu mạng chặn UDP/QUIC:

    powershell -NoProfile -File .\scripts\start-quick-tunnel.ps1 -Protocol http2

-Protocol chỉ nhận auto/http2/quic. Giữ cửa sổ mở, lấy URL trycloudflare được CLI in và thêm /coach. Phần tải binary ghim2026.12.0 và checksum giữ nguyên; metadata GitHub chính thức đã đối chiếu lại khớp binary cache. CheckOnly dừng nếu thiếu cache hoặc checksum sai và không tải file. Script báo rõ khi app/DB chưa ready, không đọc/gửi .env.release, key hoặc mật khẩu cho cloudflared.

Đã kiểm tra PowerShell5.1 AST, CheckOnly thực và các lỗi readiness/hash/protocol bằng mock cục bộ, CLI help nhận flag http2. Chưa chạy tunnel thật hay nghiệm thu URL/HTTPS sau bản sửa. Xem PROGRESS.md về giới hạn tool policy.

### Quick Tunnel trả429 trước khi có URL
Nếu log ghi quick tunnel provisioning failed with status429 / Tunnelstore request failed thì dịch vụ Cloudflare từ chối bước cấp tunnel; chưa tới bước kết nối origin. Đổi protocol không sửa được bước này. Chờ vài phút rồi thử lại một lần, không tạo vòng lặp thử liên tục; không có thời gian phục hồi được bảo đảm. Local health ready vẫn có thể bình thường.

Script hiện phân loại lỗi provisioning429 riêng, giữ log trực tiếp, không tự retry và không báo nhầm lỗi origin429 thành lỗi cấp URL. Phần capture stderr đã kiểm tra với PowerShell5.1 để không coi log INFO của native process là lỗi dừng ngay. Nguồn đối chiếu: https://github.com/cloudflare/cloudflared/blob/2026.12.0/cmd/cloudflared/tunnel/quick_tunnel.go . CheckOnly chỉ kiểm tra local/cache, không chứng minh Cloudflare sẽ cấp URL.
