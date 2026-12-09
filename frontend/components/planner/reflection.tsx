import { useState } from "react";
import type { Planner, Reflection } from "@/api/core";
import { readReflection, saveReflection } from "@/api/planners";
import { Modal } from "@/components/modal";
import { ApiError } from "@/lib/api-error";

const prompts = {
  scene: "어느 삶의 어떤 장면에 가장 끌렸나요?",
  experiment: "그 장면을 작게 경험하려면 무엇을 해볼 수 있나요?",
};
const keys = ["scene", "experiment"] as const;

export function PlannerReflection({ planner }: { planner: Planner }) {
  const [saved, setSaved] = useState<Reflection>({
    scene: "",
    experiment: "",
    ...planner.reflection,
  });
  const [draft, setDraft] = useState<Reflection | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  return (
    <section className="mt-8 border-t border-rule pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="plan-title">세 플랜 돌아보기</h2>
        <button
          type="button"
          className="control"
          onClick={() => {
            setDraft(saved);
            setError("");
            setConflict(false);
          }}
        >
          회고 작성
        </button>
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {keys.map((key) => (
          <div key={key}>
            <dt className="text-sm text-muted-ink">{prompts[key]}</dt>
            <dd className="mt-2 whitespace-pre-wrap font-record text-lg wrap-anywhere">
              {saved[key] || "아직 작성하지 않았어요."}
            </dd>
          </div>
        ))}
      </dl>
      {draft && (
        <Modal
          title="세 플랜 돌아보기"
          closeDisabled={busy}
          close={() => setDraft(null)}
        >
          <form
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError("");
              try {
                setSaved(await saveReflection(planner.id, saved, draft));
                setDraft(null);
              } catch (cause) {
                if (cause instanceof ApiError && cause.status === 409) {
                  try {
                    setSaved(await readReflection(planner.id));
                    setConflict(true);
                    setError(
                      "다른 기기에서 회고를 수정했어요. 최신 내용과 비교한 뒤 다시 저장해 주세요.",
                    );
                  } catch {
                    setError(
                      "최신 회고를 불러오지 못했어요. 다시 시도해 주세요.",
                    );
                  }
                  return;
                }
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "회고를 저장하지 못했어요.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {keys.map((key) => (
              <label key={key}>
                {prompts[key]}
                {conflict && (
                  <span className="block whitespace-pre-wrap text-sm text-muted-ink wrap-anywhere">
                    다른 기기에 저장된 내용: {saved[key] || "미작성"}
                  </span>
                )}
                <textarea
                  className="field mt-2"
                  rows={3}
                  maxLength={2000}
                  value={draft[key]}
                  disabled={busy}
                  onChange={(e) =>
                    setDraft({ ...draft, [key]: e.target.value })
                  }
                />
              </label>
            ))}
            {error && (
              <p role="alert" className="notice-error">
                {error}
              </p>
            )}
            <button
              className="control control-primary justify-self-end"
              disabled={busy}
              type="submit"
            >
              {busy ? "저장 중…" : "회고 저장"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
