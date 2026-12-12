"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Calls `redraw` when the element's size actually changes (not on first observation), and
 *  follows the element if it mounts/unmounts conditionally. */
export function useResizeRedraw(ref: RefObject<Element | null>, redraw: () => void): void {
  const redrawRef = useRef(redraw);
  const observed = useRef<{ el: Element; ro: ResizeObserver } | null>(null);
  useEffect(() => { redrawRef.current = redraw; });
  useEffect(() => {
    const el = ref.current;
    if (observed.current?.el === el) return;
    observed.current?.ro.disconnect();
    observed.current = null;
    if (!el) return;
    let last = "";
    const ro = new ResizeObserver(([e]) => {
      const size = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (last && size !== last) redrawRef.current();
      last = size;
    });
    ro.observe(el);
    observed.current = { el, ro };
  });
  useEffect(() => () => { observed.current?.ro.disconnect(); observed.current = null; }, []);
}
