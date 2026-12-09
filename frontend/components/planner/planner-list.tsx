"use client";

import type { Planner } from "@/api/core";
import { formatDate } from "@/lib/date";

import { PlannerFavoriteButton } from "./planner-favorite-button";

export function PlannerList({
  planners,
  open,
  rename,
  duplicate,
  remove,
  setFavorite,
}: {
  planners: Planner[];
  setFavorite: (id: string, value: boolean) => Promise<void>;
  open: (id: string) => void;
  rename: (planner: Planner) => void;
  duplicate: (planner: Planner) => void;
  remove: (id: string) => Promise<void>;
}) {
  return (
    <>
      {planners.length ? (
        <ul className="sheet divide-y divide-rule px-4 sm:px-6">
          {planners.map((planner) => (
            <li
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-4"
              key={planner.id}
            >
              <PlannerFavoriteButton planner={planner} save={setFavorite} />
              <div className="min-w-0 flex-1">
                <h2 className="plan-title">
                  <button
                    type="button"
                    className="min-h-11 max-w-full cursor-pointer rounded-lg px-2 text-left wrap-anywhere hover:bg-paper"
                    onClick={() => open(planner.id)}
                  >
                    {planner.name}
                  </button>
                </h2>
                <p className="mx-2 text-sm text-muted-ink">
                  {formatDate(planner.created_at)}
                </p>
                <ul className="mx-2 mt-2 grid gap-1 font-record text-muted-ink">
                  {planner.plans.map((plan) => (
                    <li key={plan.kind} className="wrap-anywhere">
                      {plan.title || "제목 미작성"}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="col-start-2 flex flex-wrap items-start gap-2 sm:col-start-3">
                <button
                  className="control"
                  type="button"
                  onClick={() => rename(planner)}
                >
                  이름 변경
                </button>
                <button
                  type="button"
                  className="control"
                  onClick={() => duplicate(planner)}
                >
                  복제
                </button>
                <button
                  className="control"
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(`‘${planner.name}’ 플래너를 삭제할까요?`)
                    )
                      void remove(planner.id);
                  }}
                >
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="sheet grid justify-items-center gap-3 p-8 text-center sm:p-12">
          <h2 className="plan-title">아직 플래너가 없어요</h2>
          <p className="max-w-[48ch] text-muted-ink">
            첫 번째 인터뷰로 나의 가능성을 탐색해보세요.
          </p>
        </div>
      )}
    </>
  );
}
