import type { Plan } from "@/api/core";
import { paths } from "./worksheet";

const entries = [
  {
    title: "좋은 질문으로 더 나은 제품을 만들다",
    premise: "지금의 일을 이어가는 삶",
    years: [
      ["서비스를 만드는 일을 하고 있다", "퇴근 후 동네를 산책한다"],
      ["매달 사용자 한 명을 만난다", "친구와 산책 모임을 시작한다"],
      ["새 제품의 초기 실험을 맡는다", "한 달에 한 번 부모님을 뵌다"],
      ["팀과 함께 첫 제품을 출시한다", "주말에 도예를 배우기 시작한다"],
      ["주니어 디자이너를 멘토링한다", "친구들에게 직접 만든 컵을 선물한다"],
      ["제품팀을 이끌며 리서치를 정례화한다", "계절마다 일주일씩 쉬어 간다"],
    ],
    questions: [
      "팀을 이끌어도 직접 만드는 시간이 남을까?",
      "어떤 팀에서 사용자와 가까이 일할 수 있을까?",
    ],
    scores: { resources: 8, appeal: 7, confidence: 8, coherence: 8 },
  },
  {
    title: "낯선 교실에서 배움의 첫 문을 열다",
    premise: "지금의 길을 갈 수 없다면",
    years: [
      ["팀에서 동료를 위한 교육을 맡는다", "도서관에서 주말을 보낸다"],
      ["지역 도서관 수업을 보조한다", "교사로 일하는 친구와 이야기를 나눈다"],
      ["성인 대상 짧은 수업을 직접 연다", "이직에 대비해 생활비를 모은다"],
      ["교육 기획 일을 시작한다", "새 동네에서 독서 모임에 참여한다"],
      ["배움이 낯선 사람을 위한 과정을 만든다", "친구와 매달 한 권씩 읽는다"],
      ["지역의 작은 배움터를 운영한다", "동네 사람들과 주말 식탁을 꾸린다"],
    ],
    questions: [
      "가르치는 일과 수업을 만드는 일 중 무엇이 더 즐거울까?",
      "누구와 첫 수업을 열어볼 수 있을까?",
    ],
    scores: { resources: 5, appeal: 8, confidence: 6, coherence: 8 },
  },
  {
    title: "바다 가까이 머물며 계절을 글로 남기다",
    premise: "돈과 다른 사람의 시선을 내려놓는다면",
    years: [
      ["일을 하며 짧은 여행기를 쓴다", "바닷가에서 주말을 보내곤 한다"],
      ["해안 마을에 머물며 글을 모은다", "새벽에 바닷길을 걷는다"],
      ["마을 사람들의 이야기를 인터뷰한다", "가까운 장터에서 이웃을 만난다"],
      ["계절마다 작은 소식지를 만든다", "텃밭을 가꾸기 시작한다"],
      ["글과 사진을 엮어 첫 책을 낸다", "친구들을 초대해 여름을 보낸다"],
      ["작은 작업실에서 두 번째 책을 쓴다", "돌아온 철새를 노트에 기록한다"],
    ],
    questions: [
      "여행이 끝난 뒤에도 이곳의 일상이 좋을까?",
      "혼자 쓰는 시간과 사람을 만나는 시간을 어떻게 나눌까?",
    ],
    scores: { resources: 0, appeal: 9, confidence: 4, coherence: 7 },
  },
];

export const examples: Plan[] = entries.map((entry, index) => ({
  kind: paths[index].id,
  template_version: 1,
  title: entry.title,
  description: entry.premise,
  questions: entry.questions,
  scores: entry.scores,
  pieces: entry.years.flatMap((pair, year) =>
    pair.map((title, column) => ({
      id: `example-${index}-${year}-${column}`,
      title,
      description: "",
      category: column === 0 ? "work" : "rest",
      start: Math.min(59, year * 12),
      duration: 1,
    })),
  ),
}));
