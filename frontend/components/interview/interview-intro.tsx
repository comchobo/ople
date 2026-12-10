import { Headphones, Mic, Play } from "lucide-react";
import { VoiceButton } from "./voice-controls";

export function InterviewIntro({ start }: { start: () => void }) {
  return (
    <>
      <h2 className="plan-title">시작하기 전에</h2>
      <p className="mt-2 text-muted-ink">
        소리를 켜고 재생 버튼을 누르면 첫 질문이 시작돼요.
      </p>
      <div className="my-6 divide-y divide-rule border-y border-rule">
        <div className="flex gap-4 py-4">
          <Headphones
            aria-hidden="true"
            className="mt-1 size-5 shrink-0 text-primary"
          />
          <div>
            <strong>질문 듣기</strong>
            <p className="mt-1 text-muted-ink">
              한 번에 한 질문씩 들어요. 잠시 멈추거나 다시 들을 수 있어요.
            </p>
          </div>
        </div>
        <div className="flex gap-4 py-4">
          <Mic
            aria-hidden="true"
            className="mt-1 size-5 shrink-0 text-primary"
          />
          <div>
            <strong>목소리로 답하기</strong>
            <p className="mt-1 text-muted-ink">
              답변 하나에 최대 3분을 쓸 수 있어요. 녹음을 시작할 때 마이크
              사용을 허용해 주세요.
            </p>
          </div>
        </div>
      </div>
      <VoiceButton primary icon={Play} label="인터뷰 시작" onClick={start} />
    </>
  );
}
