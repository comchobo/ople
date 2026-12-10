"use client";

import type { Job } from "@/api/core";

export function GenerationNotices({
  jobs,
  retry,
}: {
  jobs: Job[];
  retry: (job: Job) => Promise<void>;
}) {
  return jobs
    .filter((job) => job.status !== "completed")
    .map((job) => (
      <div
        className="sheet flex flex-wrap items-center justify-between gap-2 p-4 text-sm"
        key={job.id}
      >
        <span role="status" className={job.error ? "text-danger" : undefined}>
          {job.status === "running"
            ? "플래너 생성 중…"
            : job.error || "생성을 시작할 수 있습니다."}
        </span>
        {job.status !== "running" && (
          <button
            className="control"
            type="button"
            onClick={() => void retry(job)}
          >
            다시 시도
          </button>
        )}
      </div>
    ));
}
