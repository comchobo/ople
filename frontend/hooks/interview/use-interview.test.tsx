import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { isInterviewActive } from "@/hooks/use-app-navigation";
import { useInterview } from "./use-interview";

it("10개의 답변을 비공개 생성 작업으로 등록하고 실패 시 같은 작업 ID로 재시도한다", async () => {
  let creates = 0;
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (path, options) => {
      if (options?.body instanceof FormData && options.body.get("job_id")) {
        if (++creates === 1)
          return new Response('{"detail":"저장 실패"}', { status: 502 });
        return new Response(
          '{"job":{"id":"j","status":"pending","planner_id":null,"error":null}}',
        );
      }
      return new Response(
        path === "/api/interview/question"
          ? '{"question":"원하는 삶은?"}'
          : '{"text":"답변","recording_id":"r"}',
      );
    });
  const generated = vi.fn();
  const { result, unmount } = renderHook(() => useInterview(generated));
  await act(async () => result.current.start());
  for (let index = 0; index < 9; index++) {
    await act(async () =>
      result.current.submit(new Blob(["audio"], { type: "audio/webm" }), 3),
    );
  }
  const submit = () =>
    result.current.submit(new Blob(["audio"], { type: "audio/webm" }), 3);
  await act(async () => {
    await expect(submit()).rejects.toThrow("저장 실패");
  });
  expect(isInterviewActive()).toBe(true);
  expect(generated).not.toHaveBeenCalled();
  await act(async () => submit());
  expect(generated).toHaveBeenCalledWith(
    expect.objectContaining({ status: "pending" }),
  );
  expect(isInterviewActive()).toBe(false);
  const uploads = fetcher.mock.calls.filter(
    ([path]) => path === "/api/interview/recording",
  );
  const lastUpload = uploads[9][1]?.body;
  const retryUpload = uploads[10][1]?.body;
  if (!(lastUpload instanceof FormData) || !(retryUpload instanceof FormData))
    throw new Error("녹음 폼 누락");
  expect(lastUpload.get("job_id")).toBeTruthy();
  expect(retryUpload.get("job_id")).toBe(lastUpload.get("job_id"));
  expect(lastUpload.getAll("previous_recording_ids")).toHaveLength(9);
  expect(lastUpload.get("question_index")).toBe("9");
  expect(lastUpload.get("question")).toBe("원하는 삶은?");
  unmount();
});
