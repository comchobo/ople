import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Piece, Plan } from "@/api/core";
import { paintPaper } from "./plan-paper";
import { useTimelineExport } from "./use-timeline-export";

const piece: Piece = {
  id: "p",
  title: "작은 실험",
  description: "",
  category: "work",
  start: 12,
  duration: 6,
};
const plan: Plan = {
  kind: "첫 번째 플랜",
  title: "나의 삶",
  description: "",
  pieces: [piece],
  questions: ["어떤 점을 탐색할까?"],
  scores: { resources: 0 },
  ink: {
    layout: 2,
    strokes: [[{ x: 30, y: 35, pressure: 0.5 }]],
    erased_draft: [
      { block: "question:0", path: [{ x: 40, y: 6, pressure: 0.5 }] },
    ],
  },
};
beforeEach(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: vi.fn().mockResolvedValue([]) },
  });
});
afterEach(() => {
  Reflect.deleteProperty(document, "fonts");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function canvasContext() {
  const context = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 14 })),
    arc: vi.fn(),
    fill: vi.fn(),
    set globalCompositeOperation(value: string) {
      composites.push(value);
    },
  };
  const composites: string[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  return { ...context, composites };
}

it("이전 필기의 밑줄과 지운 자국은 저장 당시 활동의 좌표에서 다시 열린다", () => {
  const ctx = canvasContext();
  const old = {
    ...plan,
    ink: {
      strokes: [[{ x: 60, y: 400, pressure: 0.5 }]],
      erased_draft: [
        {
          block: "piece:start:p:title",
          path: [{ x: 60, y: 8, pressure: 0.5 }],
        },
      ],
    },
  };
  paintPaper(document.createElement("canvas"), old);
  expect(ctx.fillText).toHaveBeenCalledWith(
    piece.title,
    56,
    expect.any(Number),
  );
  expect(ctx.arc).toHaveBeenCalledWith(60, 400, 2.25, 0, 2 * Math.PI);
  expect(ctx.arc).toHaveBeenCalledWith(60, 8, 12, 0, 2 * Math.PI);
});

it("월 위치를 PNG에 반영하고 파일명을 정리해 다운로드한 뒤 URL을 해제한다", async () => {
  vi.useFakeTimers();
  const context = canvasContext();
  const blob = new Blob(["png"], { type: "image/png" });
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
    done(blob),
  );
  const createObjectURL = vi.fn(() => "blob:timeline");
  const revokeObjectURL = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    },
  );
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  const { result } = renderHook(() => useTimelineExport());
  let pending!: Promise<void>;
  act(() => {
    pending = result.current.download(plan, "계획/A:B");
  });
  expect(result.current.exporting).toBe(true);
  await act(async () => {
    await pending;
  });
  expect(result.current.exporting).toBe(false);
  expect(result.current.error).toBe("");
  for (const text of [
    "나의 삶",
    "0년 · 지금",
    "5년",
    "작은 실험",
    "어떤 점을 탐색할까?",
    "나의 자원",
    "선호도: 차가움 ↔ 뜨거움",
    "자신감: 비어 있음 ↔ 가득 참",
    "0",
  ]) {
    expect(context.fillText).toHaveBeenCalledWith(
      text,
      expect.any(Number),
      expect.any(Number),
    );
  }
  expect(context.composites).toContain("destination-out");
  expect(context.arc).toHaveBeenCalledWith(30, 35, 2.25, 0, 2 * Math.PI);
  expect(context.arc).toHaveBeenCalledWith(40, 6, 12, 0, 2 * Math.PI);
  expect(createObjectURL).toHaveBeenCalledWith(blob);
  const anchor = click.mock.instances[0] as HTMLAnchorElement;
  expect(anchor.download).toBe("계획_A_B.png");
  expect(anchor.href).toBe("blob:timeline");
  expect(revokeObjectURL).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10000);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:timeline");
});

it("Canvas 인코딩 실패를 오류 상태로 제공하고 다운로드하지 않는다", async () => {
  canvasContext();
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
    done(null),
  );
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  const { result } = renderHook(() => useTimelineExport());
  await act(async () => {
    await result.current.download(plan, "계획");
  });
  expect(result.current.error).toBe("이미지 생성에 실패했습니다.");
  expect(result.current.exporting).toBe(false);
  expect(click).not.toHaveBeenCalled();
});

it("안전한 이미지 크기를 초과하면 PNG를 인코딩하지 않는다", async () => {
  const { result } = renderHook(() => useTimelineExport());
  canvasContext();
  const encode = vi.spyOn(HTMLCanvasElement.prototype, "toBlob");
  await act(async () => {
    await result.current.download(
      { ...plan, pieces: Array.from({ length: 3000 }, () => piece) },
      "계획",
    );
  });
  expect(result.current.error).toBe(
    "플랜이 너무 길어 종이 영역에 모두 표시할 수 없어요.",
  );
  expect(result.current.exporting).toBe(false);
  expect(encode).not.toHaveBeenCalled();
});

it("타임라인이 길어져도 탐색 질문에 지운 자국이 붙어 있고 활동을 모두 그린다", () => {
  const context = canvasContext();
  const canvas = document.createElement("canvas");
  const initial = paintPaper(canvas, plan);
  const original = context.translate.mock.calls[0][1];
  const rating = initial.blocks.find(({ id }) => id === "rating:resources");
  if (!rating) throw new Error("자기평가 위치 누락");
  context.translate.mockClear();
  context.fillText.mockClear();
  context.arc.mockClear();
  const expanded = paintPaper(canvas, {
    ...plan,
    ink: {
      layout: 2,
      strokes: [
        [{ x: 65, y: original + 10, pressure: 0.5 }],
        [{ x: 130, y: rating.top + 10, pressure: 0.5 }],
      ],
      erased_draft: plan.ink?.erased_draft ?? [],
      anchors: [
        { block: "question:0", top: original },
        { block: rating.id, top: rating.top },
      ],
    },
    pieces: Array.from({ length: 201 }, () => ({
      ...piece,
      description: "한 줄\n두 줄\n세 줄\n네 줄",
    })),
  });
  expect(context.translate.mock.calls[0][1]).toBeGreaterThan(original);
  const expandedRating = expanded.blocks.find(({ id }) => id === rating.id);
  if (!expandedRating) throw new Error("자기평가 위치 누락");
  expect(expandedRating.top).toBeGreaterThan(rating.top);
  expect(context.arc).toHaveBeenCalledWith(
    130,
    expandedRating.top + 10,
    2.25,
    0,
    2 * Math.PI,
  );
  expect(context.arc).toHaveBeenCalledWith(
    65,
    context.translate.mock.calls[0][1] + 10,
    2.25,
    0,
    2 * Math.PI,
  );
  expect(
    context.fillText.mock.calls.filter(([text]) => text === piece.title),
  ).toHaveLength(201);
  expect(canvas.width * canvas.height).toBeLessThan(12_020_000);
});
