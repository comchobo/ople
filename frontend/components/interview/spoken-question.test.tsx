import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SpokenQuestion } from "./spoken-question";

afterEach(() => vi.unstubAllGlobals());

it("현재 질문을 한국어로 읽고 다시 듣기와 화면을 떠날 때의 정지를 지원한다", async () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  vi.stubGlobal("speechSynthesis", { speak, cancel });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
  const { rerender, unmount } = render(
    <SpokenQuestion question="지금 어떤 일을 하나요?" />,
  );
  await waitFor(() =>
    expect(speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "지금 어떤 일을 하나요?",
        lang: "ko-KR",
      }),
    ),
  );
  rerender(<SpokenQuestion question="무엇을 바꾸고 싶나요?" />);
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole("button", { name: "질문 듣기" }));
  expect(speak).toHaveBeenCalledTimes(3);
  expect(speak).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: "무엇을 바꾸고 싶나요?" }),
  );
  cancel.mockClear();
  unmount();
  expect(cancel).toHaveBeenCalledOnce();
});
