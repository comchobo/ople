import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Planner } from "@/api/core";
import { Board } from "./board";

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
  it("선택한 플랜의 편집을 열고 다른 플랜으로 전환하면 조회로 돌아간다", async () => {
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
    expect(screen.getByLabelText("플랜 1 편집 캔버스")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Life Three" }));
    expect(screen.getByRole("article", { name: "플랜 2" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "펜 편집" })).toBeNull();
  });
});
