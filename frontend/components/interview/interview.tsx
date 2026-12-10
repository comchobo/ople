"use client";

import { BookOpen, Headphones, LogOut, Play, RotateCcw } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { Job } from "@/api/core";
import { Modal } from "@/components/modal";
import { useInterview } from "@/hooks/interview/use-interview";
import { InterviewIntro } from "./interview-intro";
import { InterviewOverview } from "./interview-overview";
import { Recorder } from "./recorder";
import { SpokenQuestion } from "./spoken-question";
import { VoiceButton, VoiceStatus } from "./voice-controls";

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
  const [leaving, setLeaving] = useState(false);
  const index = answers.length;
  const active = phase !== "prepare";
  return (
    <>
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-2 border-b border-rule bg-sheet px-6 py-2">
        <div className="flex items-center gap-4">
          <Image
            src="/ople-logo.svg"
            alt="Ople"
            width={74}
            height={45}
            loading="eager"
          />
          <span className="border-l border-rule pl-4 text-sm text-muted-ink">
            음성 인터뷰
          </span>
        </div>
        <VoiceButton
          alignEnd
          icon={LogOut}
          label="인터뷰 나가기"
          onClick={() => (phase === "interview" ? setLeaving(true) : exit())}
        />
      </header>
      <div className="mx-auto grid max-w-[1060px] items-start gap-8 px-6 py-8 landscape:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] landscape:gap-12 landscape:py-16">
        <InterviewOverview
          index={index}
          active={active}
          done={phase === "generating"}
        />
        <section
          aria-label="인터뷰 진행"
          className="sheet px-6 py-8 landscape:p-9"
        >
          {error ? (
            <>
              <h2 className="plan-title">질문을 준비하지 못했어요</h2>
              <p role="alert" className="notice-error my-6">
                {error}
              </p>
              <VoiceButton
                icon={RotateCcw}
                primary
                label="다시 시도"
                disabled={busy}
                onClick={() => void retry()}
              />
            </>
          ) : phase === "generating" ? (
            <VoiceStatus
              icon={BookOpen}
              title="세 플랜을 만들고 있어요"
              hint="열 가지 답변을 바탕으로 앞으로 5년의 초안을 그리고 있어요."
            />
          ) : phase === "prepare" && !busy ? (
            <InterviewIntro start={() => void start()} />
          ) : !question ? (
            <VoiceStatus
              icon={Headphones}
              title={
                index
                  ? "다음 질문을 준비하고 있어요"
                  : "첫 질문을 준비하고 있어요"
              }
              hint="준비되면 질문을 들려드릴게요."
            />
          ) : heard !== index ? (
            <SpokenQuestion
              key={index}
              src={`/api/interview/${interviewId}/questions/${index}/audio`}
              onEnd={() => setHeard(index)}
              interrupted={leaving}
            />
          ) : (
            <Recorder
              key={index}
              submit={submit}
              busy={busy}
              replay={() => setHeard(-1)}
              interrupted={leaving}
            />
          )}
        </section>
      </div>
      {leaving && (
        <Modal title="인터뷰를 나갈까요?" close={() => setLeaving(false)}>
          <p className="text-muted-ink">
            나가면 이 인터뷰를 이어갈 수 없어요. 다음에는 첫 질문부터 시작해요.
          </p>
          <div className="mt-6 flex gap-2">
            <VoiceButton
              primary
              icon={Play}
              label="인터뷰 계속하기"
              onClick={() => setLeaving(false)}
            />
            <VoiceButton icon={LogOut} label="인터뷰 나가기" onClick={exit} />
          </div>
        </Modal>
      )}
    </>
  );
}
