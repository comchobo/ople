import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import type { Planner } from "@/api/core";
import { savePlanner } from "@/api/planners";
import { HomeScreen } from "@/components/home/home-screen";
import { InterviewScreen } from "@/components/interview/interview-screen";
import { SiteHeader } from "@/components/navigation/site-header";
import { AuthProvider } from "@/hooks/auth/use-auth";
import * as worksheet from "@/hooks/planner/worksheet-paper";
import { PlannerBoardScreen } from "./planner-board-screen";
import { PlannersScreen } from "./planners-screen";

const routing = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => routing,
}));

function Application({ initialPath = "/planners" }: { initialPath?: string }) {
  const [path, setPath] = useState(initialPath);
  routing.push.mockImplementation(setPath);
  routing.replace.mockImplementation(setPath);
  return (
    <AuthProvider>
      <div id="app">
        <SiteHeader />
        {path === "/planners" ? (
          <PlannersScreen />
        ) : path === "/" ? (
          <HomeScreen />
        ) : path === "/planners/new" ? (
          <InterviewScreen />
        ) : (
          <PlannerBoardScreen key={path} plannerId={path.split("/")[2]} />
        )}
      </div>
    </AuthProvider>
  );
}

function sample(): Planner {
  return {
    id: "p",
    name: "나의 계획",
    created_at: "2026-11-17T00:00:00Z",
    is_favorite: false,
    plans: [
      "현재 방향을 발전시키는 계획",
      "다른 방향을 탐색하는 계획",
      "원하는 삶에서 출발하는 계획",
    ].map((kind) => ({
      kind,
      title: "이전 제목",
      description: "설명",
      scores: {},
      pieces: [],
    })),
  };
}
const json = (value: unknown) => new Response(JSON.stringify(value));

it("이전 저장 완료 후 목록을 갱신해 이름 변경이 최신 편집을 보존한다", async () => {
  vi.spyOn(worksheet, "loadPaperFonts").mockResolvedValue(undefined);
  vi.spyOn(worksheet, "paintPaper").mockReturnValue({
    height: 520,
    describe: () => "",
    ink: {
      layout: 3,
      strokes: [],
      timelineTop: 140,
      timelineBottom: 360,
      questionRules: [410, 450, 490],
    },
  });
  let stored = sample();
  let completeSave: (() => void) | undefined;
  const writes: Planner[] = [];
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (path, options) => {
      if (path === "/api/auth/me")
        return json({ id: "u", email: "hello@example.com", name: "사용자" });
      if (path === "/api/generations") return json([]);
      if (options?.method === "PUT" || options?.method === "PATCH") {
        const body = JSON.parse(String(options.body));
        writes.push(body);
        if (writes.length === 1)
          await new Promise<void>((resolve) => {
            completeSave = resolve;
          });
        if (body.edits) {
          const plans = [...stored.plans];
          for (const edit of body.edits) plans[edit.index] = edit.value;
          stored = { ...stored, plans };
        } else stored = { ...stored, ...body };
        return json(stored);
      }
      return json([structuredClone(stored)]);
    });
  const user = userEvent.setup();
  render(<Application />);
  await user.click(await screen.findByRole("button", { name: "나의 계획" }));
  await user.click(await screen.findByRole("button", { name: "플랜 편집" }));
  const canvas = screen.getByLabelText("이전 제목 편집 캔버스");
  Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 800,
  } as DOMRect);
  const pen = {
    pointerId: 1,
    pointerType: "pen",
    button: 0,
    clientX: 96,
    clientY: 400,
    pressure: 0.5,
  };
  fireEvent.pointerDown(canvas, pen);
  fireEvent.pointerUp(canvas, pen);
  await waitFor(() => expect(completeSave).toBeDefined());
  const readsBefore = fetcher.mock.calls.filter(
    ([path]) => path === "/api/planners",
  ).length;
  await user.click(screen.getAllByRole("button", { name: "내 플래너" })[0]);
  expect(
    fetcher.mock.calls.filter(([path]) => path === "/api/planners"),
  ).toHaveLength(readsBefore);
  await act(async () => {
    completeSave?.();
  });
  await waitFor(() =>
    expect(
      fetcher.mock.calls.filter(([path]) => path === "/api/planners").length,
    ).toBeGreaterThan(readsBefore),
  );
  await user.click(screen.getByRole("button", { name: "이름 변경" }));
  await user.clear(screen.getByLabelText("이름"));
  await user.type(screen.getByLabelText("이름"), "새 이름");
  await user.click(screen.getByRole("button", { name: "변경" }));
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toEqual({ name: "새 이름" });
  expect(stored.plans[0].ink?.strokes).toEqual([
    [{ x: 96, y: 400, pressure: 0.5 }],
  ]);
  expect(
    screen.queryByText(/저장 중|저장됨|저장 실패/),
  ).not.toBeInTheDocument();
});

it("비로그인 사용자는 홈으로 이동하고 로그인 창을 연다", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { status: 401 }));
  render(<Application />);
  expect(await screen.findByRole("dialog", { name: "로그인" })).toBeVisible();
  expect(
    await screen.findByRole("heading", { name: /앞으로의 5년/ }),
  ).toBeVisible();
  expect(fetcher.mock.calls.map(([path]) => path)).toEqual(["/api/auth/me"]);
});

it("홈에서 시작하면 인증된 사용자는 인터뷰로 이동한다", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (path) =>
    json(
      path === "/api/auth/me"
        ? { id: "u", email: "hello@example.com", name: "사용자" }
        : [],
    ),
  );
  const user = userEvent.setup();
  render(<Application initialPath="/" />);
  await user.click(await screen.findByRole("button", { name: "인터뷰 시작" }));
  expect(
    await screen.findByRole("heading", {
      name: "시작하기 전에",
      level: 2,
    }),
  ).toBeVisible();
});

it("새 인터뷰 화면은 목록 조회 없이 준비 화면을 표시한다", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      json({ id: "u", email: "hello@example.com", name: "사용자" }),
    );
  render(<Application initialPath="/planners/new" />);
  expect(
    await screen.findByRole("button", { name: "인터뷰 시작" }),
  ).toBeEnabled();
  expect(fetcher.mock.calls.map(([path]) => path)).toEqual(["/api/auth/me"]);
});

it.each(["/", "/planners/new"])(
  "%s에서 시작한 방문자는 이메일 로그인 후 인터뷰 준비 화면으로 이동한다",
  async (initialPath) => {
    const account = { id: "u", email: "hello@example.com", name: "사용자" };
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (path) =>
        path === "/api/auth/login"
          ? json(account)
          : new Response("{}", { status: 401 }),
      );
    const user = userEvent.setup();
    render(<Application initialPath={initialPath} />);
    if (initialPath === "/")
      await user.click(screen.getByRole("button", { name: "인터뷰 시작" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "로그인" }),
    );
    await user.type(dialog.getByLabelText("이메일"), account.email);
    await user.type(dialog.getByLabelText("비밀번호"), "example-password");
    await user.click(dialog.getByRole("button", { name: "로그인" }));
    expect(
      await screen.findByRole("heading", {
        name: "시작하기 전에",
        level: 2,
      }),
    ).toBeVisible();
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      "/api/auth/me",
      "/api/auth/login",
    ]);
  },
);

it("존재하지 않는 플래너는 목록으로 돌려보낸다", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (path) =>
    json(
      path === "/api/auth/me"
        ? { id: "u", email: "hello@example.com", name: "사용자" }
        : [],
    ),
  );
  render(<Application initialPath="/planners/missing" />);
  expect(
    await screen.findByRole("heading", { name: "내 플래너" }),
  ).toBeVisible();
  expect(screen.getByText("아직 플래너가 없어요")).toBeVisible();
});

it("실패한 생성 작업을 같은 작업 ID로 재시도하고 완성된 플래너를 연다", async () => {
  let complete = false;
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (path) => {
      if (path === "/api/auth/me")
        return json({ id: "u", email: "hello@example.com", name: "사용자" });
      if (path === "/api/planners") return json(complete ? [sample()] : []);
      if (path === "/api/generations/job/run") {
        complete = true;
        return json({
          id: "job",
          status: "completed",
          planner_id: "p",
          error: null,
        });
      }
      return json([
        {
          id: "job",
          status: complete ? "completed" : "failed",
          planner_id: complete ? "p" : null,
          error: "생성 실패",
        },
      ]);
    });
  const user = userEvent.setup();
  render(<Application />);
  await user.click(await screen.findByRole("button", { name: "다시 시도" }));
  expect(
    await screen.findByRole("heading", { name: "나의 계획" }),
  ).toBeVisible();
  expect(fetcher).toHaveBeenCalledWith(
    "/api/generations/job/run",
    expect.objectContaining({ method: "POST" }),
  );
});

it("별은 즉시 바뀌고 불확실한 저장은 같은 값으로 다시 시도한다", async () => {
  let finish!: (response: Response) => void;
  let fail!: (error: Error) => void;
  const writes: unknown[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (path, options) => {
    if (path === "/api/auth/me") return json({ id: "u", name: "사용자" });
    if (path === "/api/generations") return json([]);
    if (path === "/api/planners")
      return json([{ ...sample(), is_favorite: false }]);
    if (path === "/api/planners/p/favorite" && options?.method === "PUT") {
      writes.push(JSON.parse(String(options.body)));
      return new Promise<Response>((resolve, reject) => {
        fail = reject;
        finish = resolve;
      });
    }
    throw Error(String(path));
  });
  const user = userEvent.setup();
  render(<Application />);
  const button = await screen.findByRole("button", {
    name: "나의 계획 즐겨찾기",
    pressed: false,
  });
  button.focus();
  await user.keyboard("{Enter}");
  expect(button).toBeDisabled();
  expect(screen.queryByText("저장 중…")).toBeNull();
  expect(button).toHaveAttribute("aria-pressed", "true");
  await user.click(button);
  expect(writes).toEqual([{ is_favorite: true }]);
  await act(async () => fail(new TypeError("Failed to fetch")));
  expect(writes).toEqual([{ is_favorite: true }, { is_favorite: true }]);
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () =>
    finish(
      new Response(JSON.stringify({ detail: "favorite_not_saved" }), {
        status: 500,
      }),
    ),
  );
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "즐겨찾기 저장 여부를 확인할 수 없어요.",
  );
  await user.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(writes).toEqual(Array(3).fill({ is_favorite: true }));
  await act(async () => finish(json({ is_favorite: true })));
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(button);
  expect(screen.queryByText("저장 중…")).toBeNull();
  expect(button).toHaveAttribute("aria-pressed", "false");
  await act(async () => finish(json({ is_favorite: false })));
  expect(button).toHaveAttribute("aria-pressed", "false");
  expect(writes.at(-1)).toEqual({ is_favorite: false });
});

it.each([false, true])(
  "즐겨찾기 값이 %s일 때 DB 거부를 토스트로 표시한다",
  async (initial) => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (path) => {
      if (path === "/api/auth/me") return json({ id: "u", name: "사용자" });
      if (path === "/api/generations") return json([]);
      if (path === "/api/planners")
        return json([{ ...sample(), is_favorite: initial }]);
      return new Response(JSON.stringify({ detail: "favorite_not_saved" }), {
        status: 500,
      });
    });
    render(<Application />);
    const button = await screen.findByRole("button", {
      name: "나의 계획 즐겨찾기",
    });
    vi.useFakeTimers();
    try {
      await act(async () => button.click());
      expect(screen.getByRole("alert")).toHaveTextContent(
        "즐겨찾기를 저장하지 못했어요.",
      );
      expect(button).toHaveAttribute("aria-pressed", String(initial));
      expect(button).toBeEnabled();
      act(() => vi.advanceTimersByTime(3000));
      await act(async () => button.click());
      act(() => vi.advanceTimersByTime(3999));
      expect(screen.getByRole("alert")).toBeVisible();
      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  },
);

function mockPlannerList(
  source: Planner,
  duplicate: (options: RequestInit) => Promise<Response>,
  save?: () => Promise<Response>,
) {
  const rows = [source];
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (path, options) => {
      if (path === "/api/auth/me") return json({ id: "u", name: "사용자" });
      if (path === "/api/generations") return json([]);
      if (path === "/api/planners" && options?.method === "GET")
        return json(rows);
      if (path === "/api/planners/p/duplicate" && options?.method === "POST")
        return duplicate(options);
      if (path === "/api/planners/p" && options?.method === "PUT" && save)
        return save();
      throw Error(String(path));
    });
  return { rows, fetcher };
}

it("자동저장과 복제가 끝날 때까지 창을 잠그고 서버의 사본을 목록에 표시한다", async () => {
  const saving = Promise.withResolvers<Response>();
  const copying = Promise.withResolvers<Response>();
  const post = vi.fn(() => copying.promise);
  const { rows, fetcher } = mockPlannerList(
    sample(),
    post,
    () => saving.promise,
  );
  const user = userEvent.setup();
  render(<Application />);
  await screen.findByRole("button", { name: "복제" });
  void savePlanner(sample(), "u");
  await user.click(screen.getByRole("button", { name: "복제" }));
  const dialog = screen.getByRole("dialog", { name: "플래너 복제" });
  const field = within(dialog).getByRole("textbox", { name: "사본 이름" });
  expect(field).toHaveAccessibleDescription(/나의 계획\(사본\)/);
  await user.click(within(dialog).getByRole("button", { name: "확인" }));
  expect(field).toBeDisabled();
  for (const button of within(dialog).getAllByRole("button"))
    expect(button).toBeDisabled();
  await user.keyboard("{Escape}");
  fireEvent.click(dialog);
  expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(
    false,
  );
  expect(dialog).toBeVisible();
  expect(post).not.toHaveBeenCalled();
  await act(async () => saving.resolve(json(sample())));
  expect(post).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ body: '{"name":null}' }),
  );
  expect(field).toBeDisabled();
  const copy = { ...sample(), id: "copy", name: "나의 계획 수정(사본)" };
  rows.push(copy);
  await act(async () =>
    copying.resolve(new Response(JSON.stringify(copy), { status: 201 })),
  );
  expect(dialog).not.toBeInTheDocument();
  expect(await screen.findByRole("button", { name: copy.name })).toBeVisible();
  expect(
    fetcher.mock.calls.filter(([path]) => path === "/api/planners"),
  ).toHaveLength(2);
});

it("이미 실패한 자동저장은 복제 POST를 막고 입력값을 보존한다", async () => {
  const post = vi.fn(async () => json(sample()));
  const { fetcher } = mockPlannerList(
    sample(),
    post,
    async () => new Response("{}", { status: 500 }),
  );
  const user = userEvent.setup();
  render(<Application />);
  await screen.findByRole("button", { name: "복제" });
  await savePlanner(sample(), "u");
  await user.click(screen.getByRole("button", { name: "복제" }));
  await user.type(screen.getByLabelText("사본 이름"), "내 사본");
  await user.click(screen.getByRole("button", { name: "확인" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "자동저장에 실패해 복제를 중단했어요.",
  );
  expect(screen.getByLabelText("사본 이름")).toHaveValue("내 사본");
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "취소" }));
  // A successful subsequent edit restores the ability to duplicate this planner.
  fetcher.mockImplementationOnce(async () => json(sample()));
  await savePlanner(sample(), "u");
  await user.click(screen.getByRole("button", { name: "복제" }));
  await user.click(screen.getByRole("button", { name: "확인" }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
});

it.each(["네트워크 단절", "커밋 결과 불확실"])(
  "%s 시 목록을 재조회하고 입력을 유지하며 복제 요청은 한 번만 보낸다",
  async (failure) => {
    const source = sample();
    const copy = { ...source, id: "server-id", name: "여행" };
    const post = vi.fn(async () => {
      rows.push(copy);
      if (failure === "네트워크 단절") throw new TypeError("offline");
      return new Response(
        JSON.stringify({ code: "PLANNER_DUPLICATE_OUTCOME_UNKNOWN" }),
        { status: 500 },
      );
    });
    const { rows, fetcher } = mockPlannerList(source, post);
    const user = userEvent.setup();
    render(<Application />);
    await user.click(await screen.findByRole("button", { name: "복제" }));
    await user.type(screen.getByLabelText("사본 이름"), "  여행  ");
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "복제 결과를 확인하려면 플래너 목록을 확인해 주세요.",
    );
    expect(screen.getByLabelText("사본 이름")).toHaveValue("  여행  ");
    expect(
      fetcher.mock.calls.filter(([path]) => path === "/api/planners"),
    ).toHaveLength(2);
    expect(post).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ body: '{"name":"여행"}' }),
    );
    await user.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByRole("button", { name: "여행" })).toBeVisible();
  },
);

it.each([
  [401, "로그인 후 플래너를 복제해 주세요."],
  [404, "원본 플래너를 찾을 수 없어요."],
  [422, "플래너 이름을 확인해 주세요."],
  [500, "플래너 사본을 저장하지 못했어요."],
] as const)(
  "HTTP %i이면 이름과 창을 유지하고 원인을 표시한다",
  async (status, message) => {
    const source = { ...sample(), name: "🙂".repeat(100) };
    const { fetcher } = mockPlannerList(
      source,
      async () =>
        new Response(
          JSON.stringify(
            status === 500 ? { code: "PLANNER_DUPLICATE_FAILED" } : {},
          ),
          { status },
        ),
    );
    const user = userEvent.setup();
    render(<Application />);
    await user.click(await screen.findByRole("button", { name: "복제" }));
    const field = screen.getByLabelText("사본 이름");
    expect(field).toHaveAccessibleDescription(
      `비워 두면 ‘${"🙂".repeat(96)}(사본)’으로 저장해요.`,
    );
    const input = `  ${"🙂".repeat(100)}  `;
    fireEvent.change(field, { target: { value: `${input}X` } });
    expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
    fireEvent.change(field, { target: { value: input } });
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(field).toHaveValue(input);
    expect(field).toBeEnabled();
    expect(
      fetcher.mock.calls.filter(([path]) => path === "/api/planners"),
    ).toHaveLength(1);
  },
);
