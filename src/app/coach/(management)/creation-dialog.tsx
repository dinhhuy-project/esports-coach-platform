"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";


export function CreationDialog({ title, triggerLabel = title, children }: { title: string; triggerLabel?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  function show() {
    dialog.current?.showModal();
    setOpen(true);
    dialog.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus();
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={show}>
      <span aria-hidden="true">＋ </span>{triggerLabel}
    </button>
    <dialog ref={dialog} className="creation-dialog" data-creation-dialog aria-labelledby={titleId} onClose={() => setOpen(false)}>
      <div className="creation-dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="secondary-button" aria-label={"Đóng popup "+title.toLocaleLowerCase("vi")} onClick={() => dialog.current?.close()}>×</button>
      </div>
      {children}
    </dialog>
  </>;
}

export function closeCreationDialog(form: HTMLFormElement | undefined) {
  form?.closest<HTMLDialogElement>("dialog[data-creation-dialog]")?.close();
}
