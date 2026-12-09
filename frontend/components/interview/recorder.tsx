"use client";

import { Mic, Pause, Play, RotateCcw, Send } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import {
  RECORDING_LIMIT_SECONDS,
  useRecorder,
} from "@/hooks/interview/use-recorder";

export function Recorder({
  submit,
  busy,
  onRecordingChange,
}: {
  submit: (blob: Blob, duration: number) => Promise<void>;
  busy: boolean;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const {
    state,
    seconds,
    error,
    starting,
    oversized,
    start,
    pause,
    resume,
    reset,
    send,
  } = useRecorder(submit);
  useEffect(() => {
    onRecordingChange?.(starting || state === "recording");
  }, [starting, state, onRecordingChange]);
  const remaining = RECORDING_LIMIT_SECONDS - seconds;
  const atLimit = remaining === 0;
  const warning = remaining > 0 && remaining <= 30;
  const canSubmit = !busy && state === "paused" && seconds >= 1 && !oversized;
  const resetButton = useRef<HTMLButtonElement>(null);
  return (
    <aside className="sheet p-4 text-center sm:p-6">
      <div
        className="flex items-center justify-center gap-2 text-sm"
        role="status"
      >
        <span
          aria-hidden="true"
          className={`size-2 rounded-full border border-primary ${state === "recording" ? "bg-primary" : ""}`}
        />
        {busy
          ? "답변을 확인하고 있어요"
          : state === "recording"
            ? "녹음 중"
            : state === "paused"
              ? "일시정지"
              : "녹음 준비"}
      </div>
      <p
        className={`mt-3 text-[2.75rem] tabular-nums ${warning ? "text-danger" : ""}`}
        role="timer"
        aria-label="녹음 시간"
      >
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:
        {String(seconds % 60).padStart(2, "0")}
      </p>
      {warning && (
        <p className="text-sm text-danger tabular-nums">{remaining}초 남음</p>
      )}
      <p role="status" className="sr-only">
        {remaining === 30 ? "녹음 시간이 30초 남았어요." : ""}
      </p>
      {atLimit && <p className="text-sm">3분 제한으로 녹음이 멈췄어요.</p>}
      <div className="mt-4 flex min-h-[88px] flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          className="control size-12 shrink-0 p-0 [&_svg]:size-5"
          ref={resetButton}
          aria-label="다시 녹음"
          disabled={busy || (state === "idle" && !atLimit)}
          onClick={reset}
        >
          <RotateCcw />
        </button>
        <button
          type="button"
          className="control control-primary size-16 shrink-0 p-0 [&_svg]:size-7"
          aria-label={
            state === "idle"
              ? "녹음 시작"
              : state === "recording"
                ? "일시정지"
                : "녹음 계속"
          }
          disabled={busy || starting || atLimit || oversized}
          onClick={() => {
            if (state === "recording") pause();
            else {
              if (typeof window.speechSynthesis !== "undefined")
                window.speechSynthesis.cancel();
              if (state === "idle") void start();
              else resume();
            }
          }}
        >
          {state === "idle" ? (
            <Mic />
          ) : state === "recording" ? (
            <Pause />
          ) : (
            <Play />
          )}
        </button>
        <button
          type="button"
          className="control size-12 shrink-0 p-0 [&_svg]:size-5"
          aria-label="답변 제출"
          disabled={!canSubmit}
          onClick={send}
        >
          <Send />
        </button>
      </div>
      <p className="mt-3 text-sm text-muted-ink">
        문항당 최대 3분 · 20MB
        <br />
        잠시 멈춘 뒤 답변을 제출해주세요.
      </p>
      {error && (
        <p className="notice-error mt-4" role="alert">
          {error}
        </p>
      )}
      {atLimit && (
        <LimitDialog
          canSubmit={canSubmit}
          busy={busy}
          error={error}
          reset={reset}
          send={send}
          returnFocusRef={resetButton}
        />
      )}
    </aside>
  );
}

function LimitDialog({
  canSubmit,
  busy,
  error,
  reset,
  send,
  returnFocusRef,
}: {
  canSubmit: boolean;
  busy: boolean;
  error: string;
  reset: () => void;
  send: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <Modal
      title="3분 제한으로 녹음이 멈췄어요."
      close={() => setOpen(false)}
      returnFocusRef={returnFocusRef}
    >
      {error && (
        <p className="mb-4 text-sm" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="control"
          onClick={reset}
          disabled={busy}
        >
          다시 녹음
        </button>
        {canSubmit && (
          <button
            type="button"
            className="control control-primary"
            onClick={() => {
              setOpen(false);
              send();
            }}
          >
            답변 제출
          </button>
        )}
      </div>
    </Modal>
  );
}
