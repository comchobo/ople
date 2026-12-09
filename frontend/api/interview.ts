import { type Answer, api, type Job } from "./core";

export function getQuestion(interviewId: string, answers: Answer[]) {
  return api<{ question: string }>("/interview/question", {
    interview_id: interviewId,
    answers,
  });
}

export function getSummary(interviewId: string, answers: Answer[]) {
  return api<{ summary: string }>("/interview/summary", {
    interview_id: interviewId,
    answers,
  });
}

export function uploadRecording(
  interviewId: string,
  questionIndex: number,
  audio: Blob,
  duration: number,
  question: string,
  finish?: { jobId: string; previousRecordingIds: string[] },
) {
  const form = new FormData();
  form.set("audio", audio, "recording");
  form.set("duration", String(duration));
  form.set("interview_id", interviewId);
  form.set("question_index", String(questionIndex));
  form.set("question", question);
  if (finish) {
    form.set("job_id", finish.jobId);
    for (const id of finish.previousRecordingIds)
      form.append("previous_recording_ids", id);
  }
  return api<{ recording_id: string; text: string; job?: Job }>(
    "/interview/recording",
    form,
  );
}
