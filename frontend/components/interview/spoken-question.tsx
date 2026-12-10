"use client";

import { Headphones, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { VoiceButton, VoiceStatus } from "./voice-controls";

export function SpokenQuestion({
  src,
  onEnd,
  interrupted = false,
}: {
  src: string;
  onEnd: () => void;
  interrupted?: boolean;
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
  useEffect(() => {
    if (interrupted) audio.current?.pause();
  }, [interrupted]);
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
      <VoiceStatus
        icon={Headphones}
        title={
          state === "playing"
            ? "질문을 듣고 있어요"
            : state === "paused"
              ? "재생 대기"
              : state === "failed"
                ? "질문을 재생하지 못했어요"
                : "질문 음성 준비 중"
        }
        hint={
          state === "failed"
            ? "연결 상태를 확인한 뒤 다시 재생해 주세요."
            : state === "paused"
              ? "재생 버튼을 누르면 질문을 들을 수 있어요."
              : "재생이 끝나면 답변을 녹음할 수 있어요."
        }
      />
      <div className="voice-dock">
        <VoiceButton
          label={label}
          primary={state !== "playing"}
          icon={
            state === "playing" ? Pause : state === "failed" ? RotateCcw : Play
          }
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
        />
      </div>
    </>
  );
}
