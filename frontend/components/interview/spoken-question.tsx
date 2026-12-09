import { Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export function SpokenQuestion({
  question,
  recording = false,
}: {
  question: string;
  recording?: boolean;
}) {
  const [error, setError] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const speak = useCallback(() => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setError(true);
      return;
    }
    const speech = new SpeechSynthesisUtterance(question);
    speech.lang = "ko-KR";
    current.current = speech;
    setError(false);
    speech.onerror = ({ error }) => {
      if (
        current.current === speech &&
        error !== "canceled" &&
        error !== "interrupted"
      )
        setError(true);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
  }, [question]);
  useEffect(() => {
    // Defer until the active question is painted and discard strict-mode replays.
    const timer = window.setTimeout(speak, 0);
    return () => {
      window.clearTimeout(timer);
      if (current.current) {
        current.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [speak]);
  return (
    <section className="sheet grid content-center gap-4 p-6 sm:p-8">
      <h1 className="page-title">{question}</h1>
      <button
        className="control justify-self-start"
        type="button"
        disabled={recording}
        onClick={speak}
      >
        <Volume2 size={18} aria-hidden="true" /> 질문 듣기
      </button>
      {error && (
        <p role="status" className="text-sm text-muted-ink">
          음성을 재생하지 못했어요. 질문 듣기를 다시 누르거나 화면의 질문을 읽어
          주세요.
        </p>
      )}
    </section>
  );
}
