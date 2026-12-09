"use client";

import { useState } from "react";
import type { Plan } from "@/api/core";
import { Modal } from "@/components/modal";

export function PlanEditor({
  plan,
  save,
  close,
}: {
  plan: Plan;
  save: (plan: Plan) => void;
  close: () => void;
}) {
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description);
  return (
    <Modal title="플랜 수정" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save({ ...plan, title: title.trim(), description });
        }}
      >
        <p className="text-muted-ink">{plan.kind}</p>
        <label className="mt-4 mb-1.5 block text-[13px]" htmlFor="plan-title">
          제목
        </label>
        <input
          className="field"
          id="plan-title"
          required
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
          rows={5}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="mt-6 flex justify-between gap-2 border-t border-rule pt-4">
          <button
            className="control control-primary ml-auto"
            disabled={!title.trim()}
            type="submit"
          >
            저장
          </button>
        </div>
      </form>
    </Modal>
  );
}
