import Link from "next/link";

export function TeamTabs({ teams, selected, base, others = false }: {
  teams: { id: string; name: string }[];
  selected: string;
  base: string;
  others?: boolean;
}) {
  const tabs = [...teams, ...(others ? [{ id: "others", name: "Các cầu thủ khác" }] : [])];
  return <nav className="team-tabs" aria-label="Lọc cầu thủ theo đội">
    {tabs.map((team) => <Link key={team.id} href={base + "?team=" + encodeURIComponent(team.id)}
      prefetch={false} scroll={false} aria-current={selected === team.id ? "page" : undefined}>{team.name}</Link>)}
  </nav>;
}
