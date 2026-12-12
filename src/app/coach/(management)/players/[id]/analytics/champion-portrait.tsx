import Image from "next/image";
import classes from "@/config/champion-classes.json";

export function ChampionPortrait({ id, size = 32 }: { id: number; size?: number }) {
  if (!Object.hasOwn(classes, id)) return <span aria-hidden="true" className="unknown-portrait">?</span>;
  return <Image unoptimized alt="" className="player-portrait" width={size} height={size} src={`/draft/16.24.1/${id}.png`} />;
}
