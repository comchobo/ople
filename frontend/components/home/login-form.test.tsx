import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AuthProvider } from "@/hooks/auth/use-auth";
import { LoginForm } from "./login-form";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

it("인터뷰 진입 의도를 가입 인증 후에도 유지하고 명시적으로 로그인한 뒤 이동한다", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (path) => {
    switch (path) {
      case "/api/auth/me":
        return new Response("{}", { status: 401 });
      case "/api/auth/signup":
      case "/api/auth/verify":
        return Response.json({ ok: true });
      case "/api/auth/login":
        return Response.json({
          id: "user",
          name: "사용자",
          email: "hello@example.com",
        });
      default:
        throw new Error(`Unexpected request: ${path}`);
    }
  });
  const user = userEvent.setup();
  render(
    <AuthProvider>
      <LoginForm intent="interview" googleFailed={false} />
    </AuthProvider>,
  );
  expect(
    await screen.findByRole("link", { name: "Google로 로그인" }),
  ).toHaveAttribute("href", "/api/auth/google?intent=interview");
  await user.click(screen.getByRole("button", { name: "이메일로 회원가입" }));
  await user.type(screen.getByLabelText("이메일"), "hello@example.com");
  await user.type(screen.getByLabelText("비밀번호"), "password123");
  await user.click(screen.getByRole("button", { name: "인증 코드 받기" }));
  await user.type(await screen.findByLabelText("인증 코드"), "123456");
  expect(screen.getByRole("button", { name: /코드 다시 받기/ })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "이메일 인증하기" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "가입이 완료됐어요",
  );
  expect(router.replace).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("비밀번호"), "password123");
  await user.click(screen.getByRole("button", { name: "이메일로 로그인" }));
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/planners/new"),
  );
});
