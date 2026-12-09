import { capabilities, capabilityLabels, damageTypes, phases } from "@/config/draft-advice";
import type { Composition } from "@/engines/draft/composition";

export function CompositionView({ title, team }: { title: string; team: Composition }) {
  return (
    <section className="item">
      <h3>{title}</h3>
      <p>
        Đã gán {team.assigned.length}/5 vai trò{team.assigned.length > 0 && " · " + team.assigned.join(", ")}.
        Có nhãn cho {team.known}/{team.picked} tướng đã chọn.
      </p>
      {!!team.unknown.length && (
        <p>Chưa có nhãn phù hợp patch · {team.unknown.map((id) => "#" + id).join(", ")}</p>
      )}
      {team.known > 0 ? (
        <>
          <p>{capabilities.map((k) => capabilityLabels[k] + " " + team.traits[k]).join(" · ")}</p>
          <p>Thiên hướng sát thương · {damageTypes.map((k) => k + " " + team.damage[k]).join(" · ")}</p>
          <p>Giai đoạn thuận lợi · {phases.map((k) => k + " " + team.phases[k]).join(" · ")}</p>
          <small>Số tướng có từng nhãn trong phần đã biết.</small>
        </>
      ) : (
        <p>Chưa đủ nhãn để phân tích thành phần.</p>
      )}
    </section>
  );
}
