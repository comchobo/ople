import { type PointerEvent, type RefObject, useRef } from "react";

type Point = { x: number; y: number };

function touchGeometry(touches: Map<number, Point>) {
  const [a, b = a] = touches.values();
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.hypot(b.x - a.x, b.y - a.y),
  };
}

export function usePaperNavigation(
  canvas: RefObject<HTMLCanvasElement | null>,
) {
  const viewport = useRef<HTMLDivElement>(null);
  const touches = useRef(new Map<number, Point>());
  const zoom = useRef(1);

  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "touch" || touches.current.size >= 2) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const sheet = canvas.current;
    if (!sheet || !touches.current.has(e.pointerId)) return;
    const before = touchGeometry(touches.current);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = touchGeometry(touches.current);
    const view = e.currentTarget;
    if (touches.current.size === 1 || !before.distance) {
      view.scrollLeft += before.x - after.x;
      view.scrollTop += before.y - after.y;
      return;
    }

    // Keep the same point on the paper under the moving pinch midpoint.
    const old = sheet.getBoundingClientRect();
    if (!old.width) return;
    zoom.current = Math.min(
      1.5,
      Math.max(0.5, (zoom.current * after.distance) / before.distance),
    );
    sheet.style.width = `${zoom.current * 100}%`;
    const next = sheet.getBoundingClientRect();
    const ratio = next.width / old.width;
    view.scrollLeft += next.left + (before.x - old.left) * ratio - after.x;
    view.scrollTop += next.top + (before.y - old.top) * ratio - after.y;
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    touches.current.delete(e.pointerId);
  }

  function reset() {
    touches.current.clear();
    zoom.current = 1;
    canvas.current?.style.removeProperty("width");
    if (viewport.current) {
      viewport.current.scrollLeft = 0;
      viewport.current.scrollTop = 0;
    }
  }

  return {
    viewport,
    start,
    move,
    end,
    reset,
    cancelTouches: () => touches.current.clear(),
  };
}
