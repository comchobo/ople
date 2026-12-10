"use client";

import { Eraser, Redo2, Search, Undo2 } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { InkPoint, InkStroke, Plan, PlanInk } from "@/api/core";
import { usePaperNavigation } from "@/hooks/planner/use-paper-navigation";
import {
  boundsOf,
  loadPaperFonts,
  packPaths,
  paintPaper,
  paintStroke,
  paperWidth,
  repaintErased,
  sheetPaths,
} from "@/hooks/planner/worksheet-paper";

const penWidths = [
  { label: "가는 선", weight: 0.5, strokeWidth: 1.6 },
  { label: "기본 선", weight: 1, strokeWidth: 3.2 },
  { label: "굵은 선", weight: 1.5, strokeWidth: 5.6 },
];

function near(p: InkPoint, a: InkPoint, b: InkPoint) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t =
    dx || dy
      ? Math.max(
          0,
          Math.min(
            1,
            ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy),
          ),
        )
      : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= 7;
}

export function PlanCanvas({
  plan,
  save,
}: {
  plan: Plan;
  save: (ink: PlanInk) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paper = useRef<ReturnType<typeof paintPaper> | null>(null);
  const gesture = useRef<{
    id: number;
    before: PlanInk;
    ink: PlanInk;
    path: InkStroke;
    erase: boolean;
    painted: number;
    removed: InkStroke[];
  } | null>(null);
  const navigation = usePaperNavigation(canvas);
  const [paperHeight, setPaperHeight] = useState<number>();
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const [erasing, setErasing] = useState(false),
    [weight, setWeight] = useState(1);
  const [undo, setUndo] = useState<PlanInk[]>([]),
    [redo, setRedo] = useState<PlanInk[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (plan.ink && paper.current?.ink === plan.ink) return;
    let active = true;
    void loadPaperFonts(plan)
      .then(() => {
        if (active && canvas.current && !gesture.current) {
          paper.current = paintPaper(canvas.current, plan);
          setPaperHeight(paper.current.height);
        }
      })
      .catch(() => {
        if (active) {
          paper.current = null;
          setError("플랜을 그리지 못했어요. 펜 편집을 다시 열어 주세요.");
        }
      });
    return () => {
      active = false;
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [plan]);

  function paintGesture(
    target: HTMLCanvasElement,
    g: NonNullable<typeof gesture.current>,
  ) {
    const ctx = target.getContext("2d");
    if (!ctx || !paper.current) return;
    if (g.erase) {
      repaintErased(ctx, g.ink, paper.current.height, g.removed);
      g.removed = [];
    } else if (g.painted < g.path.length) {
      paintStroke(ctx, g.path.slice(Math.max(0, g.painted - 1)));
      g.painted = g.path.length;
    }
  }

  function draw(e: PointerEvent<HTMLCanvasElement>) {
    const target = e.currentTarget;
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || !paper.current || e.pointerType !== "pen")
      return;
    const rect = target.getBoundingClientRect(),
      scale = paperWidth / rect.width;
    const samples = e.nativeEvent.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [e]) {
      const p = {
        x: Math.min(
          paperWidth,
          Math.max(
            0,
            Math.round((sample.clientX - rect.left) * scale * 10) / 10,
          ),
        ),
        y: Math.min(
          paper.current.height - 6,
          Math.max(
            0,
            Math.round((sample.clientY - rect.top) * scale * 10) / 10,
          ),
        ),
        pressure: Math.min(1, Math.round(sample.pressure * weight * 100) / 100),
      };
      const prev = g.path.at(-1) ?? p;
      if (g.erase) {
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / 7),
        );
        for (let i = 1; i <= steps; i++) {
          const at = {
            ...p,
            x: prev.x + ((p.x - prev.x) * i) / steps,
            y: prev.y + ((p.y - prev.y) * i) / steps,
          };
          g.ink.strokes = g.ink.strokes.filter((path) => {
            const box = boundsOf(path);
            if (
              at.x + 7 < box.left ||
              at.x - 7 > box.right ||
              at.y + 7 < box.top ||
              at.y - 7 > box.bottom
            )
              return true;
            if (!path.some((b, j) => near(at, path[j - 1] ?? b, b)))
              return true;
            g.removed.push(path);
            return false;
          });
        }
        g.path[0] = p;
      } else if (
        g.path.length < 2048 &&
        (!g.path.length || prev.x !== p.x || prev.y !== p.y)
      )
        g.path.push(p);
    }
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (gesture.current === g) paintGesture(target, g);
      });
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (g.erase && g.ink.strokes.length === sheetPaths(g.before).length) return;
    const value = packPaths(g.before, g.ink.strokes);
    const count = value.strokes.reduce((n, s) => n + s.length, 0);
    if (
      commit &&
      count <= 64000 &&
      value.strokes.length <= 10000 &&
      paper.current
    ) {
      setError("");
      setUndo((h) => [...h.slice(-19), g.before]);
      setRedo([]);
      paintGesture(e.currentTarget, g);
      paper.current = { ...paper.current, ink: value };
      save(value);
    } else {
      if (commit)
        setError(
          "저장할 수 있는 획이 가득 찼어요. 일부를 지운 뒤 다시 그려 주세요.",
        );
      paper.current = paintPaper(e.currentTarget, { ...plan, ink: g.before });
    }
  }
  function history(back: boolean) {
    const stack = back ? undo : redo,
      next = stack.at(-1),
      current = paper.current;
    if (!next || !current || !canvas.current) return;
    if (back) {
      setRedo([...redo, current.ink]);
      setUndo(stack.slice(0, -1));
    } else {
      setUndo([...undo, current.ink]);
      setRedo(stack.slice(0, -1));
    }
    paper.current = paintPaper(canvas.current, { ...plan, ink: next });
    save(next);
  }
  return (
    <section aria-label="펜 편집">
      <fieldset className="mb-3 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <legend className="sr-only">편집 도구</legend>
        <fieldset
          aria-label="필기 도구"
          className="inline-flex items-center rounded-xl border border-rule bg-sheet p-1"
        >
          {penWidths.map((pen) => (
            <button
              key={pen.weight}
              type="button"
              className="ink-tool"
              title={pen.label}
              aria-label={pen.label}
              aria-pressed={!erasing && weight === pen.weight}
              onClick={() => {
                setWeight(pen.weight);
                setErasing(false);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="24"
                height="24"
                aria-hidden="true"
              >
                <path
                  d="M3 15 Q7 15 11 12 T21 9"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth={pen.strokeWidth}
                />
              </svg>
            </button>
          ))}
          <button
            type="button"
            className="ink-tool"
            aria-label="지우개"
            title="지우개"
            aria-pressed={erasing}
            onClick={() => setErasing(!erasing)}
          >
            <Eraser size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-rule" />
          <button
            type="button"
            className="ink-tool"
            aria-label="되돌리기"
            title="되돌리기"
            disabled={!undo.length}
            onClick={() => history(true)}
          >
            <Undo2 size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ink-tool"
            aria-label="다시 실행"
            title="다시 실행"
            disabled={!redo.length}
            onClick={() => history(false)}
          >
            <Redo2 size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </fieldset>
      </fieldset>
      <p className="mb-3 text-sm text-muted-ink">
        펜으로 쓰고, 한 손가락으로 이동하세요. 두 손가락을 벌리거나 오므리면
        배율이 바뀌어요.
      </p>
      {error && (
        <p role="alert" className="notice-error mb-3">
          {error}
        </p>
      )}
      <div className="sheet relative overflow-hidden">
        <div
          ref={navigation.viewport}
          className="max-h-[75dvh] w-full touch-none overflow-auto overscroll-contain"
          style={{
            aspectRatio: `${paperWidth} / ${paperHeight ?? paperWidth}`,
          }}
          onPointerDown={(e) => {
            if (!gesture.current) navigation.start(e);
          }}
          onPointerMove={navigation.move}
          onPointerUp={navigation.end}
          onPointerCancel={navigation.end}
          onLostPointerCapture={navigation.end}
        >
          <canvas
            ref={canvas}
            aria-label={`${plan.title} 편집 캔버스`}
            className="mx-auto block w-full max-w-none"
            onPointerDown={(e) => {
              if (gesture.current || !paper.current) return;
              const target = e.currentTarget;
              if (e.pointerType !== "pen" || (e.button !== 0 && e.button !== 5))
                return;
              navigation.cancelTouches();
              const before = paper.current.ink,
                path: InkStroke = [],
                erase = erasing || e.button === 5;
              const strokes = sheetPaths(before);
              gesture.current = {
                id: e.pointerId,
                before,
                path,
                erase,
                painted: 0,
                removed: [],
                ink: {
                  ...before,
                  lettering: undefined,
                  strokes: erase ? strokes : [...strokes, path],
                },
              };
              e.preventDefault();
              target.setPointerCapture(e.pointerId);
              draw(e);
            }}
            onPointerMove={draw}
            onPointerUp={(e) => finish(e, true)}
            onPointerCancel={(e) => finish(e, false)}
            onLostPointerCapture={(e) => finish(e, false)}
          />
        </div>
        <button
          type="button"
          className="control absolute top-1 right-1 size-11 border-transparent bg-transparent p-0 hover:bg-transparent"
          aria-label="100% 배율로 복원"
          title="100% 배율로 복원"
          onClick={navigation.reset}
        >
          <span className="flex size-8 items-center justify-center rounded-lg border border-control-border bg-sheet shadow-sm hover:bg-paper">
            <Search size={17} strokeWidth={1.8} aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}
