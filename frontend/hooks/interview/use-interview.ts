"use client";

import { useEffect, useRef, useState } from "react";
import type { Answer, Job } from "@/api/core";
import { getQuestion, uploadRecording } from "@/api/interview";
import { setInterviewActive } from "@/hooks/use-app-navigation";

export function useInterview(generated: (job: Job) => void) {
  const [interviewId] = useState(() => crypto.randomUUID());
  const [jobId] = useState(() => crypto.randomUUID());
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<"prepare" | "interview" | "generating">(
    "prepare",
  );
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    setInterviewActive(phase === "interview" && !submitted);
    return () => setInterviewActive(false);
  }, [phase, submitted]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function advance(values: Answer[]) {
    setBusy(true);
    setError("");
    try {
      const result = await getQuestion(interviewId, values);
      if (mounted.current) {
        setQuestion(result.question);
        setPhase("interview");
      }
    } catch (cause) {
      if (mounted.current) setError((cause as Error).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function submit(blob: Blob, duration: number) {
    setBusy(true);
    setError("");
    try {
      const result = await uploadRecording(
        interviewId,
        answers.length,
        blob,
        duration,
        question,
        answers.length === 9
          ? {
              jobId,
              previousRecordingIds: answers.map(
                (answer) => answer.recording_id,
              ),
            }
          : undefined,
      );
      if (!mounted.current) return;
      if (answers.length === 9) {
        if (!result.job)
          throw new Error(
            "플래너 생성 요청을 확인하지 못했어요. 다시 제출해 주세요.",
          );
        setSubmitted(true);
        setPhase("generating");
        generated(result.job);
        return;
      }
      const values = [
        ...answers,
        { question, answer: result.text, recording_id: result.recording_id },
      ];
      setAnswers(values);
      setQuestion("");
      await advance(values);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return {
    interviewId,
    answers,
    question,
    phase,
    busy,
    submitted,
    error,
    submit,
    start: () => advance([]),
    retry: () => advance(answers),
  };
}
