import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Plan, PlanInk } from "@/api/core";
import { paintPaper } from "@/hooks/planner/worksheet-paper";
import { PlanCanvas } from "./plan-canvas";

vi.mock("@/hooks/planner/worksheet-paper", async (load) => ({
  ...(await load<typeof import("@/hooks/planner/worksheet-paper")>()),
  loadPaperFonts: vi.fn().mockResolvedValue(undefined),
  paintPaper: vi.fn((_canvas, plan: Plan) => ({
    height: 600,
    ink: plan.ink ?? {
      layout: 3,
      timelineTop: 140,
      timelineBottom: 380,
      questionRules: [420, 460, 500],
      strokes: [[{ x: 60, y: 80, pressure: 0.3 }]],
    },
  })),
}));

it("펜만 기록하고 하나의 지우개로 초안과 필기를 함께 지우고 복원한다", async () => {
  const plan: Plan = {
    kind: "첫 번째 플랜",
    title: "지금의 길",
    pieces: [],
    description: "",
    scores: {},
  };
  const save = vi.fn<(ink: PlanInk) => void>();
  const { rerender } = render(<PlanCanvas plan={plan} save={save} />);
  await waitFor(() => expect(paintPaper).toHaveBeenCalled());
  const canvas = screen.getByLabelText("지금의 길 편집 캔버스");
  Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
  Object.defineProperty(canvas.parentElement, "setPointerCapture", {
    value: vi.fn(),
  });
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    width: 400,
    left: 0,
    top: 0,
  } as DOMRect);
  const pen = {
    button: 0,
    pointerType: "pen",
    pointerId: 1,
    clientX: 30,
    clientY: 40,
  };
  const palm = { ...pen, pointerType: "touch", pointerId: 2 };
  fireEvent.pointerDown(canvas, { ...pen, pointerType: "mouse" });
  fireEvent.pointerUp(canvas, { ...pen, pointerType: "mouse" });
  fireEvent.pointerDown(canvas, palm);
  fireEvent.pointerUp(canvas, palm);
  expect(save).not.toHaveBeenCalled();
  fireEvent.pointerDown(canvas, { ...pen, pressure: 0.2 });
  fireEvent.pointerMove(canvas, { ...palm, clientX: 44, pressure: 0.5 });
  fireEvent.pointerMove(canvas, { ...pen, clientX: 40, pressure: 0.8 });
  fireEvent.pointerUp(canvas, pen);
  const ink = save.mock.calls[0][0];
  expect(ink.strokes).toEqual([
    [{ x: 60, y: 80, pressure: 0.3 }],
    [
      { x: 60, y: 80, pressure: 0.2 },
      { x: 80, y: 80, pressure: 0.8 },
    ],
  ]);
  rerender(<PlanCanvas plan={{ ...plan, ink }} save={save} />);
  fireEvent.click(screen.getByRole("button", { name: "지우개" }));
  fireEvent.pointerDown(canvas, pen);
  fireEvent.pointerUp(canvas, pen);
  const erased = save.mock.calls[1][0];
  expect(erased).toEqual({ ...ink, strokes: [] });
  rerender(<PlanCanvas plan={{ ...plan, ink: erased }} save={save} />);
  fireEvent.click(screen.getByRole("button", { name: "되돌리기" }));
  expect(save).toHaveBeenLastCalledWith(ink);
  fireEvent.click(screen.getByRole("button", { name: "다시 실행" }));
  expect(save).toHaveBeenLastCalledWith(erased);
});

it("두 손가락으로 확대한 뒤 남은 손가락으로 이동하고 기본 보기로 복원한다", async () => {
  const plan: Plan = {
    kind: "플랜",
    title: "새 길",
    pieces: [],
    description: "",
    scores: {},
  };
  const save = vi.fn();
  render(<PlanCanvas plan={plan} save={save} />);
  const canvas = screen.getByLabelText("새 길 편집 캔버스");
  const view = canvas.parentElement as HTMLDivElement;
  await waitFor(() => expect(paintPaper).toHaveBeenCalledWith(canvas, plan));
  Object.defineProperty(view, "setPointerCapture", { value: vi.fn() });
  vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(
    () =>
      ({
        width: 8 * Number.parseFloat(canvas.style.width || "100"),
        left: -view.scrollLeft,
        top: -view.scrollTop,
      }) as DOMRect,
  );
  const a = { pointerType: "touch", pointerId: 1, clientX: 200, clientY: 100 };
  const b = { ...a, pointerId: 2, clientX: 400 };
  fireEvent.pointerDown(view, a);
  fireEvent.pointerDown(view, b);
  fireEvent.pointerMove(view, { ...b, clientX: 500 });
  expect(canvas.getBoundingClientRect().width).toBe(1200);
  expect(view.scrollLeft).toBe(100);
  expect(view.scrollTop).toBe(50);
  fireEvent.pointerCancel(view, b);
  fireEvent.pointerMove(view, { ...a, clientY: 70 });
  expect(view.scrollTop).toBe(80);
  fireEvent.pointerUp(view, a);
  fireEvent.click(screen.getByRole("button", { name: "100% 배율로 복원" }));
  expect(canvas.getBoundingClientRect().width).toBe(800);
  expect(view.scrollLeft).toBe(0);
  expect(view.scrollTop).toBe(0);
  expect(save).not.toHaveBeenCalled();
});

it("지우개에서 굵기를 선택하면 해당 필압 배율로 다시 쓴다", async () => {
  const save = vi.fn<(ink: PlanInk) => void>();
  render(
    <PlanCanvas
      plan={{
        kind: "플랜",
        title: "새 길",
        pieces: [],
        description: "",
        scores: {},
      }}
      save={save}
    />,
  );
  const canvas = screen.getByLabelText("새 길 편집 캔버스");
  Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    width: 800,
    left: 0,
    top: 0,
  } as DOMRect);
  await waitFor(() =>
    expect(paintPaper).toHaveBeenCalledWith(canvas, expect.anything()),
  );
  const eraser = screen.getByRole("button", { name: "지우개" });
  const stroke = {
    button: 0,
    pointerType: "pen",
    pointerId: 1,
    clientX: 24,
    clientY: 32,
    pressure: 0.4,
  };
  for (const [label, pressure] of [
    ["굵은 선", 0.6],
    ["가는 선", 0.2],
  ] as const) {
    fireEvent.click(eraser);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(eraser).toHaveAttribute("aria-pressed", "false");
    fireEvent.pointerDown(canvas, stroke);
    fireEvent.pointerUp(canvas, stroke);
    expect(save.mock.lastCall?.[0].strokes.at(-1)).toEqual([
      { x: 24, y: 32, pressure },
    ]);
  }
});
