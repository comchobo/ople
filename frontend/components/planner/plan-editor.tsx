"use client";

import { useState } from "react";
import type { Plan } from "@/api/core";
import { Modal } from "@/components/modal";
import { paperPrompt } from "@/hooks/planner/worksheet";

export function PlanEditor({
  plan,
  save,
  close,
}: {
  plan: Plan;
  save: (plan: Plan, retainedSlots: number[]) => void;
  close: () => void;
}) {
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description);
  const [questions, setQuestions] = useState(() =>
    Array.from({ length: 3 }, (_, i) => plan.questions?.[i] ?? ""),
  );
  return (
    <Modal title="플랜 수정" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const retainedSlots = [0, 1, 2].filter((slot) =>
            questions[slot].trim(),
          );
          save(
            {
              ...plan,
              title: title.trim(),
              description,
              questions: retainedSlots.map((slot) => questions[slot].trim()),
            },
            retainedSlots,
          );
        }}
      >
        <p className="text-muted-ink">{paperPrompt(plan)}</p>
        <label className="mt-4 mb-1.5 block text-[13px]" htmlFor="plan-title">
          여섯 어절 제목
        </label>
        <input
          className="field"
          id="plan-title"
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label
          className="mt-4 mb-1.5 block text-[13px]"
          htmlFor="plan-description"
        >
          설명
        </label>
        <textarea
          className="field"
          id="plan-description"
          rows={2}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <fieldset className="mt-4 grid gap-2">
          <legend className="mb-2">탐색 질문</legend>
          {[0, 1, 2].map((i) => (
            <label key={i} className="text-sm">
              질문 {i + 1}
              <input
                className="field"
                value={questions[i]}
                maxLength={300}
                onChange={(e) =>
                  setQuestions(
                    questions.map((old, index) =>
                      index === i ? e.target.value : old,
                    ),
                  )
                }
              />
            </label>
          ))}
        </fieldset>
        <div className="mt-6 flex justify-between gap-2 border-t border-rule pt-4">
          <button className="control control-primary ml-auto" type="submit">
            저장
          </button>
        </div>
      </form>
    </Modal>
  );
}
