"use client";

import { ArrowLeft, Download, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import type { Piece, Plan, Planner } from "@/api/core";
import { useTimelineExport } from "@/hooks/planner/use-timeline-export";
import { paths } from "@/hooks/planner/worksheet";
import { formatDate } from "@/lib/date";
import { PieceEditor } from "./piece-editor";
import { PlanCanvas } from "./plan-canvas";
import { PlanEditor } from "./plan-editor";
import { RatingEditor } from "./rating-editor";
import { PlannerReflection } from "./reflection";
import { Timeline } from "./timeline";
import { Worksheet } from "./worksheet";

const planNames = paths.map((path) => path.name);

export function Board({
  planner,
  change,
  list,
  create,
}: {
  planner: Planner;
  change: (planner: Planner) => void;
  list: () => void;
  create: () => void;
}) {
  const [active, setActive] = useState(0);
  const [piece, setPiece] = useState<Piece | null>(null);
  const [editing, setEditing] = useState<"plan" | "rating" | null>(null);
  const [paperMode, setPaperMode] = useState<boolean | null>(null);
  const plan = planner.plans[active];
  const paper = paperMode ?? Boolean(plan.ink);
  function update(value: Plan, retainedSlots?: number[]) {
    if (value.ink && value.ink === plan.ink) {
      const changed = new Set<string>();
      if (value.title !== plan.title) changed.add("title");
      if (value.description !== plan.description) changed.add("description");
      const renamed = new Map<string, string | null>();
      if (retainedSlots)
        (plan.questions ?? []).forEach((q, index) => {
          const next = retainedSlots.indexOf(index);
          const key = `question:${index}`;
          renamed.set(key, next < 0 ? null : `question:${next}`);
          if (value.questions?.[next] !== q) changed.add(key);
        });
      const pieces = new Map(value.pieces.map((item) => [item.id, item]));
      for (const item of plan.pieces) {
        const next = pieces.get(item.id);
        for (const edge of ["start", "end"]) {
          const key = `piece:${edge}:${item.id}`;
          if (next?.title !== item.title) changed.add(`${key}:title`);
          if (next?.description !== item.description)
            changed.add(`${key}:description`);
          if (
            next?.start !== item.start ||
            next?.duration !== item.duration ||
            next?.category !== item.category
          )
            changed.add(`${key}:time`);
        }
      }
      if (changed.size || renamed.size)
        value = {
          ...value,
          ink: {
            ...value.ink,
            erased_draft: value.ink.erased_draft
              .filter(({ block }) => !changed.has(block))
              .map((item) => ({
                ...item,
                block: renamed.get(item.block) ?? item.block,
              })),
            anchors: value.ink.anchors?.map((anchor) => {
              if (!anchor || !renamed.has(anchor.block)) return anchor;
              const block = renamed.get(anchor.block);
              return block ? { ...anchor, block } : null;
            }),
          },
        };
    }
    change({
      ...planner,
      plans: planner.plans.map((item, index) =>
        index === active ? value : item,
      ),
    });
  }
  function close() {
    setPiece(null);
    setEditing(null);
  }
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <button
            className="control control-quiet mb-2 px-0"
            type="button"
            onClick={list}
          >
            <ArrowLeft size={18} aria-hidden="true" /> 내 플래너
          </button>
          <h1 className="page-title">{planner.name}</h1>
          <p className="mt-2 text-sm text-muted-ink">
            {formatDate(planner.created_at)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button className="control" type="button" onClick={create}>
            <Plus size={18} aria-hidden="true" /> 새 인터뷰
          </button>
        </div>
      </div>
      <div
        className="mb-4 grid grid-cols-3 gap-2"
        role="tablist"
        aria-label="플랜 선택"
      >
        {planner.plans.map((item, index) => (
          <button
            key={item.kind}
            id={`tab-${index}`}
            type="button"
            role="tab"
            aria-selected={active === index}
            aria-controls="plan-panel"
            tabIndex={active === index ? 0 : -1}
            className={`control px-1 text-sm ${active === index ? "border-primary bg-apricot hover:bg-apricot" : ""}`}
            onKeyDown={(event) => {
              const last = planner.plans.length - 1;
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % (last + 1)
                  : event.key === "ArrowLeft"
                    ? (index + last) % (last + 1)
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? last
                        : null;
              if (next === null) return;
              event.preventDefault();
              setActive(next);
              setPaperMode(null);
              close();
              document.getElementById(`tab-${next}`)?.focus();
            }}
            onClick={() => {
              setActive(index);
              setPaperMode(null);
              close();
            }}
          >
            <span className="grid gap-1 py-1">
              <span>{planNames[index]}</span>
              <span className="font-record text-muted-ink wrap-anywhere">
                {item.title || "제목 미작성"}
              </span>
            </span>
          </button>
        ))}
      </div>
      <div
        className="sheet grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        role="tabpanel"
        id="plan-panel"
        aria-labelledby={`tab-${active}`}
      >
        <div className="lg:col-span-2">
          <p className="mb-2 text-sm text-muted-ink">{paths[active].prompt}</p>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="plan-title">
              {paper ? planNames[active] : plan.title || "제목 미작성"}
            </h2>
            <button
              className="control ml-auto"
              type="button"
              aria-pressed={paper}
              onClick={() => setPaperMode(!paper)}
            >
              {paper ? "텍스트 편집" : "펜 편집"}
            </button>
            <button
              className="control size-11 shrink-0 p-0"
              type="button"
              aria-label="플랜 수정"
              onClick={() => setEditing("plan")}
            >
              <Pencil size={17} aria-hidden="true" />
            </button>
          </div>
          {!paper && plan.description && (
            <p className="mt-3 max-w-[65ch] whitespace-pre-wrap font-record text-lg leading-relaxed wrap-anywhere">
              {plan.description}
            </p>
          )}
        </div>
        {paper ? (
          <div className="min-w-0 lg:col-span-2">
            <PlanCanvas
              key={active}
              plan={plan}
              save={(ink) => update({ ...plan, ink })}
            />
          </div>
        ) : (
          <div className="lg:col-span-2">
            <Worksheet
              plan={plan}
              edit={setPiece}
              timelineTools={
                <>
                  {plan.pieces.length > 0 && (
                    <details className="mt-4">
                      <summary className="cursor-pointer py-2 text-sm font-semibold">
                        월 단위로 기간 조절
                      </summary>
                      <p className="mb-2 text-sm text-muted-ink">
                        아래 막대를 길게 눌러 이동하고, 양 끝을 끌어 기간을
                        조절하세요.
                      </p>
                      <Timeline
                        key={`${planner.id}-${active}`}
                        pieces={plan.pieces}
                        change={(pieces) => update({ ...plan, pieces })}
                        edit={setPiece}
                      />
                    </details>
                  )}
                  <button
                    type="button"
                    className="control mt-4"
                    onClick={() =>
                      setPiece({
                        id: crypto.randomUUID(),
                        title: "",
                        description: "",
                        category: "work",
                        start: 0,
                        duration: 6,
                      })
                    }
                  >
                    + 활동 추가
                  </button>
                </>
              }
              rate={
                <button
                  type="button"
                  className="control control-quiet"
                  onClick={() => setEditing("rating")}
                >
                  평가하기
                </button>
              }
            />
          </div>
        )}
        <div className="lg:col-span-2">
          <PlanDownload
            key={active}
            plan={plan}
            filename={`${planner.name}-${planNames[active]}`}
          />
        </div>
      </div>
      <PlannerReflection planner={planner} />
      {piece && (
        <PieceEditor
          piece={piece}
          close={close}
          save={(value) => {
            update({
              ...plan,
              pieces: plan.pieces.some((item) => item.id === value.id)
                ? plan.pieces.map((item) =>
                    item.id === value.id ? value : item,
                  )
                : [...plan.pieces, value],
            });
            close();
          }}
          {...(plan.pieces.some((item) => item.id === piece.id)
            ? {
                remove: () => {
                  update({
                    ...plan,
                    pieces: plan.pieces.filter((item) => item.id !== piece.id),
                  });
                  close();
                },
                duplicate: () => {
                  update({
                    ...plan,
                    pieces: [
                      ...plan.pieces,
                      { ...piece, id: crypto.randomUUID() },
                    ],
                  });
                  close();
                },
              }
            : {})}
        />
      )}
      {editing === "plan" && (
        <PlanEditor
          plan={plan}
          close={close}
          save={(value, retainedSlots) => {
            update(value, retainedSlots);
            close();
          }}
        />
      )}
      {editing === "rating" && (
        <RatingEditor
          plan={plan}
          close={close}
          save={(scores) => {
            update({ ...plan, scores });
            close();
          }}
        />
      )}
    </>
  );
}

function PlanDownload({ plan, filename }: { plan: Plan; filename: string }) {
  const { exporting, error, download } = useTimelineExport();
  return (
    <>
      <button
        type="button"
        className="control"
        disabled={exporting}
        onClick={() => void download(plan, filename)}
      >
        <Download size={17} aria-hidden="true" />{" "}
        {exporting ? "이미지 생성 중…" : "플랜 PNG 저장"}
      </button>
      {error && (
        <p className="notice-error mt-3" role="alert">
          {error} 다시 시도해 주세요.
        </p>
      )}
    </>
  );
}
