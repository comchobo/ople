"use client";

import { useEffect, useRef, useState } from "react";
import type { Plan } from "@/api/core";
import { loadPaperFonts, paintPaper } from "@/hooks/planner/plan-paper";
import {
  ratingLabels,
  ratingValue,
  scoreKeys,
} from "@/hooks/planner/plan-ratings";

export function WorksheetView({ plan }: { plan: Plan }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    let active = true;
    loadPaperFonts(plan)
      .then(() => {
        if (active && ref.current) {
          paintPaper(ref.current, plan, 2);
          setFallback(false);
        }
      })
      .catch(() => {
        if (active) setFallback(true);
      });
    return () => {
      active = false;
    };
  }, [plan]);
  return (
    <article className="sheet overflow-x-auto">
      <canvas
        ref={ref}
        aria-label="오디세이 플랜 워크시트"
        hidden={fallback}
        className="w-full min-w-[640px]"
      />
      <div className={fallback ? "grid gap-3 p-5" : "sr-only"}>
        <h3>{plan.title}</h3>
        <h4>5년 타임라인</h4>
        <ol>
          {plan.pieces.map((p) => (
            <li key={p.id}>
              {Math.floor(p.start / 12)}년 · {p.title}
            </li>
          ))}
        </ol>
        <h4>대시보드</h4>
        {scoreKeys.map((k) => (
          <p key={k}>
            {ratingLabels[k]} · {ratingValue(k, plan.scores[k])}
          </p>
        ))}
        <h4>탐색 질문</h4>
        <ol>
          {plan.questions?.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
      </div>
    </article>
  );
}
