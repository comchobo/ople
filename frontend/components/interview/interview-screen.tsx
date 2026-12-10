"use client";

import { useState } from "react";
import { useRequireAuth } from "@/hooks/auth/use-require-auth";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { Interview } from "./interview";

export function InterviewScreen() {
  const { loading } = useRequireAuth(true);
  const move = useAppNavigation();
  const [error, setError] = useState("");
  return (
    <main className="voice-page bg-paper">
      {loading ? (
        <p>불러오는 중…</p>
      ) : (
        <>
          {error && (
            <p role="alert" className="notice-error">
              {error}
            </p>
          )}
          <Interview
            exit={() =>
              void move("/planners", false, true).catch((cause: Error) =>
                setError(cause.message),
              )
            }
            generated={(job) => {
              const path =
                job.status === "completed" && job.planner_id
                  ? `/planners/${encodeURIComponent(job.planner_id)}`
                  : "/planners";
              void move(path, false, true).catch((cause: Error) =>
                setError(cause.message),
              );
            }}
          />
        </>
      )}
    </main>
  );
}
