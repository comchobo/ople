import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AuthProvider } from "@/hooks/auth/use-auth";
import { HomeScreen } from "./home-screen";

const routing = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routing }));

const account = { id: "u", name: "사용자", email: "hello@example.com" };
const json = (value: unknown) => new Response(JSON.stringify(value));

beforeEach(() => {
  routing.push.mockReset();
  routing.replace.mockReset();
});

function renderHome() {
  return render(
    <AuthProvider>
      <HomeScreen />
    </AuthProvider>,
  );
}

function pendingAuth() {
  let resolve: (response: Response) => void = () => {};
  vi.spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  return (response: Response) => resolve(response);
}

it("인증 확인 전에도 세 예시의 워크시트를 열 수 있다", async () => {
  pendingAuth();
  renderHome();
  expect(screen.getByRole("heading", { name: /앞으로의 5년/ })).toBeVisible();
  expect(screen.queryByText("불러오는 중…")).not.toBeInTheDocument();
  const plans = screen.getAllByRole("button", { name: /번째 플랜/ });
  expect(plans).toHaveLength(3);
  for (const plan of plans) {
    await userEvent.click(plan);
    expect(plan).toHaveAttribute("aria-pressed", "true");
    const card = within(screen.getByRole("article"));
    expect(
      card.getByRole("heading", { level: 3 }).textContent.trim().split(/\s+/),
    ).toHaveLength(6);
    expect(card.getByText("0년 · 지금", { exact: true })).toBeVisible();
    expect(card.getByText("5년", { exact: true })).toBeVisible();
    expect(card.getByRole("heading", { name: "탐색 질문" })).toBeVisible();
    expect(card.getByRole("heading", { name: "자기평가" })).toBeVisible();
  }
});

it("인증 확인 중 시작해도 확인된 사용자는 인터뷰로 이동한다", async () => {
  const resolve = pendingAuth();
  const login = vi.fn();
  window.addEventListener("ople:login", login);
  const user = userEvent.setup();
  renderHome();
  await user.click(screen.getByRole("button", { name: "인터뷰 시작" }));
  await act(async () => resolve(json(account)));
  await waitFor(() =>
    expect(routing.push).toHaveBeenCalledWith("/planners/new"),
  );
  expect(login).not.toHaveBeenCalled();
  window.removeEventListener("ople:login", login);
});

it("인증 확인 중 시작해도 확인된 비로그인 사용자의 로그인 창을 연다", async () => {
  const resolve = pendingAuth();
  const login = vi.fn();
  window.addEventListener("ople:login", login);
  const user = userEvent.setup();
  renderHome();
  await user.click(screen.getByRole("button", { name: "인터뷰 시작" }));
  expect(login).not.toHaveBeenCalled();
  await act(async () => resolve(new Response("{}", { status: 401 })));
  await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
  expect(routing.push).not.toHaveBeenCalled();
  window.removeEventListener("ople:login", login);
});
