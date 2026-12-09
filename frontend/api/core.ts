import { ApiError } from "@/lib/api-error";

export type User = { id: string; name: string; email: string };
export type Category = "work" | "creative" | "relation" | "rest";
export type Piece = {
  id: string;
  title: string;
  description: string;
  category: Category;
  start: number;
  duration: number;
};
export type ScoreKey = "resources" | "appeal" | "confidence" | "coherence";
export type InkPoint = { x: number; y: number; pressure: number };
export type InkStroke = InkPoint[];
export type DraftErase = { block: string; path: InkStroke };
export type StrokeAnchor = { block: string; top: number };
export type PlanInk = {
  strokes: InkStroke[];
  erased_draft: DraftErase[];
  anchors?: (StrokeAnchor | null)[];
};
export type Plan = {
  template_version?: 1;
  kind: string;
  title: string;
  description: string;
  scores: Partial<Record<ScoreKey, number>>;
  pieces: Piece[];
  questions?: string[];
  ink?: PlanInk | null;
};
export type Planner = {
  reflection?: Partial<Reflection>;
  id: string;
  name: string;
  created_at: string;
  is_favorite: boolean;
  plans: Plan[];
};
export type Reflection = { scene: string; experiment: string };
export type Job = {
  id: string;
  status: "pending" | "running" | "failed" | "completed";
  planner_id: string | null;
  error: string | null;
};
export type Answer = { question: string; answer: string; recording_id: string };

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    ...(body === undefined
      ? {}
      : body instanceof FormData
        ? { body }
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      typeof data?.detail === "string"
        ? data.detail
        : "처리하지 못했습니다. 다시 시도해주세요.",
      data?.code ?? data?.detail?.code,
    );
  }
  return response.json();
}
