"use client";

import { Star } from "lucide-react";
import { useEffect, useState } from "react";
import type { Planner } from "@/api/core";

export function PlannerFavoriteButton({
  planner,
  save,
}: {
  planner: Planner;
  save: (id: string, value: boolean) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [target, setTarget] = useState<boolean | null>(null);
  const favorite = target ?? planner.is_favorite;
  const [rejection, setRejection] = useState(0);
  useEffect(() => {
    if (!rejection) return;
    const timer = window.setTimeout(() => setRejection(0), 4000);
    return () => window.clearTimeout(timer);
  }, [rejection]);

  async function persist(value: boolean, retry: boolean) {
    setPending(true);
    setTarget(value);
    try {
      try {
        await save(planner.id, value);
      } catch (cause) {
        if (retry) {
          setRejection(0);
          return;
        }
        if (cause instanceof Error && cause.message === "favorite_not_saved") {
          setTarget(null);
          setRejection((count) => count + 1);
          return;
        }
        await save(planner.id, value);
      }
      setTarget(null);
      setRejection(0);
    } catch {
      // An earlier attempt may already have committed. Keep its target for retry.
      setRejection(0);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="flex shrink-0 flex-col items-start">
      <button
        type="button"
        aria-label={`${planner.name} 즐겨찾기`}
        aria-pressed={favorite}
        disabled={pending || target !== null}
        onClick={() => persist(!favorite, false)}
        className="control size-11 p-0 aria-pressed:bg-apricot aria-pressed:text-ink"
      >
        <Star
          aria-hidden="true"
          size={20}
          fill={favorite ? "currentColor" : "none"}
        />
      </button>
      {rejection > 0 && (
        <span
          role="alert"
          className="notice-error fixed bottom-6 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 text-sm"
        >
          즐겨찾기를 저장하지 못했어요. 다시 눌러 주세요.
        </span>
      )}
      {!pending && target !== null && (
        <span role="alert" className="max-w-32 text-sm text-danger">
          즐겨찾기 저장 여부를 확인할 수 없어요.{" "}
          <button
            type="button"
            className="control"
            onClick={() => persist(target, true)}
          >
            다시 시도
          </button>
        </span>
      )}
    </div>
  );
}
