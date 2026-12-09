import type { ReactNode } from "react";
import type { Piece, Plan } from "@/api/core";
import { milestones, yearLabel, years } from "@/hooks/planner/worksheet";
import { RatingSummary } from "./rating-editor";

export function Worksheet({
  plan,
  edit,
  timelineTools,
  rate,
  heading: Heading = "h3",
}: {
  plan: Plan;
  edit?: (piece: Piece) => void;
  timelineTools?: ReactNode;
  rate?: ReactNode;
  heading?: "h3" | "h4";
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="min-w-0 border-t border-rule pt-4">
        <Heading className="section-title mb-3">5년 타임라인</Heading>
        <ol>
          {years.map((year) => {
            const events = milestones(plan.pieces, year, plan.template_version);
            return (
              <li
                key={year}
                className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2 border-b border-rule py-3"
              >
                <span className="text-sm font-semibold text-primary">
                  {yearLabel(year)}
                </span>
                {events.length ? (
                  <ul className="grid gap-2">
                    {events.map((p) => {
                      const content = (
                        <>
                          <span className="block text-sm text-muted-ink">
                            {p.category === "work" ? "일" : "개인 생활"} ·{" "}
                            {p.start + 1}개월차부터 · {p.duration}개월
                          </span>
                          <span className="block font-record text-lg wrap-anywhere">
                            {p.title}
                          </span>
                          {p.description && (
                            <span className="block whitespace-pre-wrap text-sm text-muted-ink wrap-anywhere">
                              {p.description}
                            </span>
                          )}
                        </>
                      );
                      return (
                        <li key={p.id}>
                          {edit ? (
                            <button
                              type="button"
                              className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-paper"
                              aria-label={`${p.title} 수정`}
                              onClick={() => edit(p)}
                            >
                              {content}
                            </button>
                          ) : (
                            content
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <span className="text-sm text-muted-ink">
                    아직 기록이 없어요.
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {timelineTools}
      </section>
      <div className="min-w-0 space-y-6">
        <section className="border-t border-rule pt-4">
          <Heading className="section-title mb-2">탐색 질문</Heading>
          {plan.questions?.length ? (
            <ol className="list-decimal space-y-2 pl-5 font-record text-lg wrap-anywhere">
              {[0, 1, 2].map(
                (slot) =>
                  plan.questions?.[slot] && (
                    <li key={slot}>{plan.questions[slot]}</li>
                  ),
              )}
            </ol>
          ) : (
            <p className="text-muted-ink">아직 탐색 질문이 없어요.</p>
          )}
        </section>
        <section className="border-t border-rule pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading className="section-title">자기평가</Heading>
            {rate}
          </div>
          <RatingSummary scores={plan.scores} />
        </section>
      </div>
    </div>
  );
}
