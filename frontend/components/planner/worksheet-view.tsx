"use client";

import { useEffect, useRef, useState } from "react";
import type { Plan } from "@/api/core";
import { loadPaperFonts, paintPaper } from "@/hooks/planner/worksheet-paper";

export function WorksheetView({ plan }: { plan: Plan }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    plan: Plan;
    retry: number;
    ok: boolean;
    description?: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    loadPaperFonts(plan)
      .then(() => {
        if (!active || !canvas.current) return;
        const paper = paintPaper(canvas.current, plan, 2);
        setResult({ plan, retry, ok: true, description: paper.describe() });
      })
      .catch(() => {
        if (active) setResult({ plan, retry, ok: false });
      });
    return () => {
      active = false;
    };
  }, [plan, retry]);
  const ready =
    result?.plan === plan && result.retry === retry ? result.ok : undefined;
  return (
    <article className="sheet overflow-x-auto" aria-label={plan.title}>
      {ready === undefined && (
        <p role="status" className="p-6">
          워크시트를 준비하고 있어요.
        </p>
      )}
      {ready === false && (
        <div className="grid justify-items-start gap-3 p-6">
          <p className="text-danger" role="status">
            워크시트를 표시하지 못했어요. 다시 불러와 주세요.
          </p>
          <button
            type="button"
            className="control"
            onClick={() => setRetry(retry + 1)}
          >
            워크시트 다시 불러오기
          </button>
        </div>
      )}
      <canvas
        ref={canvas}
        role="img"
        aria-description={ready ? result?.description : undefined}
        aria-label={`${plan.title} 워크시트`}
        hidden={!ready}
        className="w-full min-w-[640px]"
      />
    </article>
  );
}
