type Year = readonly [work: string, life: string];

export type Example = {
  slug: string;
  name: string;
  title: string;
  premise: string;
  timeline: readonly [Year, Year, Year, Year, Year, Year];
  questions: readonly [string, string] | readonly [string, string, string];
  ratings: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
  ];
};

const today = [
  "출판사에서 책을 편집한다.",
  "주말마다 동네를 걸으며 사진을 찍는다.",
] as const;

export const examples: readonly Example[] = [
  {
    slug: "editor",
    name: "첫 번째 플랜",
    title: "좋아하는 이야기를 책으로 엮으며 오래 일한다",
    premise: "지금 가는 길을 이어간다면",
    timeline: [
      today,
      [
        "처음으로 에세이 한 권을 맡는다.",
        "퇴근 후 사진을 인화해 앨범에 붙인다.",
      ],
      [
        "신인 작가와 원고를 함께 다듬는다.",
        "친구들과 동네 산책 모임을 만든다.",
      ],
      [
        "편집팀에 원고 피드백 모임을 연다.",
        "여름 휴가에 혼자 기차 여행을 간다.",
      ],
      [
        "작은 에세이 시리즈를 기획한다.",
        "작업실 한쪽에 읽고 싶은 책을 모은다.",
      ],
      ["시리즈의 첫 세 권을 출간한다.", "한 달에 한 번 집에서 책 모임을 연다."],
    ],
    questions: [
      "어떤 이야기를 오래 다뤄도 즐거울까?",
      "마감이 몰려도 나만의 시간을 지킬 수 있을까?",
    ],
    ratings: [76, 72, 78, 83],
  },
  {
    slug: "neighborhood",
    name: "두 번째 플랜",
    title: "동네 사람들의 기억을 모아 전시로 나눈다",
    premise: "지금의 길을 선택할 수 없다면",
    timeline: [
      today,
      [
        "출판을 떠나 동네 구술 기록에 참여한다.",
        "가까운 시장에서 단골 가게를 찾는다.",
      ],
      [
        "상인들의 이야기를 짧은 글로 남긴다.",
        "이웃과 필름 카메라를 빌려 쓴다.",
      ],
      [
        "도서관과 함께 기록 워크숍을 연다.",
        "평일 저녁에 가족과 식사하는 날을 정한다.",
      ],
      [
        "사진과 음성을 모아 순회 전시를 연다.",
        "함께 기록한 이웃들과 나들이를 간다.",
      ],
      [
        "주민이 직접 운영하는 기록 모임을 돕는다.",
        "이사 온 이웃에게 동네를 안내한다.",
      ],
    ],
    questions: [
      "기록을 같이 만들고 싶은 사람은 누구일까?",
      "작은 전시는 어떤 공간에서 시작할 수 있을까?",
    ],
    ratings: [52, 84, 55, 81],
  },
  {
    slug: "coast",
    name: "세 번째 플랜",
    title: "바닷길을 걸으며 계절의 변화를 사진으로 남긴다",
    premise: "돈과 다른 사람의 시선에서 자유롭다면",
    timeline: [
      today,
      [
        "한 계절 동안 바닷마을을 걸으며 찍는다.",
        "해 뜨는 시간에 맞춰 하루를 시작한다.",
      ],
      [
        "같은 바닷길을 사계절에 걸쳐 기록한다.",
        "제철 재료로 혼자 먹을 밥을 짓는다.",
      ],
      [
        "사진과 산책 노트로 작은 책을 엮는다.",
        "친구를 초대해 평소 걷는 길을 함께 걷는다.",
      ],
      [
        "마을의 빈 가게에서 사진을 보여준다.",
        "태풍이 오는 달엔 집에서 필름을 정리한다.",
      ],
      [
        "사라지는 바닷길을 다음 사진집에 담는다.",
        "오래 머물고 싶은 마을에 자리를 잡는다.",
      ],
    ],
    questions: [
      "하루를 걷고 찍는 리듬이 나에게 맞을까?",
      "한 달 동안 먼저 살아본다면 어디가 좋을까?",
    ],
    ratings: [24, 94, 0, null],
  },
];
