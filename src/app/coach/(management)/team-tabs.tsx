"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function TeamTabs({ teams, selected, base, others = false }: {
  teams: { id: string; name: string }[];
  selected: string;
  base: string;
  others?: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({ overflow: false, previous: false, next: false });
  const tabs = [...teams, ...(others ? [{ id: "others", name: "Các cầu thủ khác" }] : [])];

  useEffect(() => {
    const element = viewport.current, content = track.current;
    if (!element || !content) return;
    const update = () => {
      const remaining = element.scrollWidth - element.clientWidth - element.scrollLeft;
      const next = { overflow: element.scrollWidth > element.clientWidth + 1, previous: element.scrollLeft > 1, next: remaining > 1 };
      setRange(current => current.overflow === next.overflow && current.previous === next.previous && current.next === next.next ? current : next);
    };
    const revealSelected = () => {
      const active = content.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const box = active.getBoundingClientRect(), windowBox = element.getBoundingClientRect();
      if (box.left < windowBox.left) element.scrollLeft -= windowBox.left - box.left;
      else if (box.right > windowBox.right) element.scrollLeft += box.right - windowBox.right;
    };
    const observer = new ResizeObserver(() => { revealSelected(); update(); });
    observer.observe(element);
    observer.observe(content);
    element.addEventListener("scroll", update, { passive: true });
    const frame = requestAnimationFrame(() => {
      revealSelected();
      update();
    });
    return () => { cancelAnimationFrame(frame); observer.disconnect(); element.removeEventListener("scroll", update); };
  }, [selected, teams, others]);

  function move(direction: number) {
    const element = viewport.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  return <nav className="team-tabs" aria-label="Lọc cầu thủ theo đội">
    {range.overflow && <button type="button" className="team-tabs-arrow" aria-label="Các đội trước" disabled={!range.previous} onClick={() => move(-1)}>‹</button>}
    <div className="team-tabs-viewport" ref={viewport}>
      <div className="team-tabs-track" ref={track}>
        {tabs.map(team => <Link key={team.id} href={base + "?team=" + encodeURIComponent(team.id)}
          title={team.name} prefetch={false} scroll={false} aria-current={selected === team.id ? "page" : undefined}>{team.name}</Link>)}
      </div>
    </div>
    {range.overflow && <button type="button" className="team-tabs-arrow" aria-label="Các đội tiếp theo" disabled={!range.next} onClick={() => move(1)}>›</button>}
  </nav>;
}
