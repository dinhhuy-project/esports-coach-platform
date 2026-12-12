import type { rankedOverview } from "./overview";

type Overview = ReturnType<typeof rankedOverview>;

// Fixed display ceilings, version performance-display-1.0.0.
export function performanceMetrics(data: Overview) {
  const definitions = [
    { key: "kda", label: "KDA", axis: "KDA", max: 6, value: data.kda, count: data.kdaGames, percent: false,
      description: "Tổng hạ gục và hỗ trợ / max(1, tổng lần chết), chỉ dùng trận đủ K/D/A." },
    { key: "kp", label: "Tham gia hạ gục", axis: "KP", max: 1, value: data.killParticipation.mean, count: data.killParticipation.count, percent: true,
      description: "(Hạ gục + hỗ trợ) / tổng hạ gục đội, lấy trung bình các trận đủ dữ liệu." },
    { key: "share", label: "Tỷ trọng sát thương đội", axis: "DMG%", max: 0.5, value: data.damageShare.mean, count: data.damageShare.count, percent: true,
      description: "Sát thương lên tướng / tổng sát thương lên tướng của đội, lấy trung bình theo trận." },
    { key: "dpm", label: "DPM", axis: "DPM", max: 1500, value: data.damagePerMinute.mean, count: data.damagePerMinute.count, percent: false,
      description: "Sát thương lên tướng mỗi phút, lấy trung bình theo trận." },
    { key: "cspm", label: "CSM", axis: "CSM", max: 12, value: data.csPerMinute.mean, count: data.csPerMinute.count, percent: false,
      description: "(Lính đường + quái rừng) / thời lượng phút, lấy trung bình theo trận." },
    { key: "gpm", label: "GPM", axis: "GPM", max: 600, value: data.goldPerMinute.mean, count: data.goldPerMinute.count, percent: false,
      description: "Vàng kiếm được mỗi phút, lấy trung bình theo trận." },
    { key: "vpm", label: "VSPM", axis: "VSPM", max: 2, value: data.visionPerMinute.mean, count: data.visionPerMinute.count, percent: false,
      description: "Vision Score mỗi phút, lấy trung bình theo trận." },
  ];
  return definitions.map((metric) => ({
    ...metric,
    score: metric.value === null ? null : Math.min(100, Math.max(0, metric.value / metric.max * 100)),
  }));
}
