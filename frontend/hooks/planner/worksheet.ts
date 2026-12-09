import type { Piece, Plan } from "@/api/core";

export const paths = [
  {
    id: "continuation",
    name: "첫 번째 플랜",
    prompt: "지금 가고 있거나 마음에 두었던 길을 이어간다면?",
  },
  {
    id: "alternative",
    name: "두 번째 플랜",
    prompt: "첫 번째 길이 사라진다면 어떤 삶을 살아볼까?",
  },
  {
    id: "wildcard",
    name: "세 번째 플랜",
    prompt: "돈이나 다른 사람의 시선에 얽매이지 않는다면?",
  },
] as const;
export const years = [0, 1, 2, 3, 4, 5] as const;
export const yearLabel = (year: number) => (year ? `${year}년` : "0년 · 지금");
export const paperPrompt = (plan: Plan) =>
  paths.find((p) => p.id === plan.kind)?.prompt ?? plan.kind;

export function milestones(pieces: Piece[], year: number, version?: number) {
  return pieces
    .filter((p) => {
      // The last month is the fifth anniversary milestone on new worksheets.
      if (version === 1 && p.start === 59) return year === 5;
      return year === 5
        ? p.start + p.duration === 60
        : Math.floor(p.start / 12) === year;
    })
    .sort((a, b) => a.start - b.start);
}
