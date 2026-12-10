"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function SpokenQuestion({
  src,
  onEnd,
}: {
  src: string;
  onEnd: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<
    "loading" | "playing" | "paused" | "failed"
  >("loading");
  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    let active = true;
    player.play().catch((err: Error) => {
      if (active)
        setState(err.name === "NotAllowedError" ? "paused" : "failed");
    });
    return () => {
      active = false;
      player.pause();
    };
  }, []);
  const label =
    state === "playing"
      ? "질문 일시정지"
      : state === "failed"
        ? "질문 재생 다시 시도"
        : "질문 재생";
  return (
    <>
      {/* biome-ignore lint/a11y/useMediaCaption: Interview questions are intentionally voice-only. */}
      <audio
        ref={audio}
        src={src}
        onPlaying={() => setState("playing")}
        onPause={() => setState("paused")}
        onError={() => setState("failed")}
        onEnded={onEnd}
      />
      <p
        role="status"
        className={state === "failed" ? "notice-error" : undefined}
      >
        {state === "playing"
          ? "질문 듣는 중"
          : state === "paused"
            ? "재생 대기"
            : state === "failed"
              ? "질문 음성을 불러오지 못했어요. 다시 재생해 주세요."
              : "질문 음성 준비 중"}
      </p>
      <div className="voice-dock">
        <button
          type="button"
          className="voice-key"
          aria-label={label}
          title={label}
          disabled={state === "loading"}
          onClick={() => {
            const player = audio.current;
            if (!player) return;
            if (state === "playing") player.pause();
            else {
              if (state === "failed") player.load();
              void player.play().catch(() => setState("failed"));
            }
          }}
        >
          {state === "playing" ? (
            <Pause />
          ) : state === "failed" ? (
            <RotateCcw />
          ) : (
            <Play />
          )}
        </button>
      </div>
    </>
  );
}
