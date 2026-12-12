"use client";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function InfoTip({ label, children }: { label: string; children: string }) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{left:number;top:number;width:number} | null>(null);
  function show() {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(300, window.innerWidth - 24);
    setPosition({width,left:Math.max(12, Math.min(box.left,window.innerWidth-width-12)),
      top:box.bottom+8});
  }
  return <span className="info-tip" onMouseEnter={show} onMouseLeave={() => setPosition(null)}>
    <button ref={trigger} type="button" className="info-trigger" aria-label={"Thông tin "+label}
      aria-describedby={position ? id : undefined}
      onFocus={show} onBlur={() => setPosition(null)}
      onClick={(event) => {event.preventDefault();setPosition(null);if(!position)show();}}
      onKeyDown={(event) => {if(event.key==="Escape")setPosition(null);}}>
      <span aria-hidden="true">i</span>
    </button>
    {position && createPortal(<div id={id} role="tooltip" className="info-tooltip"
      style={position} onMouseEnter={show} onMouseLeave={() => setPosition(null)}>
      {children}
    </div>,document.body)}
  </span>;
}
