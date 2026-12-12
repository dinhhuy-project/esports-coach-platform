import Image from "next/image";
import type { z } from "zod";
import type { storedRank } from "@/integrations/riot/contracts";
import { formatDateTime } from "@/lib/datetime";

const tierNames: Record<string,string> = {
  IRON:"Sắt",BRONZE:"Đồng",SILVER:"Bạc",GOLD:"Vàng",PLATINUM:"Bạch Kim",
  EMERALD:"Lục Bảo",DIAMOND:"Kim Cương",MASTER:"Cao Thủ",GRANDMASTER:"Đại Cao Thủ",CHALLENGER:"Thách Đấu",
};
const divisions: Record<string,string> = {I:"1",II:"2",III:"3",IV:"4"};
export function RankCard({ rank, queueName }: { rank: z.infer<typeof storedRank> | null; queueName: string }) {
  const entry = rank?.entry;
  const apex = entry && ["MASTER","GRANDMASTER","CHALLENGER"].includes(entry.tier);
  const name = entry ? (tierNames[entry.tier] ?? entry.tier) + (apex ? "" : " "+(divisions[entry.rank] ?? entry.rank)) : null;
  const games = entry ? entry.wins+entry.losses : 0;
  return <section className="rank-card" aria-label={"Hạng "+queueName}>
    <div className="rank-emblem" aria-hidden="true">
      {entry && Object.hasOwn(tierNames,entry.tier)
        ? <Image unoptimized width={84} height={84} alt="" src={"/ranks/"+entry.tier.toLowerCase()+".png"} />
        : <span>—</span>}
    </div>
    <div className="rank-main"><small>{queueName}</small>
      <h2>{name ?? (rank ? "Chưa xếp hạng" : "Chưa đồng bộ hạng.")}</h2>
      {entry && <p>{entry.leaguePoints} LP</p>}
      {rank && <time dateTime={rank.fetchedAt}>{formatDateTime(rank.fetchedAt)}</time>}
    </div>
    {entry && <div className="rank-record"><p><span>{entry.wins}T</span> {entry.losses}B</p>
      <p>Tỷ lệ thắng <strong>{games ? Math.round(100*entry.wins/games)+"%" : "—"}</strong></p></div>}
  </section>;
}
