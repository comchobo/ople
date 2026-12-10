import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Piece, Plan } from "@/api/core";
import { letterStrokes } from "./draft-lettering";
import { useTimelineExport } from "./use-timeline-export";
import { packPaths, paintPaper, sheetPaths } from "./worksheet-paper";

vi.mock("./draft-lettering", () => ({
  letterStrokes: vi.fn((_text: string, _font: string, x: number, y: number) => [
    [{ x, y, pressure: 0.5 }],
  ]),
}));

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

it("워크시트 좌표가 아닌 획과 지우개 기록은 내보내지 않는다", () => {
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
    "대시보드",
    expect.any(Number),
    expect.any(Number),
  );
  expect(ctx.arc).not.toHaveBeenCalledWith(60, 400, 2.25, 0, 2 * Math.PI);
  expect(ctx.translate).not.toHaveBeenCalled();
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
    "0년 · 지금",
    "5년",
    "나의 자원",
    "차가움 — 뜨거움",
    "비어 있음 — 가득 참",
  ]) {
    expect(context.fillText).toHaveBeenCalledWith(
      text,
      expect.any(Number),
      expect.any(Number),
    );
  }
  expect(vi.mocked(letterStrokes).mock.calls.map(([text]) => text)).toEqual(
    expect.arrayContaining(["나의 삶", "작은 실험", "어떤 점을 탐색할까?"]),
  );
  expect(context.arc).toHaveBeenCalledWith(30, 35, 2.25, 0, 2 * Math.PI);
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

it("모든 획을 지운 뒤에도 양식은 같은 위치에 남고 초안은 다시 그리지 않는다", () => {
  const context = canvasContext(),
    canvas = document.createElement("canvas");
  const initial = paintPaper(canvas, plan);
  vi.mocked(letterStrokes).mockClear();
  context.arc.mockClear();
  const cleared = paintPaper(canvas, {
    ...plan,
    ink: packPaths(initial.ink, []),
  });
  expect(cleared.height).toBe(initial.height);
  expect(context.arc).toHaveBeenCalledTimes(4);
  expect(letterStrokes).not.toHaveBeenCalled();
  expect(cleared.describe()).not.toContain(piece.title);
});

it("활동 201개의 초안에서 게이지를 표시해도 전체 글자 획을 다시 저장하지 않고 내용을 다시 읽을 수 있다", () => {
  canvasContext();
  const canvas = document.createElement("canvas");
  const long = {
    ...plan,
    ink: null,
    scores: {},
    pieces: Array.from({ length: 201 }, (_, i) => ({
      ...piece,
      id: String(i),
    })),
  };
  const initial = paintPaper(canvas, long);
  const mark = [{ x: 65, y: initial.ink.timelineBottom + 85, pressure: 0.4 }];
  const ink = packPaths(initial.ink, [...sheetPaths(initial.ink), mark]);
  expect(ink.strokes).toEqual([mark]);
  const reopened = paintPaper(canvas, { ...long, ink: structuredClone(ink) });
  expect(reopened.describe()).toContain("13–18개월 작은 실험");
  expect(reopened.describe()).toContain("어떤 점을 탐색할까?");
  expect(sheetPaths(reopened.ink)).toEqual(
    sheetPaths(initial.ink).concat([mark]),
  );
});
