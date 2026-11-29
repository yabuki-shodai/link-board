"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function position() {
      if (!trigger.current || !panel.current) return;
      const rect = trigger.current.getBoundingClientRect();
      const width = panel.current.offsetWidth, height = panel.current.offsetHeight;
      panel.current.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`;
      panel.current.style.top = `${Math.max(12, Math.min(rect.bottom + 5, window.innerHeight - height - 12))}px`;
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    }
    position();
    panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", position); window.removeEventListener("scroll", position, true); };
  }, [open]);
  return <><button ref={trigger} className="icon-button" aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><MoreHorizontal size={19} /></button>{open && createPortal(<div ref={panel} id={id} className="menu-panel" role="group" aria-label={label} onClick={(event) => {
    if (event.target instanceof Element && event.target.closest("button:not(:disabled)")) { trigger.current?.focus(); setOpen(false); }
  }} onKeyDown={(event) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
    if (event.key === "Tab") {
      const controls = panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), select");
      if (!controls?.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { setOpen(false); trigger.current?.focus(); }
    }
  }}>{children}</div>, document.body)}</>;
}
