import type { Plan } from "@/api/core";

const drafts = [
  [
    "제품 디자이너",
    "작은 팀에서 오래 쓰이는 제품을 만든다",
    [
      "디자이너 3년 차",
      "사용자 다섯 명 만나기",
      "첫 제품 출시",
      "후배와 팀 꾸리기",
      "주 4일 작업 실험",
    ],
    [
      "작은 팀에서도 사용자를 자주 만날 수 있을까?",
      "일주일 중 하루를 비우면 무엇이 달라질까?",
    ],
  ],
  [
    "동네 책방 운영자",
    "동네 책방에서 이웃과 매일 이야기를 나눈다",
    [
      "독서 모임 참여",
      "주말 책방 아르바이트",
      "가게 자리 찾기",
      "동네 책방 열기",
      "이웃과 낭독회 열기",
    ],
    [
      "책방을 유지하려면 한 달에 몇 권을 팔아야 할까?",
      "쉬는 날은 어떻게 지킬까?",
    ],
  ],
  [
    "숲을 기록하는 작가",
    "숲의 사계절을 걸으며 한 권에 담는다",
    [
      "주말 숲 산책",
      "나무 스케치 시작",
      "계절마다 같은 숲 방문",
      "작은 전시 열기",
      "첫 그림책 출간",
    ],
    ["어느 계절을 가장 오래 그리고 싶을까?", "독자를 어디서 처음 만날까?"],
  ],
] as const;
export const examples: Plan[] = drafts.map(
  ([kind, title, events, questions], i) => ({
    kind,
    title,
    description: "",
    pieces: events.map((title, j) => ({
      id: `${i}-${j}`,
      title,
      category: "work",
      description: "",
      start: j * 12,
      duration: 12,
    })),
    questions: [...questions],
    scores: {
      resources: [6, 4, 5][i],
      appeal: [8, 7, 9][i],
      confidence: [6, 5, 7][i],
      coherence: [9, 8, 9][i],
    },
    ink: {
      layout: 2,
      erased_draft: [],
      strokes: [
        [
          { x: 336, y: 235, pressure: 0.35 },
          { x: 358, y: 238, pressure: 0.45 },
          { x: 397, y: 234, pressure: 0.35 },
        ],
      ],
    },
  }),
);
