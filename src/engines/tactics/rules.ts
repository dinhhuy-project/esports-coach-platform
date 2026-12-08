import type { Role } from "@/config/player-analytics";
import type { Focus, RuleMatch } from "./types";

type Rule = Pick<
  RuleMatch,
  "id" | "focus" | "group" | "priority" | "required" | "action" | "condition" | "fallback"
>;
export const thresholds = {
  games: 5,
  coverage: 0.6,
  support: 55,
  strong: 65,
  weak: 40,
  dominant: 80,
} as const;
function strategy(
  id: string,
  focus: Focus,
  priority: number,
  required: string,
  action: string,
  condition: string,
  fallback: string,
): Rule {
  return { id, focus, priority, group: "STRATEGY", required, action, condition, fallback };
}
export const rules = {
  R01: strategy(
    "R01",
    "TEMPO",
    70,
    "Ít nhất ba người nhà mạnh đầu trận và một đối thủ mạnh cuối trận (đều từ 80 điểm).",
    "Tận dụng nhịp mạnh đầu trận.",
    "Chỉ tăng nhịp khi đường gần mục tiêu có quyền di chuyển.",
    "Giữ tài nguyên và chờ nhịp lính kế tiếp.",
  ),
  R02: strategy(
    "R02",
    "BOT",
    85,
    "ADC đối thủ có giả thuyết chủ lực, MID và ADC nhà đủ bằng chứng đầu trận.",
    "Ưu tiên chuẩn bị cánh dưới.",
    "Xác nhận đúng đối thủ chơi ADC và đường giữa, đường dưới có thể đẩy lính.",
    "Nếu mất quyền đẩy, giữ tầm nhìn phòng thủ và trả lính về đường.",
  ),
  R03: strategy(
    "R03",
    "TOP",
    80,
    "TOP đối thủ có điểm yếu GD15, TOP và JUNGLE nhà đủ bằng chứng đầu trận.",
    "Chuẩn bị áp lực cánh trên.",
    "Xác nhận kèo TOP và chỉ di chuyển khi lính cùng tầm nhìn cho phép.",
    "Nếu kèo đổi hoặc thiếu thông tin, rút về bảo vệ đường vào rừng.",
  ),
  R04: strategy(
    "R04",
    "RIVER",
    65,
    "Cặp JUNGLE–MID có ít nhất năm trận cùng vai trò, chỉ số quan sát và phối hợp từ 65.",
    "Phối hợp rừng và giữa để chuẩn bị lối vào sông.",
    "Đường giữa có thể di chuyển trước và hai người cùng đủ tài nguyên.",
    "Bỏ tranh chấp và bảo vệ lối vào phía nhà.",
  ),
  R05: strategy(
    "R05",
    "BOT",
    60,
    "Cặp ADC–SUPPORT có ít nhất năm trận cùng vai trò, chỉ số quan sát và phối hợp từ 65.",
    "Tổ chức nhịp phối hợp của bộ đôi đường dưới.",
    "Bộ đôi cùng có nhịp về hoặc đẩy lính, rừng biết vị trí đe dọa.",
    "Giữ lính gần trụ và lùi nhịp hỗ trợ.",
  ),
  R06: strategy(
    "R06",
    "SCALE",
    50,
    "Ít nhất ba người nhà có điểm cuối trận từ 65 với đủ mẫu.",
    "Giữ tài nguyên cho giai đoạn cuối.",
    "Chỉ đổi mục tiêu khi có đường rút và đủ người nhận lính.",
    "Nhường mục tiêu khó tiếp cận, giữ trụ và đợt lính.",
  ),
  R11: strategy(
    "R11",
    "RIVER",
    55,
    "JUNGLE và SUPPORT có đủ bằng chứng tầm nhìn hoặc mục tiêu từ 65.",
    "Chuẩn bị tầm nhìn trước mục tiêu trung lập.",
    "Kiểm tra quyền đẩy hai đường gần mục tiêu trước khi vào sông.",
    "Cắm mắt phòng thủ từ phía nhà và chờ hội quân.",
  ),
  R07: {
    ...strategy(
      "R07",
      "BALANCED",
      40,
      "Có ứng viên chuyên tướng với đủ mẫu, điểm đe dọa và độ tin cậy.",
      "Đưa tướng sở trường vào danh sách cân nhắc khi cấm.",
      "Kiểm tra lại người chơi, vai trò và giá trị tướng với đội nhà.",
      "Giữ lượt cấm cho mối đe dọa có căn cứ hơn.",
    ),
    group: "DRAFT_NOTE",
  } as Rule,
  fallback: strategy(
    "BASE",
    "BALANCED",
    0,
    "Chưa đủ bằng chứng để ưu tiên một hướng.",
    "Giữ đội hình cân bằng và thu thập thông tin.",
    "Chỉ đổi hướng khi xác nhận được kèo đường, tầm nhìn và người có thể hỗ trợ.",
    "Giữ đường an toàn và dời thời điểm tranh chấp.",
  ),
} satisfies Record<string, Rule>;

export const roleActions: Record<Focus, Record<Role, string>> = {
  TOP: {
    TOP: "Chuẩn bị thế lính để phối hợp rừng.",
    JUNGLE: "Ưu tiên đường tiếp cận cánh trên.",
    MID: "Giữ quyền di chuyển về nửa trên.",
    ADC: "Nhận lính an toàn ở cánh xa.",
    SUPPORT: "Che đường vào phía dưới khi rừng ở xa.",
  },
  BOT: {
    TOP: "Giữ lính và bảo toàn phép bổ trợ ở cánh xa.",
    JUNGLE: "Chuẩn bị đường xuống hỗ trợ bộ đôi.",
    MID: "Theo dõi lối di chuyển từ giữa xuống.",
    ADC: "Sắp thế lính cho nhịp phối hợp.",
    SUPPORT: "Kiểm tra tầm nhìn và đường rút cho ADC.",
  },
  RIVER: {
    TOP: "Báo khả năng rời đường trước khi đội vào sông.",
    JUNGLE: "Chọn lối tiếp cận mục tiêu có thông tin.",
    MID: "Chuẩn bị nhịp đẩy để đi cùng rừng.",
    ADC: "Cân đối đợt lính với thời điểm hội quân.",
    SUPPORT: "Đi cùng đồng đội để mở tầm nhìn.",
  },
  TEMPO: {
    TOP: "Chuẩn bị đợt đẩy đầu tiên có lợi.",
    JUNGLE: "Phối hợp với đường có quyền đi trước.",
    MID: "Tạo nhịp đẩy trước khi hỗ trợ rừng.",
    ADC: "Căn nhịp mua đồ theo thời điểm mục tiêu.",
    SUPPORT: "Mở thông tin cho người di chuyển trước.",
  },
  SCALE: {
    TOP: "Thu lính cánh và giữ đường lui.",
    JUNGLE: "Bảo vệ tuyến di chuyển tới bãi và đường.",
    MID: "Dọn lính trước khi đổi khu vực.",
    ADC: "Ưu tiên nguồn lính an toàn.",
    SUPPORT: "Bảo vệ người nhận tài nguyên và đường rút.",
  },
  BALANCED: {
    TOP: "Ổn định thế lính và báo kèo đường.",
    JUNGLE: "Xác minh quyền đi trước của đường gần nhất.",
    MID: "Báo nhịp lính và khả năng hỗ trợ.",
    ADC: "Giữ vị trí nhận lính an toàn.",
    SUPPORT: "Chuẩn bị tầm nhìn từ khu vực có đồng đội.",
  },
};
