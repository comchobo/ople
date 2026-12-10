import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Planner } from "@/api/core";
import { Board } from "./board";
import { PieceEditor } from "./piece-editor";
import { RatingEditor, RatingSummary } from "./rating-editor";

const planner: Planner = {
  id: "p",
  name: "나의 계획",
  created_at: "2026-11-17T00:00:00",
  is_favorite: false,
  plans: [
    "현재 방향을 발전시키는 계획",
    "다른 방향을 탐색하는 계획",
    "원하는 삶에서 출발하는 계획",
  ].map((kind, i) => ({
    kind,
    title: `플랜 ${i}`,
    description: "설명",
    scores: {},
    pieces: [
      {
        id: `piece${i}`,
        title: "작은 실험",
        description: "주말에 시도",
        category: "creative",
        start: 0,
        duration: 6,
      },
    ],
  })),
};

describe("플래너 편집", () => {
  it("평가 요약은 0점과 미평가를 구분해 표시한다", () => {
    const { container } = render(
      <RatingSummary scores={{ resources: 0, appeal: 8 }} />,
    );
    const values = container.querySelectorAll("[data-score]");
    expect(values[0]).toHaveTextContent("자원 0");
    expect(values[0].querySelector("span")).toHaveStyle({
      width: "0%",
    });
    expect(values[1]).toHaveTextContent("선호도 8 / 10");
    expect(values[1].querySelector("span")).toHaveStyle({
      width: "80%",
    });
    expect(values[2]).toHaveTextContent("자신감 미평가");
    expect(values[3]).toHaveTextContent("일관성 미평가");
  });
  it("PNG 생성 실패를 보드에 표시하고 다시 저장할 수 있게 한다", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load: vi.fn().mockResolvedValue([]) },
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
      render(
        <Board
          planner={planner}
          change={vi.fn()}
          list={vi.fn()}
          create={vi.fn()}
        />,
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "플랜 PNG 저장" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "이미지를 생성할 수 없습니다.",
      );
      expect(
        screen.getByRole("button", { name: "플랜 PNG 저장" }),
      ).toBeEnabled();
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });
  it("키보드로 플랜을 바꿔 선택한 플랜의 대시보드만 수정한다", async () => {
    const change = vi.fn(),
      user = userEvent.setup();
    render(
      <Board
        planner={planner}
        change={change}
        list={vi.fn()}
        create={vi.fn()}
      />,
    );
    screen.getByRole("tab", { name: "Life One" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByRole("tab", { name: "Life Two", selected: true }),
    ).toHaveFocus();
    expect(screen.getByRole("heading", { name: "플랜 1" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "플랜 편집" }));
    await user.click(screen.getByRole("button", { name: "대시보드 평가" }));
    fireEvent.change(
      screen.getByRole("slider", { name: "나의 자원 · 미평가" }),
      { target: { value: "7" } },
    );
    await user.click(screen.getByRole("button", { name: "저장" }));
    const updated = change.mock.calls[0][0] as Planner;
    expect(updated.plans[0]).toEqual(planner.plans[0]);
    expect(updated.plans[1].scores.resources).toBe(7);
    expect(screen.queryByText("저장됨")).not.toBeInTheDocument();
  });
  it("활동 시작을 옮기면 기간이 60개월을 넘지 않도록 줄인다", async () => {
    const save = vi.fn(),
      user = userEvent.setup();
    render(
      <PieceEditor
        piece={planner.plans[0].pieces[0]}
        save={save}
        close={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("시작 월"), {
      target: { value: "59" },
    });
    expect(screen.getByLabelText("기간 (개월)")).toHaveValue(2);
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ start: 58, duration: 2 }),
    );
  });
  it("자가평가는 직접 입력하며 초기화할 수 있다", async () => {
    const save = vi.fn(),
      user = userEvent.setup();
    render(
      <RatingEditor plan={planner.plans[0]} save={save} close={vi.fn()} />,
    );
    fireEvent.change(
      screen.getByRole("slider", { name: "나의 자원 · 미평가" }),
      {
        target: { value: "8" },
      },
    );
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(save).toHaveBeenCalledWith({
      resources: 8,
    });
    await user.click(screen.getByRole("button", { name: "평가 초기화" }));
    expect(save).toHaveBeenLastCalledWith({});
  });
});
