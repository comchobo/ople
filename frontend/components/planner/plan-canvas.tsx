"use client";

import { Eraser, Hand, PenLine } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { InkPoint, InkStroke, Plan, PlanInk } from "@/api/core";
import {
  anchorDraftErase,
  loadPaperFonts,
  nearSegment,
  type PaperBlock,
  paintPaper,
  paperWidth,
  resolveStrokes,
} from "@/hooks/planner/worksheet-paper";

const tools = [
  ["view", "이동", Hand],
  ["ink", "펜", PenLine],
  ["draft", "AI 초안 지우기", Eraser],
  ["user", "내 획 지우기", Eraser],
] as const;
type Tool = (typeof tools)[number][0];
const emptyInk: PlanInk = { strokes: [], erased_draft: [] };

export function PlanCanvas({
  plan,
  save,
}: {
  plan: Plan;
  save: (ink: PlanInk) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useRef<{ blocks: PaperBlock[]; height: number } | null>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const gesture = useRef<{
    pointer: number;
    path: InkStroke;
    ink: PlanInk;
    tool: Exclude<Tool, "view">;
  } | null>(null);
  const [tool, setTool] = useState<Tool>("view");
  const [zoom, setZoom] = useState(100);
  const [weight, setWeight] = useState(1);
  const [undo, setUndo] = useState<PlanInk[]>([]),
    [redo, setRedo] = useState<PlanInk[]>([]);
  const [error, setError] = useState("");
  const ink = plan.ink?.layout === 2 ? plan.ink : emptyInk;

  useEffect(() => {
    let active = true;
    void loadPaperFonts(plan)
      .then(() => {
        if (!active || !canvas.current || gesture.current) return;
        layout.current = paintPaper(canvas.current, plan);
        setError("");
      })
      .catch(() => {
        if (active) {
          layout.current = null;
          setError("플랜을 그리지 못했어요. 펜 편집을 다시 열어 주세요.");
        }
      });
    return () => {
      active = false;
    };
  }, [plan]);

  function point(event: PointerEvent<HTMLCanvasElement>): InkPoint {
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = paperWidth / rect.width;
    return {
      x:
        Math.round(
          Math.min(
            paperWidth,
            Math.max(0, (event.clientX - rect.left) * scale),
          ) * 10,
        ) / 10,
      y:
        Math.round(
          Math.min(
            Math.max(0, (layout.current?.height ?? 24) - 24),
            Math.max(0, (event.clientY - rect.top) * scale),
          ) * 10,
        ) / 10,
      pressure:
        event.pointerType === "pen"
          ? Math.min(1, Math.round(event.pressure * weight * 100) / 100)
          : Math.min(1, 0.5 * weight),
    };
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const next = point(event);
    const previous = current.path.at(-1) ?? next;
    if (current.tool === "user") {
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(next.x - previous.x, next.y - previous.y) / 12),
      );
      const samples = Array.from({ length: steps }, (_, i) => ({
        x: previous.x + (next.x - previous.x) * ((i + 1) / steps),
        y: previous.y + (next.y - previous.y) * ((i + 1) / steps),
        pressure: 0,
      }));
      const shifted = resolveStrokes(current.ink, layout.current?.blocks ?? []);
      const keep = shifted.map(
        (stroke) =>
          !stroke.some((p, i) =>
            samples.some((sample) =>
              nearSegment(sample, stroke[i - 1] ?? p, p),
            ),
          ),
      );
      current.ink.strokes = current.ink.strokes.filter(
        (_stroke, index) => keep[index],
      );
      current.ink.anchors = current.ink.anchors?.filter(
        (_anchor, index) => keep[index],
      );
      current.path[0] = next;
    } else if (
      current.path.length < 2048 &&
      (!current.path.length || next.x !== previous.x || next.y !== previous.y)
    ) {
      current.path.push(next);
    }
    const target = event.currentTarget;
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (gesture.current === current)
          paintPaper(target, { ...plan, ink: preview(current) });
      });
  }

  function preview(current: NonNullable<typeof gesture.current>): PlanInk {
    return current.tool === "draft"
      ? {
          ...current.ink,
          erased_draft: [
            ...ink.erased_draft,
            ...anchorDraftErase(current.path, layout.current?.blocks ?? []),
          ],
        }
      : current.ink;
  }

  function finish(event: PointerEvent<HTMLCanvasElement>, commit: boolean) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = null;
    if (commit) {
      const value = preview(current);
      if (
        (current.tool === "user" &&
          value.strokes.length === ink.strokes.length) ||
        (current.tool === "draft" &&
          value.erased_draft.length === ink.erased_draft.length)
      )
        return;
      if (current.tool === "ink" && current.path.length) {
        const ys = current.path.map(({ y }) => y);
        const center = (Math.min(...ys) + Math.max(...ys)) / 2;
        const blocks = layout.current?.blocks ?? [];
        const distance = ({ top, bottom }: PaperBlock) =>
          Math.max(0, top - center, center - bottom);
        const anchor = blocks.reduce<PaperBlock | null>((nearest, block) => {
          const gap = distance(block);
          if (
            !current.path.some(
              (p) =>
                p.x >= (block.left ?? 0) && p.x <= (block.right ?? paperWidth),
            )
          )
            return nearest;
          return gap <= 12 && (!nearest || gap < distance(nearest))
            ? block
            : nearest;
        }, null);
        if (anchor || value.anchors) {
          value.anchors = [
            ...(value.anchors ?? value.strokes.slice(0, -1).map(() => null)),
            anchor ? { block: anchor.id, top: anchor.top } : null,
          ];
        }
      }
      const points = [
        ...value.strokes,
        ...value.erased_draft.map((item) => item.path),
      ].reduce((total, stroke) => total + stroke.length, 0);
      if (points <= 24000 && value.erased_draft.length <= 500) {
        setError("");
        setUndo((history) => [...history.slice(-19), ink]);
        setRedo([]);
        save(value);
        return;
      }
      setError(
        "저장할 수 있는 획이 가득 찼어요. 내 획을 일부 지운 뒤 다시 그려 주세요.",
      );
    }
    paintPaper(event.currentTarget, plan);
  }

  return (
    <section className="min-w-0 border-t border-rule pt-4" aria-label="펜 편집">
      <fieldset className="mb-3 flex flex-wrap items-center gap-2">
        <legend className="sr-only">편집 도구</legend>
        {tools.map(([value, label, Icon]) => (
          <button
            key={value}
            className={`control ${tool === value ? "border-primary bg-apricot" : ""}`}
            type="button"
            aria-pressed={tool === value}
            onClick={() => setTool(value)}
          >
            <Icon size={17} aria-hidden="true" /> {label}
          </button>
        ))}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          펜 굵기{" "}
          <select
            className="control"
            value={weight}
            onChange={(e) => setWeight(Number(e.target.value))}
          >
            <option value={0.5}>가는 선</option>
            <option value={1}>기본</option>
            <option value={1.5}>굵은 선</option>
          </select>
        </label>
        <button
          type="button"
          className="control"
          disabled={!undo.length}
          onClick={() => {
            const last = undo.at(-1);
            if (last) {
              setRedo([...redo, ink]);
              setUndo(undo.slice(0, -1));
              save(last);
            }
          }}
        >
          되돌리기
        </button>
        <button
          type="button"
          className="control"
          disabled={!redo.length}
          onClick={() => {
            const last = redo.at(-1);
            if (last) {
              setUndo([...undo, ink]);
              setRedo(redo.slice(0, -1));
              save(last);
            }
          }}
        >
          다시 실행
        </button>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          확대 {zoom}%{" "}
          <input
            className="min-h-11 w-24"
            type="range"
            min={50}
            max={150}
            step={10}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          />
        </label>
      </fieldset>
      <p className="mb-3 text-sm text-muted-ink">
        펜으로 쓰거나 지울 수 있어요. 손가락은 이동 모드에서 사용하세요.
      </p>
      {error && (
        <p className="notice-error mb-3" role="alert">
          {error}
        </p>
      )}
      <div className="max-h-[75dvh] overflow-auto rounded-xl border border-control-border bg-paper">
        <canvas
          aria-label={`${plan.title} 편집 캔버스`}
          className={`mx-auto block max-w-none ${tool === "view" ? "cursor-auto" : "touch-none cursor-crosshair"}`}
          style={{ width: `${(paperWidth * zoom) / 100}px` }}
          ref={canvas}
          onPointerDown={(event) => {
            if (
              tool === "view" ||
              !layout.current ||
              event.pointerType === "touch" ||
              !["pen", "mouse"].includes(event.pointerType) ||
              event.button !== 0 ||
              gesture.current
            )
              return;
            const path: InkStroke = [];
            const next: PlanInk = {
              layout: 2,
              strokes: [...ink.strokes],
              erased_draft: [...ink.erased_draft],
              ...(ink.anchors && { anchors: [...ink.anchors] }),
            };
            const layer = tool === "ink" ? next.strokes : next.erased_draft;
            if (tool !== "user" && layer.length >= 500) {
              setError("이 도구로 더 이상 획을 추가할 수 없어요.");
              return;
            }
            if (tool === "ink") next.strokes.push(path);
            gesture.current = {
              pointer: event.pointerId,
              path,
              ink: next,
              tool,
            };
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            draw(event);
          }}
          onPointerMove={draw}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onLostPointerCapture={(event) => finish(event, false)}
        />
      </div>
    </section>
  );
}
