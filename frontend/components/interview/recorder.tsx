"use client";

import { Mic, Pause, Play, RotateCcw, Send, Volume2 } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import {
  RECORDING_LIMIT_SECONDS,
  useRecorder,
} from "@/hooks/interview/use-recorder";
import { VoiceOrb } from "./voice-orb";

export function Recorder({
  submit,
  busy,
  onRecordingChange,
  replay,
}: {
  submit: (blob: Blob, duration: number) => Promise<void>;
  busy: boolean;
  replay?: () => void;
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
  const canSubmit = !busy && state !== "idle" && seconds >= 1 && !oversized;
  const resetButton = useRef<HTMLButtonElement>(null);
  return (
    <aside className="text-center">
      <div className="mb-6">
        <VoiceOrb remaining={warning ? remaining : undefined} />
      </div>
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
            ? "답변 녹음 중"
            : state === "paused"
              ? "일시정지"
              : "녹음 준비"}
      </div>
      <p className="sr-only" role="timer" aria-label="녹음 시간">
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:
        {String(seconds % 60).padStart(2, "0")}
      </p>
      {warning && (
        <p className="text-sm text-danger tabular-nums">{remaining}초 남음</p>
      )}
      <p role="status" className="sr-only">
        {remaining === 30 ? "녹음 시간이 30초 남았어요." : ""}
      </p>
      {atLimit && (
        <p className="text-sm" role="status">
          3분 제한으로 녹음이 멈췄어요.
        </p>
      )}
      <div className="voice-dock">
        {replay && state === "idle" && (
          <button
            className="voice-key"
            type="button"
            aria-label="질문 다시 듣기"
            title="질문 다시 듣기"
            disabled={busy || starting}
            onClick={replay}
          >
            <Volume2 />
          </button>
        )}
        {state === "paused" && (
          <button
            type="button"
            className="voice-key"
            title="다시 녹음"
            ref={resetButton}
            aria-label="다시 녹음"
            disabled={busy}
            onClick={reset}
          >
            <RotateCcw />
          </button>
        )}
        <button
          type="button"
          className="voice-key"
          title={
            state === "idle"
              ? "녹음 시작"
              : state === "paused"
                ? "녹음 계속"
                : "일시정지"
          }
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
        {state !== "idle" && (
          <button
            type="button"
            className="voice-key control-primary"
            title="답변 제출"
            aria-label="답변 제출"
            disabled={!canSubmit}
            onClick={send}
          >
            <Send />
          </button>
        )}
      </div>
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
        <p className="notice-error mb-4" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="voice-key"
          aria-label="다시 녹음"
          title="다시 녹음"
          onClick={reset}
          disabled={busy}
        >
          <RotateCcw />
        </button>
        {canSubmit && (
          <button
            type="button"
            className="voice-key control-primary"
            aria-label="답변 제출"
            title="답변 제출"
            onClick={() => {
              setOpen(false);
              send();
            }}
          >
            <Send />
          </button>
        )}
      </div>
    </Modal>
  );
}
