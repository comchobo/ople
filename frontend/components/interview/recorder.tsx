"use client";

import { Headphones, Mic, Pause, Play, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import {
  RECORDING_LIMIT_SECONDS,
  useRecorder,
} from "@/hooks/interview/use-recorder";
import { VoiceButton, VoiceStatus } from "./voice-controls";

export function Recorder({
  submit,
  busy,
  replay,
  interrupted = false,
}: {
  submit: (blob: Blob, duration: number) => Promise<void>;
  busy: boolean;
  replay?: () => void;
  interrupted?: boolean;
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
  const remaining = RECORDING_LIMIT_SECONDS - seconds;
  const limit = remaining === 0;
  const [dismissed, setDismissed] = useState(false);
  const resetButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (interrupted && state === "recording") pause();
  }, [interrupted, state, pause]);
  const canSubmit = !busy && state !== "idle" && seconds >= 1 && !oversized;
  const title = busy
    ? "답변을 확인하고 있어요"
    : limit
      ? "3분 제한으로 녹음이 멈췄어요."
      : state === "recording"
        ? "답변 녹음 중"
        : state === "paused"
          ? "녹음을 잠시 멈췄어요"
          : starting
            ? "마이크를 준비하고 있어요"
            : "이제 내 이야기 차례예요";
  const hint = busy
    ? "녹음한 목소리를 글로 옮기고 있어요."
    : limit
      ? "이 답변을 제출하거나 처음부터 다시 녹음할 수 있어요."
      : state === "recording"
        ? "말을 마치면 종이비행기 버튼으로 답변을 제출해 주세요."
        : state === "paused"
          ? "쉬는 시간은 녹음 시간에 포함되지 않아요."
          : "생각이 정리되면 마이크 버튼을 눌러 주세요.";
  const begin = () => {
    setDismissed(false);
    void start();
  };
  return (
    <>
      <VoiceStatus
        title={title}
        hint={hint}
        icon={state === "paused" && !busy ? Pause : Mic}
        recording={!busy && state === "recording"}
      />
      {!busy && (
        <>
          <div className="my-6 border-y border-rule py-5">
            <div className="text-sm text-muted-ink">녹음 시간</div>
            <span
              role="timer"
              aria-label="녹음 시간"
              className="text-3xl font-semibold tabular-nums"
            >
              {String(Math.floor(seconds / 60)).padStart(2, "0")}:
              {String(seconds % 60).padStart(2, "0")}
            </span>
            <span className="ml-2 text-muted-ink">/ 3:00</span>
            {remaining > 0 && remaining <= 30 && (
              <span className="ml-4 text-sm text-danger tabular-nums">
                {remaining}초 남음
              </span>
            )}
          </div>
          <p className="sr-only" role="status">
            {remaining === 30 ? "녹음 시간이 30초 남았어요." : ""}
          </p>
          {error && (
            <p className="notice-error" role="alert">
              {error}
            </p>
          )}
          <div className="voice-dock">
            {state !== "idle" && (
              <VoiceButton
                primary
                icon={Send}
                label="답변 제출"
                disabled={!canSubmit}
                onClick={send}
              />
            )}
            <VoiceButton
              primary={state === "idle"}
              icon={
                state === "idle" ? Mic : state === "recording" ? Pause : Play
              }
              label={
                state === "idle"
                  ? "녹음 시작"
                  : state === "recording"
                    ? "녹음 일시정지"
                    : "녹음 계속"
              }
              disabled={starting || limit || oversized}
              onClick={
                state === "idle"
                  ? begin
                  : state === "recording"
                    ? pause
                    : resume
              }
            />
            {state === "idle" && replay && (
              <VoiceButton
                icon={Headphones}
                label="질문 다시 듣기"
                disabled={starting}
                onClick={replay}
              />
            )}
            {state === "paused" && (
              <VoiceButton
                icon={RotateCcw}
                label="다시 녹음"
                ref={resetButton}
                onClick={reset}
              />
            )}
          </div>
        </>
      )}
      {limit && !dismissed && !busy && (
        <Modal
          title="3분 제한으로 녹음이 멈췄어요."
          close={() => setDismissed(true)}
          returnFocusRef={resetButton}
        >
          <p className="text-muted-ink">
            이 답변을 제출하거나 처음부터 다시 녹음할 수 있어요.
          </p>
          {error && (
            <p className="notice-error mt-4" role="alert">
              {error}
            </p>
          )}
          <div className="voice-dock">
            {canSubmit && (
              <VoiceButton
                primary
                icon={Send}
                label="답변 제출"
                onClick={() => {
                  setDismissed(true);
                  send();
                }}
              />
            )}
            <VoiceButton icon={RotateCcw} label="다시 녹음" onClick={reset} />
          </div>
        </Modal>
      )}
    </>
  );
}
