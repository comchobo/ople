import type { Plan, PlanInk } from "@/api/core";
import * as legacy from "./legacy-paper";
import * as worksheet from "./worksheet-paper";

export {
  anchorDraftErase,
  nearSegment,
  type PaperBlock,
  paperMaxHeight,
  paperWidth,
  resolveStrokes,
} from "./worksheet-paper";
export function legacyInk(ink?: PlanInk | null) {
  return (
    !!ink &&
    (ink.layout === 1 ||
      (ink.layout !== 2 &&
        (ink.strokes.length > 0 || ink.erased_draft.length > 0)))
  );
}
export function loadPaperFonts(plan: Plan) {
  return (legacyInk(plan.ink) ? legacy : worksheet).loadPaperFonts(plan);
}
export function paintPaper(canvas: HTMLCanvasElement, plan: Plan, scale = 1) {
  return (legacyInk(plan.ink) ? legacy : worksheet).paintPaper(
    canvas,
    plan,
    scale,
  );
}
