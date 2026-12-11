import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Interview } from "./interview";
import { Recorder } from "./recorder";

function setupMicrophone() {
  vi.useFakeTimers();
  const stopTrack = vi.fn(),
    submit = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi
        .fn()
        .mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }),
    },
  });
  let active!: FakeRecorder;
  class FakeRecorder {
    constructor() {
      active = this;
    }
    static isTypeSupported() {
      return true;
    }
    state = "inactive";
    mimeType = "audio/webm";
    audio = "audio";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    start() {
      this.state = "recording";
    }
    pause() {
      this.state = "paused";
    }
    resume() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob([this.audio]) });
      this.onstop?.();
    }
  }
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  return { submit, stopTrack, active: () => active };
}

describe("음성 인터뷰", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("질문 생성 실패 시 같은 인터뷰로 재시도한다", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response('{"detail":"잠시 후 다시 시도"}', { status: 502 }),
      )
      .mockResolvedValueOnce(
        new Response('{"question":"어떤 삶을 원하나요?"}'),
      );
    const user = userEvent.setup();
    render(<Interview exit={vi.fn()} generated={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "인터뷰 시작" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "잠시 후 다시 시도",
    );
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("질문 음성 준비 중")).toBeVisible();
    expect(screen.queryByText("어떤 삶을 원하나요?")).toBeNull();
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual(
      JSON.parse(String(fetcher.mock.calls[1][1]?.body)),
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
  it("마이크 권한 거부를 표시한다", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(
            new DOMException("Permission denied", "NotAllowedError"),
          ),
      },
    });
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
    render(<Recorder submit={vi.fn()} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: "녹음 시작" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "브라우저에서 마이크 사용을 허용",
    );
    vi.unstubAllGlobals();
  });
  it("나가기 확인 중에는 녹음 시간이 흐르지 않고 취소하면 같은 답변을 이어 녹음한다", async () => {
    const { submit } = setupMicrophone();
    const { rerender } = render(<Recorder busy={false} submit={submit} />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "녹음 시작" })),
    );
    act(() => vi.advanceTimersByTime(2000));
    rerender(<Recorder busy={false} submit={submit} interrupted />);
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByRole("timer")).toHaveTextContent("00:02");
    rerender(<Recorder busy={false} submit={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "녹음 계속" }));
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(screen.getByRole("button", { name: "답변 제출" }));
    expect(submit).toHaveBeenCalledWith(expect.any(Blob), 3);
  });
  it("녹음·일시정지·이어 녹음·제출 및 마이크 해제를 처리한다", async () => {
    const { submit, stopTrack } = setupMicrophone();
    const { unmount } = render(<Recorder submit={submit} busy={false} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "녹음 시작" }));
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    fireEvent.click(screen.getByRole("button", { name: "녹음 일시정지" }));
    expect(screen.getByRole("button", { name: "답변 제출" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "녹음 계속" }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByRole("button", { name: "녹음 일시정지" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "답변 제출" }));
    });
    expect(submit).toHaveBeenCalledWith(expect.any(Blob), 3);
    expect(stopTrack).toHaveBeenCalled();
    unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("마지막 30초를 안내하고 녹음마다 제한 팝업을 한 번 열어 기존 경로로 제출한다", async () => {
    const { submit } = setupMicrophone();
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const { rerender } = render(<Recorder submit={submit} busy={false} />);
    const button = (name: string) => screen.getByRole("button", { name });
    const tick = (seconds: number) =>
      act(() => vi.advanceTimersByTime(seconds * 1000));
    const start = async () => {
      await act(async () => {
        fireEvent.click(button("녹음 시작"));
      });
    };
    await start();
    tick(149);
    expect(screen.getByRole("timer")).toHaveTextContent("02:29");
    expect(screen.queryByText(/초 남음/)).toBeNull();
    tick(1);
    expect(screen.getByText("30초 남음")).toBeVisible();
    expect(screen.getByText("녹음 시간이 30초 남았어요.")).toHaveAttribute(
      "role",
      "status",
    );
    tick(17);
    fireEvent.click(button("녹음 일시정지"));
    tick(10);
    expect(screen.getByRole("timer")).toHaveTextContent("02:47");
    expect(screen.getByText("13초 남음")).toBeVisible();
    expect(button("답변 제출")).toBeEnabled();
    fireEvent.click(button("녹음 계속"));
    tick(12);
    expect(screen.getByText("1초 남음")).toBeVisible();
    expect(
      screen.queryByText("녹음 시간이 30초 남았어요."),
    ).not.toBeInTheDocument();
    tick(1);
    let dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "다시 녹음" }));
    expect(dialog).toBeVisible();
    fireEvent.keyDown(dialog, { key: "Escape" });
    rerender(<Recorder submit={submit} busy={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button("다시 녹음")).toHaveFocus();
    expect(button("녹음 계속")).toBeDisabled();
    expect(screen.getByRole("timer")).toHaveTextContent("03:00");
    expect(screen.getByText("3분 제한으로 녹음이 멈췄어요.")).toBeVisible();
    fireEvent.click(button("다시 녹음"));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("timer")).toHaveTextContent("00:00");
    expect(screen.queryByText(/3분 제한으로/)).toBeNull();
    await start();
    tick(180);
    dialog = screen.getByRole("dialog");
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "답변 제출" }));
    expect(submit).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), 180);
    expect(await submit.mock.calls[0][0].text()).toBe("audio");
  });

  it("제한 직후에 용량 초과 데이터가 도착하면 팝업에서 재녹음할 수 있다", async () => {
    const { submit, active } = setupMicrophone();
    render(<Recorder submit={submit} busy={false} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "녹음 시작" }));
    });
    act(() => vi.advanceTimersByTime(180000));
    const dialog = within(screen.getByRole("dialog"));
    const data = new Blob(["audio"]);
    Object.defineProperty(data, "size", { value: 20 * 1024 * 1024 + 1 });
    act(() => active().ondataavailable?.({ data }));
    expect(dialog.getByRole("alert")).toHaveTextContent("20MB를 초과했습니다.");
    expect(dialog.queryByRole("button", { name: "답변 제출" })).toBeNull();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(dialog.getByRole("button", { name: "다시 녹음" }));
    expect(screen.getByRole("button", { name: "녹음 시작" })).toBeEnabled();
    expect(submit).not.toHaveBeenCalled();
  });
  it("3분 답변 제출에 실패하면 같은 질문에 새로 녹음한 답변만 제출한다", async () => {
    const { active } = setupMicrophone();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const question = "어떤 삶을 원하나요?";
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ question }))
      .mockResolvedValueOnce(
        Response.json({ detail: "음성 인식 실패" }, { status: 502 }),
      )
      .mockResolvedValueOnce(
        Response.json({ recording_id: "new", text: "새 답변" }),
      )
      .mockResolvedValueOnce(
        Response.json({ question: "무엇부터 시작할까요?" }),
      );
    const { container } = render(
      <Interview exit={vi.fn()} generated={vi.fn()} />,
    );
    const button = (name: string) => screen.getByRole("button", { name });
    const click = (element: HTMLElement) =>
      act(async () => {
        fireEvent.click(element);
      });

    await click(button("인터뷰 시작"));
    const player = container.querySelector("audio");
    if (!player) throw new Error("첫 질문의 음성 플레이어 누락");
    fireEvent.ended(player);
    await click(button("녹음 시작"));
    active().audio = "first recording";
    act(() => vi.advanceTimersByTime(180_000));
    await click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "답변 제출",
      }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent("음성 인식 실패");
    expect(screen.getByText("질문 01 / 10")).toBeVisible();
    expect(button("녹음 시작")).toBeEnabled();
    await click(button("녹음 시작"));
    expect(screen.getByRole("timer")).toHaveTextContent("00:00");
    expect(confirm).not.toHaveBeenCalled();
    active().audio = "second recording";
    act(() => vi.advanceTimersByTime(2_000));
    await click(button("답변 제출"));

    const uploads = fetcher.mock.calls
      .filter(([url]) => url === "/api/interview/recording")
      .map(([, options]) => options?.body);
    expect(uploads).toHaveLength(2);
    const [first, second] = uploads;
    if (!(first instanceof FormData) || !(second instanceof FormData))
      throw new Error("녹음 제출 데이터 누락");
    expect(first.get("duration")).toBe("180");
    expect(second.get("duration")).toBe("2");
    expect(second.get("interview_id")).toBe(first.get("interview_id"));
    for (const upload of [first, second]) {
      expect(upload.get("question_index")).toBe("0");
      expect(upload.get("question")).toBe(question);
    }
    expect(await (first.get("audio") as File).text()).toBe("first recording");
    expect(await (second.get("audio") as File).text()).toBe("second recording");
    expect(screen.getByText("질문 02 / 10")).toBeVisible();
  });
});
