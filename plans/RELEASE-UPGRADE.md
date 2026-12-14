# Nâng bản release cục bộ · 13-12-2026
Phạm vi: build working tree hiện tại, sao lưu release, migrate14→16, chạy lại app/worker nội bộ và kiểm tra. Không reset/seed/restore đè dữ liệu thật, không tunnel/public/cost/commit.
Prerequisite: Compose config hợp lệ, DB healthy/private,14 migration; không có nhiều HOME cùng owner gây lỗi backfill. Image gốc40e của container cũ không còn trong image store; giữ image có sẵn3777 bằng tag before-build-20261213-225631, tránh tuyên bố exact rollback.
1. Build mới trước khi ngắt dịch vụ.
2. Stop app/worker, snapshot/binary backup exclusive vào backups (ignored).
3. Restore archive vào DB mới có tên riêng trên service restore-db hiện hữu, giữ nguyên DB restore cũ. So hash mọi bảng.
4. Thử migrate archive phục hồi bằng image mới; đối chiếu dữ liệu chuẩn hóa chỉ bỏ hai cột mới và migration log mới.
5. Migrate release bằng image mới; xác nhận16 migration, DEFAULT20, hash dữ liệu cũ. Không mở DB port.
6. Recreate app/worker cùng image, health/read-only smoke nội bộ. Không chạy seed hoặc smoke tạo dữ liệu vào release thật. Ghi command/kết quả thật vào PROGRESS.
Recovery: giữ dump và image tag. Khi lỗi không chạy migrate down/reset hoặc restore đè; ưu tiên forward-fix, bảo toàn volume. Nếu migration dừng phải ghi rõ bước và trạng thái app.
Status: VERIFIED cho nâng cấp release cục bộ. Không phải nghiệm thu HTTPS public.

## Evidence
- npm run release:build: npm ci lockfile/Prisma generate/Next build strict TS thành công; image sha256:99cca7a13ba34975182166527e940f95d5f793485b5bcf16cd74a1eb776ef25c.
- Stop app/worker; snapshot26 bảng; npm run release:backup -- backups/20261213-225631-release.dump thành công218940 byte, SHA256 BB2CBCAB716E7503F35B9066961FD821C0A87D42114E9ECC9534DA311D2947E3.
- Restore vào release_verify_20261213_225631 mới trên restore-db: hash26 bảng khớp; DB esports_restore cũ giữ nguyên.
- Migrate thử bằng image mới:16 migration/default20, hash dữ liệu gốc giữ nguyên, backfill HOME đúng. Staged app127.0.0.1:4181/Riot key trống: login/logout, GET teams/players/tournaments và các trang quản lý/chi tiết/analytics đều200.
- docker compose --env-file .env.release -f compose.release.yaml run --rm --no-deps migrate: áp dụng team_assignments/match_window trên esports_release; after xác nhận16/default20/26 bảng giữ nguyên.
- npm run release:up đạt: app và worker cùng image mới, user node, healthy. migrate status up-to-date.
- Release GET health/coach200; DB không publish5432, app chỉ127.0.0.1:4180. Image không chứa .env/.env.release.
- Staging app dừng; DB phục hồi mới giữ lại, không reset/xóa volume hoặc seed dữ liệu thật.
- Không rerun full domain/E2E trên release thật; không public tunnel/HTTPS, không CLI bootstrap/đổi password, không OS vulnerability scan. Không chạy script release-smoke tạo preparation vào DB thật.
