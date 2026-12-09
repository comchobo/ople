"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Planner, User } from "@/api/core";
import {
  deletePlanner,
  duplicatePlanner,
  flushSaves,
  listPlanners,
  renamePlanner,
  saveFavorite,
  savePlanner,
  waitForPlannerSaves,
} from "@/api/planners";

import { ApiError } from "@/lib/api-error";

export function usePlanners(user: User | null) {
  const [planners, setPlanners] = useState<Planner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveStatus, setSaveStatus] = useState<"saving" | "failed" | null>(
    null,
  );
  const version = useRef(0);
  const revision = useRef(0);
  const listRequest = useRef(0);
  const localEdits = useRef(new Map<string, number>());
  const favoriteEdits = useRef(new Map<string, number>());
  const refresh = useCallback(async () => {
    const account = version.current;
    await flushSaves();
    const request = ++listRequest.current;
    const started = revision.current;
    const values = await listPlanners();
    if (account !== version.current || request !== listRequest.current) return;
    setPlanners((current) =>
      values.map((value) => {
        const previous = current.find((item) => item.id === value.id);
        if (!previous) return value;
        const edited = (localEdits.current.get(value.id) ?? 0) > started;
        const starred = (favoriteEdits.current.get(value.id) ?? 0) > started;
        return {
          ...value,
          ...(edited && { name: previous.name, plans: previous.plans }),
          is_favorite: starred ? previous.is_favorite : value.is_favorite,
        };
      }),
    );
  }, []);
  useEffect(() => {
    const account = ++version.current;
    setPlanners([]);
    setError("");
    setSaveStatus(null);
    localEdits.current.clear();
    favoriteEdits.current.clear();
    setLoading(true);
    if (user) {
      void refresh()
        .catch((cause: Error) => {
          if (account === version.current) setError(cause.message);
        })
        .finally(() => {
          if (account === version.current) setLoading(false);
        });
    }
    return () => {
      version.current += 1;
    };
  }, [user, refresh]);
  function change(value: Planner, previous?: Planner) {
    const edit = ++revision.current;
    localEdits.current.set(value.id, edit);
    setPlanners((current) =>
      current.map((item) =>
        item.id === value.id
          ? { ...item, name: value.name, plans: value.plans }
          : item,
      ),
    );
    if (user) {
      const account = version.current;
      setSaveStatus("saving");
      void savePlanner(value, user.id, previous).then((ok) => {
        if (account === version.current && edit === revision.current)
          setSaveStatus(ok ? null : "failed");
      });
    }
  }
  async function setFavorite(id: string, isFavorite: boolean) {
    const account = version.current;
    const saved = await saveFavorite(id, isFavorite);
    if (account !== version.current) return;
    favoriteEdits.current.set(id, ++revision.current);
    setPlanners((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_favorite: saved.is_favorite } : item,
      ),
    );
  }
  async function rename(id: string, name: string) {
    const account = version.current;
    try {
      const saved = await renamePlanner(id, name);
      if (account !== version.current) return;
      localEdits.current.set(id, ++revision.current);
      setPlanners((items) =>
        items.map((item) =>
          item.id === id ? { ...item, name: saved.name } : item,
        ),
      );
    } catch (cause) {
      if (account === version.current) setError((cause as Error).message);
    }
  }
  async function duplicate(id: string, name: string | null) {
    const account = version.current;
    if (!user) return;
    await waitForPlannerSaves(user.id);
    if (account !== version.current) return;
    function reloadList() {
      return refresh().catch(() => {
        if (account === version.current)
          setError("플래너 목록을 불러오지 못했어요.");
      });
    }
    let created: Planner;
    try {
      created = await duplicatePlanner(id, name);
    } catch (cause) {
      if (account !== version.current) throw cause;
      if (
        cause instanceof ApiError &&
        cause.status !== 502 &&
        cause.status !== 504 &&
        cause.code !== "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"
      )
        throw cause;
      await reloadList();
      throw new Error("복제 결과를 확인하려면 플래너 목록을 확인해 주세요.");
    }
    if (account !== version.current) return;
    ++listRequest.current;
    setPlanners((current) => [
      created,
      ...current.filter((item) => item.id !== created.id),
    ]);
    void reloadList();
  }
  async function remove(id: string) {
    const account = version.current;
    try {
      await deletePlanner(id);
      if (account === version.current)
        setPlanners((current) => current.filter((item) => item.id !== id));
    } catch (cause) {
      if (account === version.current) setError((cause as Error).message);
    }
  }
  return {
    planners,
    loading,
    error,
    setError,
    refresh,
    change,
    rename,
    saveStatus,
    setFavorite,
    remove,
    duplicate,
  };
}
