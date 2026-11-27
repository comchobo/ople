import { api, type Planner } from "./core";

export function listPlanners() {
  return api<Planner[]>("/planners");
}

export async function deletePlanner(id: string) {
  const result = await api(
    `/planners/${encodeURIComponent(id)}`,
    undefined,
    "DELETE",
  );
  failedSaves.delete(id);
  return result;
}

// Serialize writes per planner so an older in-flight save cannot overwrite a newer edit.
const saves = new Map<string, Promise<void>>();
const failedSaves = new Map<string, string>();
let failureCount = 0;

export function savePlanner(planner: Planner, accountId = "") {
  const value = structuredClone(planner);
  const pending = (saves.get(value.id) ?? Promise.resolve())
    .then(() =>
      api<Planner>(
        `/planners/${encodeURIComponent(value.id)}`,
        { name: value.name, plans: value.plans },
        "PUT",
      ),
    )
    .then(
      () => {
        failedSaves.delete(value.id);
      },
      () => {
        failedSaves.set(value.id, accountId);
        failureCount += 1;
      },
    );
  saves.set(value.id, pending);
  void pending.finally(() => {
    if (saves.get(value.id) === pending) saves.delete(value.id);
  });
  return pending;
}

export async function flushSaves() {
  while (saves.size) await Promise.all([...saves.values()]);
}

export class PlannerSaveError extends Error {
  readonly code = "PLANNER_SAVE_FAILED";
  constructor() {
    super(
      "자동저장에 실패해 복제를 중단했어요. 변경한 플래너를 다시 저장해 주세요.",
    );
  }
}

export async function waitForPlannerSaves(accountId: string) {
  const before = failureCount;
  await flushSaves();
  if (
    before !== failureCount ||
    [...failedSaves.values()].includes(accountId)
  ) {
    throw new PlannerSaveError();
  }
}

export function duplicatePlanner(id: string, name: string | null = null) {
  return api<Planner>(`/planners/${encodeURIComponent(id)}/duplicate`, {
    name: name?.trim() || null,
  });
}

export function saveFavorite(id: string, isFavorite: boolean) {
  return api<Pick<Planner, "is_favorite">>(
    `/planners/${encodeURIComponent(id)}/favorite`,
    { is_favorite: isFavorite },
    "PUT",
  );
}
