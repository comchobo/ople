"use client";

import { useEffect, useState } from "react";
import type { Job, Planner } from "@/api/core";
import { useRequireAuth } from "@/hooks/auth/use-require-auth";
import { useGenerationJobs } from "@/hooks/planner/use-generation-jobs";
import { usePlanners } from "@/hooks/planner/use-planners";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { GenerationNotices } from "./generation-notices";
import { PlannerDuplicateDialog } from "./planner-duplicate-dialog";
import { PlannerList } from "./planner-list";
import { PlannerNameEditor } from "./planner-name-editor";

export function PlannersScreen() {
  const { user, loading: authLoading } = useRequireAuth();
  const {
    planners,
    loading: plannersLoading,
    error: plannersError,
    refresh: refreshPlanners,
    rename: saveName,
    setFavorite,
    remove,
    duplicate,
  } = usePlanners(user);
  const {
    jobs,
    loading: jobsLoading,
    error: jobsError,
    setError,
    retryGeneration,
  } = useGenerationJobs(user, { poll: true, onPoll: refreshPlanners });
  const loading = plannersLoading || jobsLoading;
  const error = plannersError || jobsError;
  const move = useAppNavigation();
  const [rename, setRename] = useState<Planner | null>(null);
  const [source, setSource] = useState<Planner | null>(null);
  useEffect(() => {
    setSource(null);
    if (!user) setRename(null);
  }, [user]);
  async function retry(job: Job) {
    try {
      const result = await retryGeneration(job.id);
      if (result?.status === "completed" && result.planner_id)
        await move(
          `/planners/${encodeURIComponent(result.planner_id)}`,
          false,
          true,
        );
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  return (
    <>
      <main className="page-wrap max-w-[68rem]">
        {authLoading || loading ? (
          <p>불러오는 중…</p>
        ) : (
          <>
            {error && (
              <p role="alert" className="notice-error mb-4">
                {error}
              </p>
            )}
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="page-title">내 플래너</h1>
                <p className="mt-2 text-muted-ink">
                  여러 가능성을 만들고, 다시 꺼내보세요.
                </p>
              </div>
              <button
                type="button"
                className="control control-primary"
                onClick={() => void move("/planners/new")}
              >
                새 플래너 만들기
              </button>
            </div>
            <p className="pb-3 text-sm text-muted-ink">
              플래너 {planners.length}개
            </p>
            <GenerationNotices jobs={jobs} retry={retry} />
            <PlannerList
              planners={planners}
              open={(id) => void move(`/planners/${encodeURIComponent(id)}`)}
              rename={setRename}
              duplicate={setSource}
              remove={remove}
              setFavorite={setFavorite}
            />
          </>
        )}
      </main>
      {user && source && (
        <PlannerDuplicateDialog
          planner={source}
          duplicate={duplicate}
          close={() => setSource(null)}
        />
      )}
      {rename && (
        <PlannerNameEditor
          planner={rename}
          close={() => setRename(null)}
          save={(value) => {
            void saveName(value.id, value.name);
            setRename(null);
          }}
        />
      )}
    </>
  );
}
