"use client";

import { useState } from "react";
import type { Plan, ScoreKey } from "@/api/core";
import { Modal } from "@/components/modal";

const ratingLabels: Record<ScoreKey, string> = {
  resources: "나의 자원",
  appeal: "선호도",
  confidence: "자신감",
  coherence: "일관성",
};
const ratingHelp: Record<ScoreKey, string> = {
  resources: "필요한 시간·돈·기술·인맥을 얼마나 갖췄나요?",
  appeal: "이 삶의 모습에 얼마나 끌리나요?",
  confidence: "실행할 수 있다는 자신감은 어느 정도인가요?",
  coherence: "내 가치와 원하는 삶에 얼마나 맞나요?",
};

const scales: Record<ScoreKey, [string, string]> = {
  resources: ["0", "100"],
  appeal: ["차가움", "뜨거움"],
  confidence: ["비어 있음", "가득 참"],
  coherence: ["0", "100"],
};

function ratingValue(key: ScoreKey, value: number) {
  return key === "resources" || key === "coherence"
    ? value * 10
    : `${value} / 10`;
}

function Scale({ score }: { score: ScoreKey }) {
  const [min, max] = scales[score];
  return (
    <div className="flex flex-wrap justify-between gap-x-2 text-sm text-muted-ink">
      <span>{min}</span>
      <span>{max}</span>
    </div>
  );
}

export function RatingSummary({ scores }: { scores: Plan["scores"] }) {
  return (
    <dl className="mt-3 grid gap-3">
      {(Object.keys(ratingLabels) as ScoreKey[]).map((key) => {
        const value = scores[key];
        return (
          <div key={key} data-score={key} className="grid gap-1 text-sm">
            <div className="flex flex-wrap justify-between gap-x-2">
              <dt>{ratingLabels[key]}</dt>{" "}
              <dd className="font-semibold tabular-nums">
                {value == null ? "미평가" : ratingValue(key, value)}
              </dd>
            </div>
            <dd>
              <div aria-hidden="true" className="h-1.5 rounded-full bg-rule">
                {value != null && (
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${value * 10}%` }}
                  />
                )}
              </div>
              {(key === "appeal" || key === "confidence") && (
                <Scale score={key} />
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function RatingEditor({
  plan,
  save,
  close,
}: {
  plan: Plan;
  save: (scores: Plan["scores"]) => void;
  close: () => void;
}) {
  const [scores, setScores] = useState<Record<ScoreKey, number>>({
    resources: 5,
    appeal: 5,
    confidence: 5,
    coherence: 5,
    ...plan.scores,
  });
  return (
    <Modal title="자기평가" close={close}>
      <p className="mb-5 text-sm text-muted-ink">
        AI의 평가가 아니라, 내가 느끼는 정도를 표시합니다.
      </p>
      {Object.entries(ratingLabels).map(([key, label]) => (
        <div className="mt-4 border-t border-rule pt-4" key={key}>
          <label className="text-sm font-semibold" htmlFor={`score-${key}`}>
            {label} · {ratingValue(key as ScoreKey, scores[key as ScoreKey])}
          </label>
          <p className="mt-1 text-sm text-muted-ink">
            {ratingHelp[key as ScoreKey]}
          </p>
          <input
            className="min-h-11 w-full"
            id={`score-${key}`}
            type="range"
            min={0}
            max={10}
            step={1}
            value={scores[key as ScoreKey]}
            aria-valuetext={String(
              ratingValue(key as ScoreKey, scores[key as ScoreKey]),
            )}
            onChange={(e) =>
              setScores({ ...scores, [key]: Number(e.target.value) })
            }
          />
          <Scale score={key as ScoreKey} />
        </div>
      ))}
      <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-rule pt-4">
        <button className="control" type="button" onClick={() => save({})}>
          평가 초기화
        </button>
        <button
          type="button"
          className="control control-primary ml-auto"
          onClick={() => save(scores)}
        >
          저장
        </button>
      </div>
    </Modal>
  );
}
