import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Planner } from "@/api/core";
import { Board } from "./board";
import { RatingEditor } from "./rating-editor";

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
    expect(screen.getByRole("article", { name: "플랜 1" })).toBeVisible();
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
