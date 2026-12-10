"use client";

import { Play, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import type { Job } from "@/api/core";
import { useInterview } from "@/hooks/interview/use-interview";
import { Recorder } from "./recorder";
import { SpokenQuestion } from "./spoken-question";
import { VoiceOrb } from "./voice-orb";

export function Interview({
  exit,
  generated,
}: {
  exit: () => void;
  generated: (job: Job) => void;
}) {
  const {
    interviewId,
    answers,
    question,
    phase,
    busy,
    error,
    submit,
    start,
    retry,
  } = useInterview(generated);
  const [heard, setHeard] = useState(-1);
  const index = answers.length;
  return (
    <section className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex flex-wrap items-center gap-4 px-6 py-4">
        <span className="plan-title">Ople</span>
        <h1 className="sr-only">음성 인터뷰</h1>
        <div className="ml-auto flex items-center gap-3">
          {phase === "interview" && (
            <span className="text-sm tabular-nums">
              질문 {String(index + 1).padStart(2, "0")} / 10
            </span>
          )}
          <button
            type="button"
            className="voice-key"
            title="인터뷰 나가기"
            aria-label="인터뷰 나가기"
            onClick={exit}
          >
            <X />
          </button>
        </div>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-8 text-center">
        {!(phase === "interview" && question && heard === index) && (
          <VoiceOrb />
        )}
        {phase === "prepare" ? (
          <>
            <h2 className="page-title after:mx-auto">음성 인터뷰</h2>
            <p className="max-w-prose text-muted-ink">
              열 가지 질문에 목소리로 답해주세요. 중단한 인터뷰는 이어갈 수
              없습니다. 녹음 원본은 서버에 영구 보관되며 답변은 Cloudflare와
              Ollama로 처리합니다. 질문 음성은 Amazon Polly로 만듭니다.
            </p>
            <button
              type="button"
              className="voice-key control-primary"
              aria-label="인터뷰 시작"
              title="인터뷰 시작"
              disabled={busy}
              onClick={() => void start()}
            >
              <Play />
            </button>
          </>
        ) : phase === "generating" ? (
          <p role="status">세 플랜을 만들고 있어요.</p>
        ) : !question ? (
          <p role="status">
            {busy ? "다음 질문 준비 중" : "다음 질문을 준비하지 못했어요."}
          </p>
        ) : heard !== index ? (
          <SpokenQuestion
            key={index}
            src={`/api/interview/${interviewId}/questions/${index}/audio`}
            onEnd={() => setHeard(index)}
          />
        ) : (
          <Recorder
            key={index}
            submit={submit}
            busy={busy}
            replay={() => setHeard(-1)}
          />
        )}
        {error && (
          <div
            role="alert"
            className="notice-error grid justify-items-center gap-2"
          >
            <p>{error}</p>
            <button
              type="button"
              className="voice-key"
              aria-label="다시 시도"
              title="다시 시도"
              disabled={busy}
              onClick={() => void retry()}
            >
              <RotateCcw />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
