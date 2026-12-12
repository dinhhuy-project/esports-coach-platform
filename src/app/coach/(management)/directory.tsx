"use client";

import Link from "next/link";
import { useId, useState } from "react";

export type DirectoryEntry = {
  id: string; title: string; subtitle: string; href: string; badge?: string;
  tone?: "home" | "opponent" | "neutral";
};
const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("vi");

export function Directory({ entries, label, empty }: { entries: DirectoryEntry[]; label: string; empty: string }) {
  const [query, setQuery] = useState("");
  const input = useId();
  const filtered = entries.filter((entry) => normalized(entry.title+" "+entry.subtitle+" "+(entry.badge??"")).includes(normalized(query.trim())));
  return <div className="directory">
    {entries.length > 0 && <div className="directory-toolbar">
      <div className="directory-search">
        <label className="visually-hidden" htmlFor={input}>Tìm trong {label}</label>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
        <input id={input} type="search" value={query} placeholder="Tìm nhanh…" onChange={(event) => setQuery(event.target.value)} />
      </div>
      <span className="directory-count" role="status">{filtered.length} / {entries.length}</span>
      {query && <button type="button" className="secondary-button" onClick={() => {setQuery(""); document.getElementById(input)?.focus();}}>Xóa tìm kiếm</button>}
    </div>}
    {!filtered.length && <div className="empty-state">
      <span className="empty-symbol" aria-hidden="true">≡</span>
      <p>{entries.length ? "Không có kết quả phù hợp." : empty}</p>
    </div>}
    <ul className="directory-list" aria-label={label}>{filtered.map((entry) => <li key={entry.id}>
      <Link href={entry.href} className="directory-entry" aria-label={entry.title}>
        <span className="entry-avatar" data-tone={entry.tone ?? "neutral"} aria-hidden="true">{entry.title.trim().slice(0,1).toLocaleUpperCase("vi")}</span>
        <span className="entry-copy"><strong>{entry.title}</strong><small>{entry.subtitle}</small></span>
        {entry.badge && <span className="entry-badge" data-tone={entry.tone ?? "neutral"}>{entry.badge}</span>}
        <span className="entry-arrow" aria-hidden="true">↗</span>
      </Link>
    </li>)}</ul>
  </div>;
}
