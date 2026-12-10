import type {
  DraftErase,
  InkPoint,
  InkStroke,
  Plan,
  PlanInk,
} from "@/api/core";
import { ratingLabels, ratingValue, scales, scoreKeys } from "./plan-ratings";

export const paperWidth = 800;
export const paperMaxHeight = 100000;
export type PaperBlock = {
  id: string;
  top: number;
  bottom: number;
  erasable: boolean;
  left?: number;
  right?: number;
};

export function resolveStrokes(
  ink: PlanInk | null | undefined,
  blocks: PaperBlock[],
) {
  const positions = new Map(blocks.map(({ id, top }) => [id, top]));
  return (
    ink?.strokes.map((stroke, index) => {
      const anchor = ink.anchors?.[index];
      const top = anchor && positions.get(anchor.block);
      if (!anchor || top == null || top === anchor.top) return stroke;
      return stroke.map((point) => ({
        ...point,
        y: point.y + top - anchor.top,
      }));
    }) ?? []
  );
}

export function anchorDraftErase(
  path: InkStroke,
  blocks: PaperBlock[],
): DraftErase[] {
  if (!path.length) return [];
  const ys = path.map((point) => point.y);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  return blocks
    .filter(
      ({ top, bottom, left = 0, right = paperWidth, erasable }) =>
        erasable &&
        top - 12 <= max &&
        bottom + 12 >= min &&
        path.some((p) => p.x >= left - 12 && p.x <= right + 12),
    )
    .map(({ id, top }) => ({
      block: id,
      path: path.map((point) => ({ ...point, y: point.y - top })),
    }));
}
const body = '17px "Gowun Dodum", sans-serif';
const title = "bold 38px Gaegu, sans-serif";
const label = '16px "Pretendard Variable", Pretendard, sans-serif';

export async function loadPaperFonts(plan: Plan) {
  const text = [
    plan.kind,
    plan.title,
    plan.description,
    ...(plan.questions ?? []),
    ...plan.pieces.flatMap((piece) => [piece.title, piece.description]),
    "5년 타임라인 지금 탐색 질문 자기평가 개인 생활 일 개월차부터 나의 자원 선호도 자신감 일관성 미평가 차가움 뜨거움 비어 있음 가득 참 0123456789 · ↔ • /",
  ].join(" ");
  const characters = [...new Set(text)].join("");
  await Promise.all(
    [body, title, label].map((font) => document.fonts.load(font, characters)),
  );
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (line && context.measureText(line + character).width > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    return [...lines, line];
  });
}

export function paintStroke(
  context: CanvasRenderingContext2D,
  stroke: InkStroke,
  erase = false,
) {
  if (!stroke.length) return;
  context.lineCap = "round";
  context.strokeStyle = context.fillStyle = "#315C51";
  const width = (point: InkPoint) => (erase ? 24 : 1 + 7 * point.pressure);
  const first = stroke[0];
  context.beginPath();
  context.arc(first.x, first.y, width(first) / 2, 0, 2 * Math.PI);
  context.fill();
  for (let index = 1; index < stroke.length; index++) {
    const previous = stroke[index - 1];
    const point = stroke[index];
    context.beginPath();
    context.lineWidth = (width(previous) + width(point)) / 2;
    context.moveTo(previous.x, previous.y);
    context.lineTo(point.x, point.y);
    context.stroke();
  }
}

export function nearSegment(point: InkPoint, a: InkPoint, b: InkPoint) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const ratio =
    dx || dy
      ? Math.min(
          1,
          Math.max(
            0,
            ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy),
          ),
        )
      : 0;
  return (
    Math.hypot(point.x - a.x - ratio * dx, point.y - a.y - ratio * dy) <= 14
  );
}

// Use the same paper coordinates, text wrapping and ink layers in the editor and PNG.
export function paintPaper(canvas: HTMLCanvasElement, plan: Plan, scale = 1) {
  const drawingContext = canvas.getContext("2d");
  if (!drawingContext) throw new Error("이미지를 생성할 수 없습니다.");
  const context = drawingContext;
  type Line = {
    text: string;
    x: number;
    y: number;
    font: string;
    draft: boolean;
    block: string;
  };
  const lines: Line[] = [];
  const blocks: PaperBlock[] = [];
  let y = 32;
  function text(
    value: string,
    font: string,
    {
      x = 24,
      width = paperWidth - x - 24,
      block = "",
      spacing = 24,
      erasable = Boolean(block),
    }: {
      x?: number;
      width?: number;
      block?: string;
      spacing?: number;
      erasable?: boolean;
    } = {},
  ) {
    const top = y;
    context.font = font;
    for (const line of wrap(context, value, width)) {
      lines.push({ text: line, x, y, font, draft: erasable, block });
      y += spacing;
    }
    if (block)
      blocks.push({
        id: block,
        top,
        bottom: y,
        erasable,
        left: x,
        right: x + width,
      });
  }
  text("6단어 제목", label);
  text(plan.title, title, { block: "title", spacing: 44 });
  y += 16;
  text("5년 타임라인", label, {
    block: "timeline-heading",
    spacing: 30,
    erasable: false,
  });
  const pieces = [...plan.pieces].sort((a, b) => a.start - b.start);
  const top = y,
    col = (paperWidth - 48) / 5;
  let floor = top + 226;
  for (let year = 0; year <= 5; year++) {
    y = top;
    const x = 24 + year * col;
    text(year === 0 ? "0년 · 지금" : `${year}년`, label, {
      block: `year:${year}`,
      x: year === 5 ? x - 35 : x + 5,
      erasable: false,
    });
    const events = pieces.filter(
      (piece) => Math.min(4, Math.floor(piece.start / 12)) === year,
    );
    y += 12;
    for (const piece of events) {
      const key = `piece:start:${piece.id}`;
      text(`${piece.start + 1}–${piece.start + piece.duration}개월`, label, {
        x: x + 8,
        width: col - 16,
        block: `${key}:time`,
      });
      text(piece.title, body, {
        x: x + 8,
        width: col - 16,
        block: `${key}:title`,
      });
      y += 16;
    }
    floor = Math.max(floor, y + 16);
  }
  y = floor + 24;
  text("탐색 질문", label, {
    x: 364,
    block: "questions-heading",
    spacing: 44,
    erasable: false,
  });
  const rules: number[] = [];
  for (let i = 0; i < Math.max(3, plan.questions?.length ?? 0); i++) {
    text(plan.questions?.[i] ?? "", body, { x: 364, block: `question:${i}` });
    rules.push(y);
    y += 12;
  }
  const end = y;
  y = floor + 24;
  text("대시보드", label, {
    block: "rating-heading",
    spacing: 44,
    erasable: false,
  });
  for (const [i, key] of scoreKeys.entries()) {
    y = floor + 108;
    text(ratingLabels[key], label, {
      x: 24 + i * 83,
      block: `rating:${key}`,
      erasable: false,
    });
    text(ratingValue(key, plan.scores[key]), label, { x: 24 + i * 83 });
  }
  // Keep the original gauge/ink coordinates. Put scale keys below the values.
  const ink = plan.ink?.layout === 2 ? plan.ink : null;
  const strokes = resolveStrokes(ink, blocks);
  y += 8;
  for (const key of ["appeal", "confidence"] as const) {
    text(`${ratingLabels[key]}: ${scales[key].join(" ↔ ")}`, label, {
      width: 316,
    });
  }
  y = Math.max(end, y);
  for (const stroke of strokes) {
    for (const point of stroke) y = Math.max(y, point.y);
  }
  const height = y + 24;
  if (height > paperMaxHeight)
    throw new Error("플랜이 너무 길어 종이 영역에 모두 표시할 수 없어요.");
  const fit = Math.min(
    scale,
    16000 / height,
    Math.sqrt(12_000_000 / (paperWidth * height)),
  );
  const width = Math.round(paperWidth * fit);
  const pixels = Math.round(height * fit);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== pixels) canvas.height = pixels;
  context.setTransform(width / paperWidth, 0, 0, pixels / height, 0, 0);
  context.clearRect(0, 0, paperWidth, height);
  context.textBaseline = "top";
  function paintLines(draft: boolean) {
    for (const line of lines) {
      if (line.draft !== draft) continue;
      context.font = line.font;
      context.fillStyle = "#2F2421";
      context.fillText(line.text, line.x, line.y);
    }
  }
  paintLines(true);
  context.globalCompositeOperation = "destination-out";
  const bounds = new Map(blocks.map((block) => [block.id, block]));
  for (const erase of ink?.erased_draft ?? []) {
    const block = bounds.get(erase.block);
    if (!block?.erasable) continue;
    context.save();
    context.beginPath();
    context.rect(
      block.left ?? 0,
      block.top,
      (block.right ?? paperWidth) - (block.left ?? 0),
      block.bottom - block.top,
    );
    context.clip();
    context.translate(0, block.top);
    paintStroke(context, erase.path, true);
    context.restore();
  }
  context.globalCompositeOperation = "source-over";
  function rule(x: number, y: number, x2: number, y2: number) {
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x2, y2);
    context.stroke();
  }
  context.lineWidth = 1;
  context.strokeStyle = "#E5D5C7";
  for (let i = 0; i <= 5; i++)
    rule(24 + i * col, top + 24, 24 + i * col, floor);
  rule(24, floor, 776, floor);
  for (const pos of rules) rule(364, pos, 776, pos);
  for (const [i, key] of scoreKeys.entries()) {
    const cx = 53 + i * 83,
      cy = floor + 97;
    context.strokeStyle = "#8b7164";
    context.beginPath();
    context.arc(cx, cy, 28, Math.PI, 2 * Math.PI);
    context.stroke();
    const score = plan.scores[key];
    if (score != null) {
      const angle = Math.PI * (1 + score / 10);
      context.strokeStyle = "#8f3c2b";
      rule(cx, cy, cx + 24 * Math.cos(angle), cy + 24 * Math.sin(angle));
    }
  }
  paintLines(false);
  for (const stroke of strokes) paintStroke(context, stroke);
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#FFFDF8";
  context.fillRect(0, 0, paperWidth, height);
  context.globalCompositeOperation = "source-over";
  return {
    blocks,
    height,
    describe() {
      const erased = new Set(ink?.erased_draft.map((item) => item.block));
      return lines
        .filter((line) => !line.draft || !erased.has(line.block))
        .map((line) => line.text)
        .join(" ");
    },
  };
}
