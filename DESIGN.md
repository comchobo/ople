---
version: alpha
name: Ople
description: 세 가지 삶을 그리는 따뜻한 손글씨 오디세이 플래너
colors:
  primary: "#8F3C2B"
  onPrimary: "#FFFFFF"
  primaryHover: "#763022"
  paper: "#FAF4EA"
  desk: "#EEE7DD"
  sheet: "#FFFDF8"
  ink: "#2F2421"
  mutedInk: "#6D5A52"
  apricot: "#F5CCB8"
  rule: "#E5D5C7"
  controlBorder: "#8B7164"
  focus: "#315C51"
  danger: "#9A302D"
typography:
  display:
    fontFamily: "Gaegu, Gowun Dodum, sans-serif"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 1.15
  planTitle:
    fontFamily: "Gaegu, Gowun Dodum, sans-serif"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1.25
  plannerText:
    fontFamily: "Gowun Dodum, sans-serif"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Pretendard, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "Pretendard, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Pretendard, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.45
rounded:
  control: 8px
  sheet: 12px
  pill: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  section: 32px
  major: 48px
  touchTarget: 44px
---

# Ople 디자인 시스템

## Overview

Ople은 지금을 출발점으로 앞으로 5년 동안 살아볼 세 가지 삶을 그리는
오디세이 플래너다. 제품 동작과 용어는 [Ople 제품 요구사항](PRD.md)을 따른다.

친구가 건네준 다이어리 한 장처럼, 화면은 따뜻하고 기록은 개인적으로 느껴져야
한다. 종이색 바탕과 잉크색 글씨를 기본으로 하고, 손으로 그은 살구빛 밑줄은
화면을 대표하는 제목에 한 번만 사용한다.

## Colors

- `desk`는 최대 폭을 넘는 작업면 바깥 여백에만 사용한다. `paper`는 앱 화면 바탕, `sheet`는 플랜과 입력 영역의 바탕으로 사용한다.
- `ink`는 제목·본문, `mutedInk`는 보조 설명으로 사용한다. `apricot` 위에
  글자가 필요하면 `ink`를 사용한다.
- `primary`와 `onPrimary`는 해당 화면의 주 동작에 사용한다. 호버 시에는
  `primaryHover`를 사용한다. 세 플랜은 같은 종이와 서체를 사용한다.
- `rule`은 장식용 종이 구분선에만 쓴다. 입력 외곽선처럼 조작에 필요한 경계는
  `controlBorder`로, 키보드 포커스는 `focus`로 표시한다. 채워진 버튼의
  포커스 링은 버튼과 2px 간격을 둔다.
- 오류에는 `danger`와 원인·다음 행동을 설명하는 문구를 함께 쓴다. 녹음과
  자기평가 상태도 색만으로 구분하지 않는다.
- 일반 텍스트는 배경과 4.5:1 이상, 조작에 필요한 경계·포커스 지표는 인접
  배경과 3:1 이상의 대비를 유지한다.

## Typography

- Ople 워드마크는 손으로 쓴 형태를 사용한다. `display`는 화면을 대표하는
  문구에, `planTitle`은 플랜의 6단어 제목과 짧은 종이 라벨에 사용한다.
- 5년 타임라인의 기록과 탐색 질문에는 획이 단정한 `plannerText`를 쓴다.
  플랜 제목과 기록은 공간이 부족하면 줄을 바꾼다. 크기를 줄이거나 말줄임표로
  자르지 않는다.
- 안내, 버튼, 입력, 연도, 진행 번호, 시간, 평가 수치에는 Pretendard를 쓴다.
  남은 시간에는 고정 폭 숫자를 사용해 초가 바뀌어도 배치가 움직이지 않게 한다.

## Layout

Life One / Life Two / Life Three는 종이 밖에서 전환한다. 종이 안에는 6단어 제목, 0~5년 가로 타임라인, 네 게이지의 대시보드, 탐색 질문만 배치한다. 홈 예시와 PNG에도 같은 양식을 쓴다.

- 작업면의 최대 폭은 iPad Air 11인치(M4)를 기준으로 세로 820px, 가로 1180px로 정한다(CSS px).
  각 방향에서 화면이 최대 폭 이하면 전체 폭을 채우고, 초과하면 작업면을 가운데에 둔다.
  이 기준은 페이지 전체에 적용하며, 대화상자나 본문의 읽기 폭은 용도에 맞게 둔다.
  화면 폭에 따른 추가 배치는 두지 않는다. 두 방향 모두 터치와 펜 조작을 지원한다.
- 세로에서는 예시 선택 목록을 종이 위에, 가로에서는 종이 왼쪽에 둔다.
  음성 인터뷰는 방향에 관계없이 질문 재생 후 녹음 조작을 같은 작업면에 순차적으로 표시한다.
- 페이지 좌우 여백은 `xl`, 섹션 간격은 `section`을 기본으로 하고, 터치 영역은
  가로·세로 모두 최소 `touchTarget`을 확보한다.
- 플랜 선택 항목은 같은 폭으로 배치하고, 타임라인에서 같은 연도의 일과 개인 생활
  기록은 함께 묶는다.
- 읽기용 텍스트는 작업면 안에서 줄바꿈한다. 편집 캔버스는 원본
  비율과 획의 위치를 유지하고 확대·이동으로 살펴볼 수 있게 한다.

## Elevation & Depth

바탕색과 여백으로 층을 나눈다. 플랜 선택 항목에 그림자로 우위를 주지 않는다. 펜 도구가 캔버스와 겹치는 경우처럼
조작 영역을 분리해야 할 때만 약한 그림자를 쓴다. PNG에 화면 조작 UI의 그림자를
포함하지 않는다.

## Shapes

종이 영역에는 `rounded.sheet`, 버튼과 입력에는 `rounded.control`을
쓴다. 짧은 상태 표시에만 `rounded.pill`을 사용한다. 손으로 그은 밑줄을 버튼
테두리나 타임라인 눈금에 반복하지 않는다.

## Motion & Micro-interaction

- 버튼·입력의 색 전환은 150ms 이내로 한다. 포커스 표시와 녹음 상태 변경은 즉시
  반영한다.
- 모션이 없어도 상태 변화를 알 수 있어야 한다. 모션 줄이기 설정에서는 장식
  전환을 생략한다.

## Voice & Content Strategy

- 친근하지만 친밀함을 강요하지 않는다. 대표 문구 예시:
  `앞으로의 5년, 어떤 삶을 살아볼까요?`
- `정답`, `추천`, `점수가 높은 플랜`처럼 한 방향을 더 낫다고 표현하지 않는다.
- 버튼에는 결과를 알 수 있는 동사를 쓴다. 예: `인터뷰 시작`, `녹음 다시 하기`,
  `PNG 저장`. 오류가 나면 다음 행동을 알려준다. 예:
  `답변을 인식하지 못했어요. 같은 질문에 다시 답해 주세요.`
- PNG 저장에 실패하면 현재 플랜의 저장 버튼 가까이에 다시 시도할 수 있다는
  안내를 표시한다.

## Components

### 플랜 워크시트

종이 밖의 플랜 이름은 대안을 식별하는 레이블로, 6단어 제목은 종이의 대표 제목으로 쓴다.
제목 아래에 5년 타임라인을 두고, 그 아래에 자기평가 대시보드와 탐색 질문을 배열한다.
홈 예시·조회·편집·PNG에 같은 워크시트를 쓴다. 예시라는 표시는 선택 목록에 한 번 붙인다.

### 인터뷰 상태

- 진행 번호에는 `질문 1 / 10`처럼 현재와 전체를 함께 표시한다.
- 녹음 상태는 움직이지 않는 표시와 `녹음 중` 문구로 함께 알린다. 보조 기술에는
  남은 시간이 30초일 때와 녹음이 끝날 때 알리고, 초마다 반복해서 읽지 않는다.
- 대기 상태는 `답변을 확인하고 있어요`, `세 플랜을 만들고 있어요`처럼 현재
  처리 중인 작업을 문구로 알린다.

### 자기평가

항목 순서는 플랜마다 동일하게 유지하고, `미평가`는 선택된 최저값과 구별한다.
선호도와 자신감은 선택 위치나 채움뿐 아니라 척도 양끝에 텍스트 레이블을 두어
값의 의미를 알 수 있게 한다.

### 편집 도구

캔버스와 도구 영역을 분리하고, 선택한 도구는 아이콘과 레이블로 알 수 있게 한다.
지우기 도구에는 `AI 초안 지우기`, `내 획 지우기`처럼 적용 대상을 명시한다.

### PNG 내보내기

이미지는 6단어 제목을 포함한 원본 종이 영역의 경계와 비율을 사용하고, 글자와
획의 상대 위치를 유지한다. 게시 매체의 비율에 맞춰 자르거나 재배치하지 않으며,
탐색 및 편집 조작 요소는 이미지에서 제외한다.

### 입력과 상태 버튼

입력마다 보이는 레이블을 두고 오류를 해당 입력 가까이에 표시한다. 비밀번호
표시 버튼은 다음 동작에 맞춰 `비밀번호 보기` 또는 `비밀번호 숨기기`로 표시한다.
즐겨찾기 버튼은 아이콘 모양과 접근 가능한 이름으로 상태를 구분한다.

## Do's and Don'ts

- Ople 서비스 로고를 표시할 때는 텍스트나 도형으로 새로 구현하지 않고
  [기존 로고 에셋](frontend/public/ople-logo.svg)을 사용한다.
- 예시와 PNG에서 긴 한국어 제목, 여러 줄의 타임라인 기록, 최소값을 포함한
  자기평가를 확인한다.
- 태블릿 세로·가로 방향과 텍스트 확대 상태에서 타임라인을 읽을 수 있고 조작
  요소가 가려지지 않는지 확인한다. 키보드로 조작할 때 선택 상태와 포커스가
  구별되어야 한다.
- 손글씨를 흉내 내려고 텍스트를 기울이거나, 종이 느낌을 내려 글자 뒤에 강한
  질감을 얹지 않는다.
- 플랜을 순위표처럼 보이게 하거나 종합 점수로 시각적 우위를 주지 않는다.

형식: [Google Stitch DESIGN.md 명세][stitch-spec].

[stitch-spec]: https://github.com/google-labs-code/design.md/blob/main/docs/spec.md
