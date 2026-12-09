import { ApiError } from "@/lib/api-error";
import { api, type Plan, type Planner, type Reflection } from "./core";

export function saveReflection(
  id: string,
  previous: Reflection,
  value: Reflection,
) {
  return api<Reflection>(
    `/planners/${encodeURIComponent(id)}/reflection`,
    { previous, value },
    "PATCH",
  );
}

export function readReflection(id: string) {
  return api<Reflection>(`/planners/${encodeURIComponent(id)}/reflection`);
}

export function listPlanners() {
  return api<Planner[]>("/planners");
}

export async function renamePlanner(id: string, name: string) {
  const result = await api<Pick<Planner, "name">>(
    `/planners/${encodeURIComponent(id)}`,
    { name },
    "PATCH",
  );
  const failed = failedSaves.get(id);
  if (failed) failed.value.name = result.name;
  return result;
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
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

type Save = {
  value: Planner;
  accountId: string;
  done: ReturnType<typeof deferred<boolean>>;
  edits?: PlanEdit[];
};
type PlanWrite = {
  index: number;
  previous: Plan;
  value: Plan;
};
type PlanEdit = PlanWrite & { unresolved?: PlanWrite };
type Queue = {
  pending?: Save;
  drained: ReturnType<typeof deferred<void>>;
};
const saves = new Map<string, Queue>();
const failedSaves = new Map<
  string,
  Omit<Save, "done"> & { conflict?: boolean }
>();
let failureCount = 0;

function mergeEdits(older: PlanEdit[], newer: PlanEdit[]) {
  const result = new Map(older.map((edit) => [edit.index, edit]));
  for (const edit of newer) {
    const prior = result.get(edit.index);
    result.set(edit.index, {
      ...edit,
      previous: prior?.previous ?? edit.previous,
      unresolved: prior?.unresolved ?? edit.unresolved,
    });
  }
  return [...result.values()];
}

export function savePlanner(
  planner: Planner,
  accountId = "",
  previous?: Planner,
) {
  const current = saves.get(planner.id);
  const value = structuredClone(planner);
  const next: Save = {
    value,
    accountId,
    done: current?.pending?.done ?? deferred<boolean>(),
  };
  if (previous) {
    const edits = value.plans.flatMap((plan, index) =>
      previous.plans[index] !== planner.plans[index]
        ? [
            {
              index,
              previous: structuredClone(previous.plans[index]),
              value: plan,
            },
          ]
        : [],
    );
    const failed = failedSaves.get(planner.id);
    next.edits = current
      ? mergeEdits(current.pending?.edits ?? [], edits)
      : mergeEdits(
          failed?.accountId === accountId ? (failed.edits ?? []) : [],
          edits,
        );
  }
  if (current) {
    current.pending = next;
  } else {
    const queue: Queue = { drained: deferred<void>() };
    saves.set(planner.id, queue);
    void drain(queue, next);
  }
  return next.done.promise;
}

async function drain(queue: Queue, next: Save) {
  const id = next.value.id;
  let item: Save | undefined = next;
  while (item) {
    const { value, accountId, done } = item;
    if (item.edits) {
      const failed: PlanEdit[] = [];
      let conflict = false;
      for (const { unresolved, ...latest } of item.edits) {
        let edit = latest;
        let unconfirmed = unresolved;
        async function write(value: PlanWrite) {
          const send = () =>
            api<Planner>(
              `/planners/${encodeURIComponent(id)}/plans`,
              { edits: [value] },
              "PATCH",
            );
          try {
            await send();
          } catch (cause) {
            if (cause instanceof ApiError && cause.status < 500) throw cause;
            await send();
          }
        }
        try {
          if (unconfirmed) {
            await write(unconfirmed);
            edit = { ...latest, previous: unconfirmed.value };
            unconfirmed = undefined;
          }
          await write(edit);
        } catch (cause) {
          const definitive = cause instanceof ApiError && cause.status < 500;
          failed.push({
            ...edit,
            unresolved: definitive ? undefined : (unconfirmed ?? edit),
          });
          conflict ||= cause instanceof ApiError && cause.status === 409;
        }
      }
      if (failed.length) {
        failedSaves.set(id, { accountId, value, edits: failed, conflict });
        if (queue.pending?.edits)
          queue.pending.edits = mergeEdits(failed, queue.pending.edits);
        failureCount += 1;
      } else failedSaves.delete(id);
      done.resolve(!failed.length);
    } else
      try {
        await api<Planner>(
          `/planners/${encodeURIComponent(value.id)}`,
          { name: value.name, plans: value.plans },
          "PUT",
        );
        failedSaves.delete(id);
        done.resolve(true);
      } catch {
        failedSaves.set(id, { accountId, value, edits: item.edits });
        failureCount += 1;
        done.resolve(false);
      }
    item = queue.pending;
    queue.pending = undefined;
  }
  saves.delete(id);
  queue.drained.resolve();
}

export async function flushSaves() {
  while (saves.size)
    await Promise.all(
      [...saves.values()].map(({ drained }) => drained.promise),
    );
}

export function hasPendingSaves() {
  return saves.size > 0 || failedSaves.size > 0;
}

export function unsavedPlanner(id: string, accountId: string, saved?: Planner) {
  const failed = failedSaves.get(id);
  if (failed?.accountId !== accountId) return;
  if (!saved || !failed.edits) return failed.value;
  const plans = [...saved.plans];
  for (const edit of failed.edits) plans[edit.index] = edit.value;
  return { ...saved, plans };
}

export function hasPlanConflict(id: string, accountId: string) {
  const failed = failedSaves.get(id);
  return failed?.accountId === accountId && Boolean(failed.conflict);
}

export function discardUnsavedPlanner(id: string, accountId: string) {
  if (failedSaves.get(id)?.accountId === accountId) failedSaves.delete(id);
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
    [...failedSaves.values()].some((failed) => failed.accountId === accountId)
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
