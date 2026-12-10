"use client";

import { useRef, useState } from "react";
import type { Planner } from "@/api/core";
import { Modal } from "@/components/modal";
import { ApiError } from "@/lib/api-error";

function errorMessage(cause: unknown) {
  if (cause instanceof ApiError) {
    switch (cause.status) {
      case 401:
        return "로그인 후 플래너를 복제해 주세요.";
      case 404:
        return "원본 플래너를 찾을 수 없어요.";
      case 422:
        return "플래너 이름을 확인해 주세요.";
      case 500:
        return "플래너 사본을 저장하지 못했어요.";
    }
  }
  return cause instanceof Error ? cause.message : "플래너를 복제하지 못했어요.";
}

export function PlannerDuplicateDialog({
  planner,
  duplicate,
  close,
}: {
  planner: Planner;
  duplicate: (id: string, name: string | null) => Promise<void>;
  close: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const suffix = "(사본)";
  const defaultName =
    Array.from(planner.name)
      .slice(0, 100 - suffix.length)
      .join("") + suffix;
  const trimmed = name.trim();
  const tooLong = Array.from(trimmed).length > 100;

  async function submit() {
    if (tooLong || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await duplicate(planner.id, trimmed || null);
      close();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal title="플래너 복제" close={close} closeDisabled={busy}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        aria-busy={busy}
      >
        <label htmlFor="copy-name" className="field-label">
          사본 이름
        </label>
        <input
          id="copy-name"
          className="field disabled:bg-paper"
          value={name}
          disabled={busy}
          aria-invalid={tooLong}
          aria-describedby={
            tooLong ? "copy-default copy-limit" : "copy-default"
          }
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
        <p
          id="copy-default"
          className="mt-2 text-sm wrap-anywhere text-muted-ink"
        >
          비워 두면 ‘{defaultName}’으로 저장해요.
        </p>
        {tooLong && (
          <p id="copy-limit" role="alert" className="mt-2 text-sm text-danger">
            이름은 앞뒤 공백을 제외하고 100자까지 입력할 수 있어요.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={close}
            className="control"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={busy || tooLong}
            className="control control-primary"
          >
            {busy ? "처리 중…" : "확인"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
