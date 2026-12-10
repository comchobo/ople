import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SpokenQuestion } from "./spoken-question";

it("자동 재생이 막히면 수동으로 재생하고 끝난 뒤 녹음 단계로 이동한다", async () => {
  const play = vi
    .spyOn(HTMLMediaElement.prototype, "play")
    .mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"))
    .mockResolvedValue();
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, "pause")
    .mockImplementation(() => {});
  const end = vi.fn();
  const { container, unmount } = render(
    <SpokenQuestion src="/api/interview/i/questions/0/audio" onEnd={end} />,
  );
  await screen.findByText("재생 대기");
  fireEvent.click(screen.getByRole("button", { name: "질문 재생" }));
  expect(play).toHaveBeenCalledTimes(2);
  const player = container.querySelector("audio");
  if (!player) throw new Error("missing audio");
  fireEvent.playing(player);
  fireEvent.click(screen.getByRole("button", { name: "질문 일시정지" }));
  expect(pause).toHaveBeenCalledOnce();
  expect(end).not.toHaveBeenCalled();
  fireEvent.ended(player);
  expect(end).toHaveBeenCalledOnce();
  unmount();
  expect(pause).toHaveBeenCalledTimes(2);
});
