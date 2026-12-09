"use client";

import type { Job } from "@/api/core";
import { useInterview } from "@/hooks/interview/use-interview";
import { InterviewSteps } from "./interview-steps";
import { Recorder } from "./recorder";

export function Interview({
  exit,
  generated,
}: {
  exit: () => void;
  generated: (job: Job) => void;
}) {
  const {
    answers,
    question,
    summary,
    phase,
    busy,
    error,
    submit,
    start,
    retry,
    generate,
  } = useInterview(generated);
  return (
    <>
      <InterviewSteps
        current={phase === "summary" ? 1 : phase === "generating" ? 2 : 0}
      />
      {phase === "prepare" ? (
        <section className="sheet mx-auto w-full max-w-[42rem] p-6 sm:p-8">
          <h1 className="page-title mb-4">지금의 나부터 이야기해 볼까요?</h1>
          <p className="text-muted-ink">
            10개의 질문에 음성으로 답하면 세 가지 오디세이 플랜의 초안을
            만들어요.
          </p>
          <ol className="my-6 list-decimal space-y-2 rounded-lg bg-paper py-4 pr-4 pl-9 text-sm">
            <li>마이크 버튼으로 녹음을 시작하세요.</li>
            <li>일시정지 후 이어서 녹음하거나 답변을 제출하세요.</li>
            <li>
              기존 플래너는 그대로 유지됩니다. 중단한 인터뷰는 이어할 수
              없습니다.
            </li>
            <li>
              녹음 원본은 서버에 영구 보관됩니다. 답변은 Cloudflare 음성 인식과
              Ollama AI 생성에 사용됩니다.
            </li>
          </ol>
          <button
            className="control control-primary"
            disabled={busy}
            onClick={() => void start()}
            type="button"
          >
            {busy ? "질문 생성 중…" : "인터뷰 시작"}
          </button>
        </section>
      ) : phase === "interview" ? (
        <>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-primary tabular-nums">
                질문 {Math.min(answers.length + 1, 10)} / 10
              </p>
            </div>
            <button className="control" type="button" onClick={exit}>
              나가기
            </button>
          </div>
          <div className="mb-6 flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((step) => (
              <span
                key={step}
                className={`h-1.5 flex-1 rounded-full ${step <= answers.length + 1 ? "bg-primary" : "bg-rule"}`}
              />
            ))}
          </div>
          {question ? (
            <div className="grid gap-4 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <section className="sheet flex items-center p-6 sm:p-8">
                <h1 className="page-title">{question}</h1>
              </section>
              <Recorder key={answers.length} submit={submit} busy={busy} />
            </div>
          ) : (
            <p className="mt-6" role="status">
              {busy
                ? "답변을 확인하고 있어요."
                : "다음 단계를 다시 요청해주세요."}
            </p>
          )}
        </>
      ) : phase === "summary" ? (
        <section className="sheet mx-auto w-full max-w-[42rem] p-6 sm:p-8">
          <h1 className="page-title">열 가지 질문에 모두 답했어요</h1>
          <p className="mt-4 text-muted-ink">
            지금을 출발점으로 세 가지 오디세이 플랜을 그려볼 차례예요.
          </p>
          <section className="mt-6 border-t border-rule pt-4">
            <h2 className="section-title">플랜의 출발점</h2>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{summary}</p>
          </section>
          <button
            className="control control-primary mt-6"
            type="button"
            disabled={busy}
            onClick={() => void generate()}
          >
            플래너 만들기
          </button>
        </section>
      ) : (
        <section
          className="sheet mx-auto w-full max-w-[42rem] p-6 sm:p-8"
          role="status"
        >
          <h1 className="page-title mb-4">세 플랜을 만들고 있어요</h1>
          <p>
            화면을 떠나도 생성 결과는 내 플래너 목록에서 확인할 수 있습니다.
          </p>
        </section>
      )}
      {error && (
        <div
          className="notice-error mx-auto mt-6 w-full max-w-[42rem]"
          role="alert"
        >
          <p>{error}</p>
          <button
            className="control mt-3"
            type="button"
            disabled={busy}
            onClick={() => void retry()}
          >
            다시 시도
          </button>
        </div>
      )}
    </>
  );
}
