# Esports Coach Platform V1.1 — Codex Development Kit

Bộ tài liệu hướng dẫn triển khai, không phải source code ứng dụng. Chỉ LoL PC, không Post-Match Review. Giải nén và chép **nội dung bên trong** vào root repository (bao gồm thư mục ẩn `.agents`). Nếu repo đã có AGENTS.md/docs, đọc và hợp nhất thủ công, không ghi đè mù quáng. Commit bộ hướng dẫn nếu muốn quản lý phiên bản. Mở repo trong Codex; kiểm tra `/skills` hoặc gõ `$esports-milestone` trong CLI/IDE. Nếu chưa thấy skill, mở lại Codex ở đúng root. Dùng prompt First session trong PROMPTS.md, sau đó lần lượt M00–M11. Mỗi milestone tự có checklist và acceptance gates. Sau khi Codex thực hiện xong, kiểm tra PROGRESS.md và test trước khi giao milestone tiếp.

## Files
- AGENTS.md: quy tắc chung.
- .agents/skills: 10 skills instruction-only, repo-local.
- docs/: product spec, architecture, algorithms, decision log.
- PLANS.md, ROADMAP.md, plans/: 12 milestone plans và template.
- PROGRESS.md: trạng thái ban đầu chưa triển khai.
- PROMPTS.md: prompt khám phá, từng milestone, resume/review/fix/release.

## Decisions to verify
Chưa biết repo hiện có hay chưa, hệ điều hành, deadline, API key và hạ tầng. Mặc định đề xuất: một HLV sở hữu workspace, một Riot ID/player, npm nếu repo mới, 17 bảng logic (có thể thêm auth/checkpoint), 50 trận gần nhất, hard Fearless, local Docker dev. Scoring thresholds/weights and champion tactical tags are provisional. Chưa chạy Codex, chưa kiểm thử skill selection trong môi trường của bạn, chưa gọi Riot API hoặc triển khai code. Không bỏ qua bước M00 hoặc các quality gate.

## References
- Codex AGENTS.md: https://developers.openai.com/codex/guides/agents-md
- Codex skills: https://developers.openai.com/codex/skills
- ExecPlan approach: https://developers.openai.com/cookbook/articles/codex_exec_plans
- Riot developer documentation: https://developer.riotgames.com/docs/lol and https://developer.riotgames.com/apis
