import { expect, it, vi } from "vitest";
import type { Planner } from "./core";
import {
  deletePlanner,
  duplicatePlanner,
  flushSaves,
  listPlanners,
  savePlanner,
  waitForPlannerSaves,
} from "./planners";

const planner: Planner = {
  id: "p",
  name: "처음",
  created_at: "2026-11-19",
  is_favorite: false,
  plans: [],
};

it("같은 플래너 저장을 순서대로 실행하고 호출 시점의 값을 보존한다", async () => {
  let finish!: (response: Response) => void;
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValue(new Response("{}"));
  const first = savePlanner(planner);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  const edited = { ...planner, name: "최신" };
  const second = savePlanner(edited);
  edited.name = "나중에 변경";
  let flushed = false;
  const flushing = flushSaves().then(() => {
    flushed = true;
  });
  await Promise.resolve();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(flushed).toBe(false);
  finish(new Response("{}"));
  await Promise.all([first, second, flushing]);
  expect(
    fetcher.mock.calls.map(
      ([, request]) => JSON.parse(String(request?.body)).name,
    ),
  ).toEqual(["처음", "최신"]);
});

it("실패한 저장 뒤의 편집도 저장하고 서로 다른 플래너는 병렬로 처리한다", async () => {
  let fail!: (reason: Error) => void;
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(
      () =>
        new Promise<Response>((_, reject) => {
          fail = reject;
        }),
    )
    .mockImplementation(async () => new Response("{}"));
  void savePlanner(planner);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  void savePlanner({ ...planner, name: "재편집" });
  await savePlanner({ ...planner, id: "other" });
  expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
    "/api/planners/p",
    "/api/planners/other",
  ]);
  fail(new Error("offline"));
  await flushSaves();
  expect(fetcher).toHaveBeenLastCalledWith(
    "/api/planners/p",
    expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ name: "재편집", plans: [] }),
    }),
  );
});

it("플래너 목록 조회와 삭제에 올바른 HTTP 메서드를 사용한다", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(JSON.stringify([planner])))
    .mockResolvedValueOnce(new Response("{}"));
  expect(await listPlanners()).toEqual([planner]);
  expect(fetcher).toHaveBeenLastCalledWith(
    "/api/planners",
    expect.objectContaining({ method: "GET" }),
  );
  await deletePlanner("p");
  expect(fetcher).toHaveBeenLastCalledWith(
    "/api/planners/p",
    expect.objectContaining({ method: "DELETE" }),
  );
});

it.each([
  [undefined, null],
  [null, null],
  ["   ", null],
  ["  주말  계획  ", "주말  계획"],
])(
  "복제 이름 %j을 정규화하고 서버가 만든 사본을 반환한다",
  async (input, expected) => {
    const copy = { ...planner, id: "copy" };
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(copy), { status: 201 }));
    expect(await duplicatePlanner("p/1", input)).toEqual(copy);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      "/api/planners/p%2F1/duplicate",
      {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: expected }),
      },
    );
  },
);

it("대기 중 한 저장이 실패하면 뒤의 편집이 성공해도 이번 복제는 중단한다", async () => {
  const first = Promise.withResolvers<Response>();
  const last = Promise.withResolvers<Response>();
  vi.spyOn(globalThis, "fetch")
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(last.promise);
  void savePlanner(planner, "u");
  void savePlanner({ ...planner, name: "재편집" }, "u");
  const ready = waitForPlannerSaves("u");
  const settled = vi.fn();
  void ready.then(settled, settled);
  first.reject(new TypeError("offline"));
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(settled).not.toHaveBeenCalled();
  last.resolve(new Response("{}"));
  await expect(ready).rejects.toMatchObject({ code: "PLANNER_SAVE_FAILED" });
  await expect(waitForPlannerSaves("u")).resolves.toBeUndefined();
});

it("이전 저장 실패는 해당 계정에서 같은 플래너를 정상 저장할 때까지 기억한다", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockImplementation(async () => new Response("{}"));
  await savePlanner(planner, "u");
  await savePlanner({ ...planner, id: "other" }, "u");
  await expect(waitForPlannerSaves("u")).rejects.toMatchObject({
    code: "PLANNER_SAVE_FAILED",
  });
  await expect(waitForPlannerSaves("other-user")).resolves.toBeUndefined();
  await savePlanner(planner, "u");
  await expect(waitForPlannerSaves("u")).resolves.toBeUndefined();
});
