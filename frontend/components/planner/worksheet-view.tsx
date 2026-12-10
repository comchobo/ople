"use client";

import { useEffect, useRef, useState } from "react";
import type { Plan } from "@/api/core";
import {
  legacyInk,
  loadPaperFonts,
  paintPaper,
} from "@/hooks/planner/plan-paper";
import { RatingSummary } from "./rating-editor";

export function WorksheetView({ plan }: { plan: Plan }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [paintedPlan, setPaintedPlan] = useState<Plan | null>(null);
  const fallback = paintedPlan !== plan;
  const annotated = Boolean(
    plan.ink?.strokes.length || plan.ink?.erased_draft.length,
  );
  const [reading, setReading] = useState(false);
  const [failedPlan, setFailedPlan] = useState<Plan | null>(null);
  const showText = reading || (failedPlan === plan && !annotated);
  useEffect(() => {
    let active = true;
    loadPaperFonts(plan)
      .then(() => {
        if (active && ref.current) {
          paintPaper(ref.current, plan, 2);
          setPaintedPlan(plan);
        }
      })
      .catch(() => {
        if (active) setFailedPlan(plan);
      });
    return () => {
      active = false;
    };
  }, [plan]);
  return (
    <div className="min-w-0">
      {(!fallback || failedPlan !== plan || annotated) && (
        <button
          type="button"
          className="control mb-2"
          onClick={() => setReading(!reading)}
        >
          {reading
            ? "워크시트로 돌아가기"
            : annotated
              ? "원래 초안 텍스트로 읽기"
              : "텍스트로 읽기"}
        </button>
      )}
      <article className="sheet overflow-x-auto">
        {fallback && !showText && (
          <p role="status" className="p-6">
            {failedPlan === plan
              ? "워크시트를 표시하지 못했어요. 원래 초안을 텍스트로 읽거나 페이지를 새로 열어 주세요."
              : "워크시트를 준비하고 있어요."}
          </p>
        )}
        <canvas
          ref={ref}
          aria-label="오디세이 플랜 워크시트"
          hidden={fallback || reading}
          className="w-full min-w-[640px]"
        />
        <div className={showText ? "grid gap-3 p-6 wrap-anywhere" : "sr-only"}>
          {annotated && (
            <p className="text-sm text-muted-ink">
              원래 초안입니다. 지운 내용과 직접 그린 획은 워크시트에 반영돼요.
            </p>
          )}
          <h3 className="plan-title">{plan.title}</h3>
          {legacyInk(plan.ink) && plan.description && (
            <p className="font-record text-lg leading-[1.6]">
              {plan.description}
            </p>
          )}
          <h4 className="section-title">5년 타임라인</h4>
          <ol className="grid gap-2">
            {[...plan.pieces]
              .sort((a, b) => a.start - b.start)
              .map((p) => (
                <li key={p.id}>
                  <span className="block text-sm text-muted-ink">
                    {Math.floor(p.start / 12)}년 · {p.start + 1}–
                    {p.start + p.duration}개월 ·{" "}
                    {p.category === "work" ? "일" : "개인 생활"}
                  </span>
                  <span className="font-record text-lg leading-[1.6]">
                    {p.title}
                  </span>
                  {legacyInk(plan.ink) && p.description && (
                    <p className="font-record text-lg leading-[1.6]">
                      {p.description}
                    </p>
                  )}
                </li>
              ))}
          </ol>
          <h4 className="section-title">대시보드</h4>
          <RatingSummary scores={plan.scores} />
          <h4 className="section-title">탐색 질문</h4>
          <ol className="grid gap-2 font-record text-lg leading-[1.6]">
            {plan.questions?.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
      </article>
    </div>
  );
}
