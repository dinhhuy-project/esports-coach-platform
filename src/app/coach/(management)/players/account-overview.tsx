import type { readPlayer } from "@/modules/players/service";
import { AccountAvatar } from "./account-avatar";
import { RankCard } from "./rank-card";
import { RefreshAccount } from "./[id]/analytics/actions";

export type AccountPlayer = Pick<Awaited<ReturnType<typeof readPlayer>>, "id" | "puuid" | "riotProfile" | "soloRank" | "flexRank">;

export function AccountOverview({ player }: { player: AccountPlayer }) {
  return <section className="panel account-overview" aria-label="Tài khoản và xếp hạng">
    <div className="account-ranks">
      <AccountAvatar key={player.riotProfile?.profileIconId ?? "missing"}
        iconId={player.riotProfile?.profileIconId ?? null} level={player.riotProfile?.summonerLevel ?? null} />
      <RankCard rank={player.soloRank} queueName="Solo/Duo" />
      <RankCard rank={player.flexRank} queueName="Linh hoạt" />
    </div>
    <div className="account-overview-footer">
      {player.puuid ? <RefreshAccount id={player.id} label="Cập nhật tài khoản Riot" /> : <small className="muted">Đồng bộ Riot để lấy thông tin tài khoản.</small>}
    </div>
  </section>;
}
