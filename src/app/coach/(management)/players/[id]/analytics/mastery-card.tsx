import { formatDateTime } from "@/lib/datetime";
import { InfoTip } from "./info-tip";
import Image from "next/image";
import Link from "next/link";
import type { readPlayer } from "@/modules/players/service";
import { ChampionPortrait } from "./champion-portrait";
import { RefreshAccount } from "./actions";

type Profile = Awaited<ReturnType<typeof readPlayer>>["riotProfile"];

export function MasteryCard({ id, profile, linked, queueId }: {
  id: string; profile: Profile; linked: boolean; queueId: number;
}) {
  return <details open className="panel mastery-panel">

    <summary>Thông thạo tướng · Toàn tài khoản</summary>
    <div className="mastery-help"><InfoTip label="Thông thạo tướng">Ba tướng có điểm thông thạo cao nhất từ Riot trên toàn tài khoản. Cấp và điểm được cập nhật bằng nút bên dưới, dùng chung cho Solo/Duo và Flex.</InfoTip></div>
    <div className="mastery-meta">
      {profile?.summonerLevel != null && <span>Cấp tài khoản <strong>{profile.summonerLevel}</strong></span>}
      {profile && <span>Cập nhật <time dateTime={profile.fetchedAt}>{formatDateTime(profile.fetchedAt)}</time></span>}
    </div>
    {profile?.mastery?.length ? <ol className="mastery-grid" aria-label="Tướng thông thạo cao nhất">
      {profile.mastery.map((champion) => {
        const crest = champion.championLevel >= 10 ? 10 : champion.championLevel >= 4 ? champion.championLevel : 0;
        return <li className="mastery-tile" key={champion.championId}>
          <div className="mastery-emblem">
            <div className="mastery-portrait"><ChampionPortrait id={champion.championId} size={72} /></div>
            <Image unoptimized className="mastery-crest" src={`/mastery/16.24/${crest}.png`}
              width={64} height={64} alt="" />
            <span className="mastery-level" aria-label={"Thông thạo cấp "+champion.championLevel}>{champion.championLevel}</span>
          </div>
          <strong className="mastery-name">{champion.name}</strong>
          <span className="mastery-points"><span aria-hidden="true" className="mastery-gem" />
            {champion.championPoints.toLocaleString("vi-VN")} <small>điểm</small></span>
        </li>;
      })}
    </ol> : <p className="muted">{profile?.mastery ? "Chưa có tướng thông thạo." : "Chưa có dữ liệu thông thạo cho tài khoản này."}</p>}
    <div className="mastery-footer">
      <small>Điểm thông thạo toàn tài khoản</small>
      {linked ? <RefreshAccount id={id} /> : <Link href={"/coach/players/"+id+"?queueId="+queueId}>Đồng bộ tài khoản Riot →</Link>}
    </div>
  </details>;
}
