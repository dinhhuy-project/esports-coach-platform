"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Step = {name:string;state:string;detail:string;href:string|null;action:string};
export function PreparationStepper({steps,current,finished}:{steps:Step[];current:number;finished:boolean}) {
  const [selected,setSelected] = useState(current);
  const step = steps[selected];
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = track.current;
    const active = container?.querySelector('[aria-current="step"]');
    if (!container || !active) return;
    const bounds = container.getBoundingClientRect(), marker = active.getBoundingClientRect();
    container.scrollLeft += marker.left - bounds.left - (bounds.width-marker.width)/2;
  }, [current]);
  return <section className="preparation-progress" aria-label="Tiến trình chuẩn bị trận">
    <div ref={track} className="progress-scroll" tabIndex={0} aria-label="Các mốc chuẩn bị, cuộn ngang để xem">
      <ol className="progress-track">
        {steps.map((s,i) => <li key={s.name} data-state={i === current ? "current" : i < current ? "past" : "future"}>
          <button type="button" aria-current={i === current ? "step" : undefined}
            aria-label={s.name} aria-controls="preparation-step-detail" aria-expanded={selected === i}
            className={selected === i ? "step-selected" : undefined} onClick={() => setSelected(i)}>
            <span className="progress-circle" aria-hidden="true">{i+1}</span>
            <span className="progress-name">{s.name}</span>
            <small>{i === current ? finished ? "Đã hoàn tất" : "Đang thực hiện" : "Xem bước"}</small>
          </button>
        </li>)}
      </ol>
    </div>
    <div className="panel progress-detail" id="preparation-step-detail">
      <div className="row"><h2>{step.name}</h2><span className="muted">{step.state}</span></div>
      <p>{step.detail}</p>
      {step.href ? <Link href={step.href}>{step.action} →</Link> : <p className="muted">Chốt đội hình để tiếp tục.</p>}
    </div>
  </section>;
}
