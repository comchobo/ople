"use client";
import { useState } from "react";
import { WorksheetView } from "@/components/planner/worksheet-view";
import { planNames } from "@/hooks/planner/plan-names";
import { examples } from "./examples";

export function Intro({ start }: { start: () => void }) {
  const [active, setActive] = useState(0);
  return (
    <div className="page-wrap">
      <header className="grid gap-5 border-b border-rule pb-8 landscape:grid-cols-2 landscape:items-end">
        <h1 className="page-title text-5xl">
          앞으로의 5년,
          <br />
          어떤 계획을 그려볼까요?
        </h1>
        <div>
          <p className="mb-3 max-w-prose text-muted-ink">
            열 가지 인터뷰 질문에 답하면 세 가지 오디세이 플랜의 초안이 생겨요.
            그 위에 나만의 계획을 그려 보세요.
          </p>
          <button
            type="button"
            className="control control-primary"
            onClick={start}
          >
            인터뷰 시작
          </button>
        </div>
      </header>
      <section className="mt-8">
        <h2 className="plan-title">디자이너 민서의 세 가지 계획</h2>
        <div className="mt-4 grid items-start gap-4 landscape:grid-cols-[12rem_minmax(0,1fr)]">
          <nav
            aria-label="플래너 예시"
            className="grid grid-cols-3 landscape:grid-cols-1"
          >
            {examples.map((p, i) => (
              <button
                type="button"
                className={`min-h-11 border-l-2 px-3 py-2 text-left ${active === i ? "border-primary bg-sheet" : "border-transparent"}`}
                key={p.kind}
                aria-pressed={active === i}
                onClick={() => setActive(i)}
              >
                <strong>{planNames[i]}</strong>
                <span className="block text-sm text-muted-ink">{p.kind}</span>
              </button>
            ))}
          </nav>
          <WorksheetView plan={examples[active]} />
        </div>
      </section>
    </div>
  );
}
