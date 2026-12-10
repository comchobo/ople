import type { ScoreKey } from "@/api/core";

export const ratingLabels = {
  resources: "나의 자원",
  appeal: "선호도",
  confidence: "자신감",
  coherence: "일관성",
};

export const scoreKeys = Object.keys(ratingLabels) as ScoreKey[];
