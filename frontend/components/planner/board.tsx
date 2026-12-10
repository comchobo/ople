"use client";
import { ArrowLeft, Check, Download, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import type { Plan, Planner } from "@/api/core";
import { planNames } from "@/hooks/planner/plan-names";
import { useTimelineExport } from "@/hooks/planner/use-timeline-export";
import { PlanCanvas } from "./plan-canvas";
import { WorksheetView } from "./worksheet-view";

export function Board({
  planner,
  change,
  list,
  create,
}: {
  planner: Planner;
  change: (p: Planner) => void;
  list: () => void;
  create: () => void;
}) {
  const [active, select] = useState(0),
    [editing, edit] = useState(false);
  const { download, error, exporting } = useTimelineExport();
  const [exportPlan, setExportPlan] = useState<number | null>(null);
  const plan = planner.plans[active];
  const update = (part: Partial<Plan>) =>
    change({
      ...planner,
      plans: planner.plans.map((p, i) =>
        i === active ? { ...p, ...part } : p,
      ),
    });
  function open(index: number) {
    select(index);
    edit(false);
  }
  return (
    <>
      <div className="flex justify-between">
        <button
          type="button"
          aria-label="내 플래너"
          title="내 플래너"
          className="control control-quiet size-11 p-0"
          onClick={list}
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          className="control control-quiet size-11 p-0"
          aria-label="새 인터뷰"
          title="새 인터뷰"
          onClick={create}
        >
          <Plus aria-hidden="true" size={20} />
        </button>
      </div>
      <header className="my-5 flex flex-wrap items-end justify-between gap-4">
        <h1 className="page-title">{planner.name}</h1>
        <div className="flex flex-wrap gap-2">
          <div>
            <button
              type="button"
              className="control size-11 p-0"
              aria-label={exporting ? "이미지 생성 중…" : "플랜 PNG 저장"}
              title="플랜 PNG 저장"
              aria-busy={exporting}
              disabled={exporting}
              onClick={() => {
                setExportPlan(active);
                void download(plan, `${planner.name}-${planNames[active]}`);
              }}
            >
              <Download size={20} aria-hidden="true" />
            </button>
            {error && exportPlan === active && (
              <p role="alert" className="notice-error mt-2">
                {error} 다시 시도해 주세요.
              </p>
            )}
          </div>
          <button
            type="button"
            className="control control-primary size-11 p-0"
            aria-label={editing ? "편집 완료" : "플랜 편집"}
            title={editing ? "편집 완료" : "플랜 편집"}
            onClick={() => edit(!editing)}
          >
            {editing ? (
              <Check size={20} aria-hidden="true" />
            ) : (
              <Pencil size={20} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>
      <div
        role="tablist"
        aria-label="플랜 선택"
        className="mb-4 flex border-b border-rule"
      >
        {planner.plans.map((_, i) => (
          <button
            type="button"
            key={planNames[i]}
            id={`life-${i}`}
            role="tab"
            aria-selected={i === active}
            aria-controls="plan-panel"
            tabIndex={i === active ? 0 : -1}
            className={`min-h-11 min-w-11 flex-1 border-b-2 px-2 ${i === active ? "border-primary font-bold" : "border-transparent"}`}
            onClick={() => open(i)}
            onKeyDown={(e) => {
              const n = planner.plans.length;
              const next = (
                {
                  ArrowRight: (i + 1) % n,
                  ArrowLeft: (i + n - 1) % n,
                  Home: 0,
                  End: n - 1,
                } as Record<string, number>
              )[e.key];
              if (next !== undefined) {
                e.preventDefault();
                open(next);
                document.getElementById(`life-${next}`)?.focus();
              }
            }}
          >
            {planNames[i]}
          </button>
        ))}
      </div>
      <section
        key={active}
        role="tabpanel"
        id="plan-panel"
        aria-labelledby={`life-${active}`}
      >
        {editing ? (
          <PlanCanvas plan={plan} save={(ink) => update({ ink })} />
        ) : (
          <WorksheetView plan={plan} />
        )}
      </section>
    </>
  );
}
