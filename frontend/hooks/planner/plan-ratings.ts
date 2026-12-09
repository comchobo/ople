import type { ScoreKey } from "@/api/core";

export const ratingLabels = {
  resources: "나의 자원",
  appeal: "선호도",
  confidence: "자신감",
  coherence: "일관성",
};

export const scales: Record<ScoreKey, [string, string]> = {
  resources: ["0", "100"],
  appeal: ["차가움", "뜨거움"],
  confidence: ["비어 있음", "가득 참"],
  coherence: ["0", "100"],
};

export const scoreKeys = Object.keys(ratingLabels) as ScoreKey[];

export function ratingValue(key: ScoreKey, value?: number) {
  if (value == null) return "미평가";
  return key === "resources" || key === "coherence"
    ? String(value * 10)
    : `${value} / 10`;
}
