"use client";

import { useState } from "react";
import type { Planner } from "@/api/core";
import { Modal } from "@/components/modal";

export function PlannerNameEditor({
  planner,
  save,
  close,
}: {
  planner: Planner;
  save: (planner: Planner) => void;
  close: () => void;
}) {
  const [name, setName] = useState(planner.name);
  return (
    <Modal title="플래너 이름 변경" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save({ ...planner, name: name.trim() });
        }}
      >
        <label className="mt-4 mb-1.5 block text-[13px]" htmlFor="planner-name">
          이름
        </label>
        <input
          className="field"
          id="planner-name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="mt-6 flex justify-between gap-2 border-t border-rule pt-4">
          <button
            type="submit"
            className="control control-primary ml-auto"
            disabled={!name.trim()}
          >
            변경
          </button>
        </div>
      </form>
    </Modal>
  );
}
