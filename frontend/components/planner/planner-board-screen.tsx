"use client";

import { useEffect } from "react";
import {
  discardUnsavedPlanner,
  flushSaves,
  hasPlanConflict,
  unsavedPlanner,
} from "@/api/planners";
import { useRequireAuth } from "@/hooks/auth/use-require-auth";
import { usePlanners } from "@/hooks/planner/use-planners";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { Board } from "./board";

export function PlannerBoardScreen({ plannerId }: { plannerId: string }) {
  const { user, loading: authLoading } = useRequireAuth();
  const { planners, loading, error, change, saveStatus } = usePlanners(user);
  const move = useAppNavigation();
  const saved = planners.find((item) => item.id === plannerId);
  const unsaved = user && unsavedPlanner(plannerId, user.id, saved);
  const conflict = user && hasPlanConflict(plannerId, user.id);
  const planner = saved && unsaved && saveStatus !== "saving" ? unsaved : saved;
  async function leave(path: string) {
    await flushSaves();
    if (
      user &&
      unsavedPlanner(plannerId, user.id) &&
      !window.confirm(
        "편집 내용을 아직 저장하지 못했어요. 목록에서 이 플래너를 다시 열어 저장할 수 있어요. 이동할까요?",
      )
    )
      return;
    await move(path);
  }
  useEffect(() => {
    if (user && !loading && (error || !planner))
      void move("/planners", true, true);
  }, [user, loading, error, planner, move]);
  return (
    <main className="page-wrap">
      {saveStatus === "saving" && (
        <p
          className="pointer-events-none fixed right-4 bottom-4 z-20 rounded-full border border-rule bg-sheet px-4 py-2 text-sm text-muted-ink shadow-sm"
          role="status"
        >
          플랜 저장 중…
        </p>
      )}
      {(saveStatus === "failed" || (unsaved && saveStatus !== "saving")) &&
        planner && (
          <div
            role="alert"
            className="notice-error fixed inset-x-4 bottom-4 z-20 ml-auto flex max-w-md flex-wrap items-center gap-2 bg-sheet shadow-sm"
          >
            {conflict
              ? "다른 기기에서 같은 플랜을 수정했어요. 내 편집은 PNG로 저장할 수 있어요."
              : "편집 내용을 저장하지 못했어요."}{" "}
            {conflict && user ? (
              <button
                type="button"
                className="control"
                onClick={() => {
                  if (
                    !window.confirm(
                      "저장되지 않은 편집을 버리고 최신 플랜을 열까요?",
                    )
                  )
                    return;
                  discardUnsavedPlanner(plannerId, user.id);
                  window.location.reload();
                }}
              >
                최신 플랜 열기
              </button>
            ) : (
              <button
                type="button"
                className="control"
                onClick={() => change(planner, planner)}
              >
                다시 저장
              </button>
            )}
          </div>
        )}
      {authLoading || loading ? (
        <p>불러오는 중…</p>
      ) : (
        planner && (
          <Board
            key={planner.id}
            planner={planner}
            change={(value) => change(value, planner)}
            list={() => void leave("/planners")}
            create={() => void leave("/planners/new")}
          />
        )
      )}
    </main>
  );
}
