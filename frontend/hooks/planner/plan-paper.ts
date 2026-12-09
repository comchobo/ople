import type {
  DraftErase,
  InkPoint,
  InkStroke,
  Plan,
  PlanInk,
} from "@/api/core";
import { ratingLabels, ratingValue, scales, scoreKeys } from "./plan-ratings";
import { milestones, paperPrompt, yearLabel, years } from "./worksheet";

export const paperWidth = 800;
export const paperMaxHeight = 100000;
export type PaperBlock = {
  id: string;
  top: number;
  bottom: number;
  erasable: boolean;
  alias?: string;
};

export function resolveStrokes(
  ink: PlanInk | null | undefined,
  blocks: PaperBlock[],
) {
  const positions = new Map(blocks.map(({ id, top }) => [id, top]));
  for (const b of blocks) if (b.alias) positions.set(b.alias, b.top);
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
      ({ top, bottom, erasable }) =>
        erasable && top - 12 <= max && bottom + 12 >= min,
    )
    .map(({ id, top }) => ({
      block: id,
      path: path.map((point) => ({ ...point, y: point.y - top })),
    }));
}
const body = '22px "Gowun Dodum", sans-serif';
const title = "bold 38px Gaegu, sans-serif";
const label = '16px "Pretendard Variable", Pretendard, sans-serif';

export async function loadPaperFonts(plan: Plan) {
  const text = [
    paperPrompt(plan),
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
  };
  const lines: Line[] = [];
  const blocks: PaperBlock[] = [];
  let y = 32;
  function text(
    value: string,
    font: string,
    { x = 32, block = "", spacing = 28, erasable = Boolean(block) } = {},
  ) {
    const top = y;
    context.font = font;
    for (const line of wrap(context, value, paperWidth - x - 32)) {
      lines.push({ text: line, x, y, font, draft: erasable });
      y += spacing;
    }
    if (block) blocks.push({ id: block, top, bottom: y, erasable });
  }
  text(paperPrompt(plan), label, { block: "plan-kind", erasable: false });
  text(plan.title, title, { block: "title", spacing: 44 });
  if (plan.description) text(plan.description, body, { block: "description" });
  y += 16;
  text("5년 타임라인", title, {
    block: "timeline-heading",
    spacing: 44,
    erasable: false,
  });
  for (const year of years) {
    text(yearLabel(year), label, {
      block: `year:${year}`,
      erasable: false,
    });
    const events = milestones(plan.pieces, year, plan.template_version);
    for (const piece of events) {
      // Only a repeated endpoint needs a second anchor. A final-month event
      // keeps its primary anchor when moved between the last two year rows.
      const endpoint =
        year === 5 && !(plan.template_version === 1 && piece.start === 59);
      const key = `piece:${endpoint ? "end" : "start"}:${piece.id}`;
      const firstBlock = blocks.length;
      text(
        `${piece.category === "work" ? "일" : "개인 생활"} · ${piece.start + 1}개월차부터 · ${piece.duration}개월`,
        label,
        { x: 56, block: `${key}:time`, spacing: 23 },
      );
      text(piece.title, body, { x: 56, block: `${key}:title` });
      if (piece.description)
        text(piece.description, body, { x: 56, block: `${key}:description` });
      if (year === 5 && !endpoint) {
        for (const b of blocks.slice(firstBlock)) {
          b.alias = b.id.replace("piece:start:", "piece:end:");
        }
      }
    }
    y += 8;
  }
  text("탐색 질문", title, {
    block: "questions-heading",
    spacing: 44,
    erasable: false,
  });
  for (const [index, question] of (plan.questions ?? []).entries())
    text(`• ${question}`, body, { block: `question:${index}` });
  y += 16;
  text("자기평가", title, {
    block: "rating-heading",
    spacing: 44,
    erasable: false,
  });
  for (const key of scoreKeys) {
    text(
      `${ratingLabels[key]} · ${ratingValue(key, plan.scores[key])} (${scales[key].join(" ↔ ")})`,
      label,
      { block: `rating:${key}`, erasable: false },
    );
  }
  const strokes = resolveStrokes(plan.ink, blocks);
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
  for (const b of blocks) if (b.alias) bounds.set(b.alias, b);
  for (const erase of plan.ink?.erased_draft ?? []) {
    const block = bounds.get(erase.block);
    if (!block?.erasable) continue;
    context.save();
    context.beginPath();
    context.rect(0, block.top, paperWidth, block.bottom - block.top);
    context.clip();
    context.translate(0, block.top);
    paintStroke(context, erase.path, true);
    context.restore();
  }
  context.globalCompositeOperation = "source-over";
  paintLines(false);
  for (const stroke of strokes) paintStroke(context, stroke);
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#FFFDF8";
  context.fillRect(0, 0, paperWidth, height);
  context.globalCompositeOperation = "source-over";
  return { blocks, height };
}
