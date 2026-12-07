import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AuthProvider } from "@/hooks/auth/use-auth";
import { HomeScreen } from "./home-screen";

it("인증 확인을 기다리지 않고 세 플랜의 전체 예시와 읽기 링크를 표시한다", () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
  render(
    <AuthProvider>
      <HomeScreen />
    </AuthProvider>,
  );
  expect(screen.getByRole("link", { name: "인터뷰 시작" })).toHaveAttribute(
    "href",
    "/planners/new",
  );
  const sheets = screen.getAllByRole("article");
  expect(sheets).toHaveLength(3);
  for (const sheet of sheets) {
    const card = within(sheet);
    expect(
      card.getByRole("heading", { level: 3 }).textContent?.trim().split(/\s+/),
    ).toHaveLength(6);
    expect(card.getAllByText(/^(현재 \(0년\)|[1-5]년)$/)).toHaveLength(6);
    expect(card.getAllByText("일", { exact: true })).toHaveLength(6);
    expect(card.getAllByText("개인 생활", { exact: true })).toHaveLength(6);
    expect(card.getByRole("heading", { name: "탐색 질문" })).toBeVisible();
    expect(
      card.getByRole("link", { name: /플랜 예시 열기/ }).getAttribute("href"),
    ).toMatch(/^\/examples\/[a-z]+$/);
  }
  expect(within(sheets[2]).getByRole("meter", { name: "자신감" })).toHaveValue(
    0,
  );
  expect(screen.getByText("미평가")).toBeVisible();
});
