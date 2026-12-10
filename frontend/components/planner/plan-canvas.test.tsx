import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Plan, PlanInk } from "@/api/core";
import { paintPaper } from "@/hooks/planner/worksheet-paper";
import { PlanCanvas } from "./plan-canvas";

vi.mock("@/hooks/planner/worksheet-paper", async (load) => ({
  ...(await load<typeof import("@/hooks/planner/worksheet-paper")>()),
  loadPaperFonts: vi.fn().mockResolvedValue(undefined),
  paintPaper: vi.fn().mockReturnValue({
    height: 600,
    blocks: [{ id: "title", top: 60, bottom: 100, erasable: true }],
  }),
}));

it("손바닥을 무시하고 필압을 저장하며 지우기 도구를 층별로 적용한다", async () => {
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
  fireEvent.click(screen.getByRole("button", { name: "펜" }));
  fireEvent.pointerDown(canvas, palm);
  fireEvent.pointerUp(canvas, palm);
  expect(save).not.toHaveBeenCalled();
  fireEvent.pointerDown(canvas, { ...pen, pressure: 0.2 });
  fireEvent.pointerMove(canvas, { ...palm, clientX: 44, pressure: 0.5 });
  fireEvent.pointerMove(canvas, { ...pen, clientX: 40, pressure: 0.8 });
  fireEvent.pointerUp(canvas, pen);
  const ink = save.mock.calls[0][0];
  expect(ink.strokes).toEqual([
    [
      { x: 60, y: 80, pressure: 0.2 },
      { x: 80, y: 80, pressure: 0.8 },
    ],
  ]);
  rerender(<PlanCanvas plan={{ ...plan, ink }} save={save} />);
  fireEvent.click(screen.getByRole("button", { name: "AI 초안 지우기" }));
  fireEvent.pointerDown(canvas, pen);
  fireEvent.pointerUp(canvas, pen);
  const erased = save.mock.calls[1][0];
  expect(erased.strokes).toEqual(ink.strokes);
  expect(erased.erased_draft).toHaveLength(1);
  rerender(<PlanCanvas plan={{ ...plan, ink: erased }} save={save} />);
  fireEvent.click(screen.getByRole("button", { name: "내 획 지우기" }));
  fireEvent.pointerDown(canvas, pen);
  fireEvent.pointerUp(canvas, pen);
  expect(save).toHaveBeenLastCalledWith({
    layout: 2,
    strokes: [],
    erased_draft: erased.erased_draft,
    anchors: [],
  });
});
