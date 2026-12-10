import type {
  InkLettering,
  InkPoint,
  InkStroke,
  Plan,
  PlanInk,
} from "@/api/core";
import { letterStrokes } from "./draft-lettering";
import { ratingLabels, scoreKeys } from "./plan-ratings";

export const paperWidth = 800;
const col = (paperWidth - 48) / 5;
const body = '17px "Gowun Dodum", sans-serif';
const title = "bold 38px Gaegu, sans-serif";
const label = '16px "Pretendard Variable", Pretendard, sans-serif';
const fonts = { body, label, title };
const scaleLabels = [
  "0 — 100",
  "차가움 — 뜨거움",
  "비어 있음 — 가득 참",
  "0 — 100",
];

export async function loadPaperFonts(plan: Plan) {
  const text = [
    plan.title,
    ...plan.pieces.map((p) => p.title),
    ...(plan.questions ?? []),
    "6단어 제목 5년 타임라인 지금 탐색 질문 대시보드 개월",
    ...Object.values(ratingLabels),
    ...scaleLabels,
    "0123456789",
  ].join(" ");
  await Promise.all(
    [body, title, label].map((font) =>
      document.fonts.load(font, [...new Set(text)].join("")),
    ),
  );
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  return text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > width) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    return [...lines, line];
  });
}

const drafts = new WeakMap<Plan, PlanInk>();
const pathsByLine = new WeakMap<InkLettering, InkStroke[]>();

function linePaths(line: InkLettering) {
  let paths = pathsByLine.get(line);
  if (!paths) {
    paths = letterStrokes(
      line.text,
      fonts[line.style],
      line.x,
      line.y,
      line.style === "title" ? 44 : 24,
    );
    pathsByLine.set(line, paths);
  }
  return paths;
}

// Editing and hit testing see just paths. Intact lettering can be serialized as
// a positioned line rather than thousands of points; it also keeps its text alternative.
export function sheetPaths(ink: PlanInk) {
  return ink.lettering?.length
    ? [...ink.lettering.flatMap(linePaths), ...ink.strokes]
    : ink.strokes;
}

export function packPaths(before: PlanInk, strokes: InkStroke[]): PlanInk {
  if (!before.lettering?.length) return { ...before, strokes };
  const remaining = new Set(strokes);
  const lettering = before.lettering.filter((line) => {
    const paths = linePaths(line);
    if (!paths.every((path) => remaining.has(path))) return false;
    for (const path of paths) remaining.delete(path);
    return true;
  });
  return { ...before, lettering, strokes: [...remaining] };
}

function draftInk(ctx: CanvasRenderingContext2D, plan: Plan): PlanInk {
  const cached = drafts.get(plan);
  if (cached) return cached;
  const lettering: InkLettering[] = [];
  function write(
    text: string,
    style: InkLettering["style"],
    x: number,
    y: number,
    width: number,
    spacing: number,
  ) {
    ctx.font = fonts[style];
    for (const line of wrap(ctx, text, width)) {
      if (line.trim()) lettering.push({ text: line, style, x, y });
      y += spacing;
    }
    return y;
  }
  const timelineTop = write(plan.title, "title", 24, 56, 752, 44) + 46;
  let timelineBottom = timelineTop + 226;
  const pieces = [...plan.pieces].sort((a, b) => a.start - b.start);
  for (let year = 0; year < 5; year++) {
    const x = 32 + year * col;
    let y = timelineTop + 36;
    for (const piece of pieces.filter(
      (p) => Math.floor(p.start / 12) === year,
    )) {
      y = write(
        `${piece.start + 1}–${piece.start + piece.duration}개월`,
        "label",
        x,
        y,
        col - 16,
        24,
      );
      y = write(piece.title, "body", x, y, col - 16, 24) + 16;
    }
    timelineBottom = Math.max(timelineBottom, y + 16);
  }
  let y = timelineBottom + 68;
  const questionRules = Array.from({ length: 3 }, (_, i) => {
    const rule = write(plan.questions?.[i] ?? "", "body", 384, y, 392, 24);
    y = rule + 12;
    return rule;
  });
  checkHeight(y + 24);
  const strokes: InkStroke[] = [];
  // Imported numeric marks become ordinary pen strokes, including in home examples.
  for (const [i, key] of scoreKeys.entries()) {
    const value = plan.scores[key];
    if (value == null) continue;
    const x = 65 + i * 88,
      y = timelineBottom + 98;
    const angle = Math.PI * (1 + value / 10);
    strokes.push([
      { x, y, pressure: 0.25 },
      {
        x: x + 26 * Math.cos(angle),
        y: y + 26 * Math.sin(angle),
        pressure: 0.25,
      },
    ]);
  }
  if (plan.ink?.layout === 2) strokes.push(...plan.ink.strokes);
  const ink: PlanInk = {
    layout: 3,
    lettering,
    strokes,
    timelineTop,
    timelineBottom,
    questionRules,
  };
  drafts.set(plan, ink);
  return ink;
}

function checkHeight(height: number) {
  if (height > 100000)
    throw new Error("플랜이 너무 길어 종이 영역에 모두 표시할 수 없어요.");
}

export function paintStroke(ctx: CanvasRenderingContext2D, stroke: InkStroke) {
  const first = stroke[0];
  if (!first) return;
  const width = (p: InkPoint) => 1 + 7 * p.pressure;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ctx.fillStyle = "#2F2421";
  if (stroke.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, width(first) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1],
      b = stroke[i];
    const w = (width(a) + width(b)) / 2;
    if (i > 1 && ctx.lineWidth !== w) {
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
    }
    ctx.lineWidth = w;
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
}

export function paintPaper(canvas: HTMLCanvasElement, plan: Plan, scale = 2) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("이미지를 생성할 수 없습니다.");
  const ink = plan.ink?.layout === 3 ? plan.ink : draftInk(ctx, plan);
  let height = Math.max(ink.timelineBottom + 174, ...ink.questionRules) + 24;
  for (const path of ink.strokes)
    for (const p of path) height = Math.max(height, p.y + 6);
  checkHeight(height);
  const fit = Math.min(
    scale,
    16000 / height,
    Math.sqrt(12_000_000 / (paperWidth * height)),
  );
  const width = Math.round(paperWidth * fit),
    pixels = Math.round(height * fit);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== pixels) canvas.height = pixels;
  ctx.setTransform(width / paperWidth, 0, 0, pixels / height, 0, 0);
  paintTemplate(ctx, ink, height);
  for (const stroke of sheetPaths(ink)) paintStroke(ctx, stroke);
  return {
    ink,
    height,
    describe: () =>
      [
        "6단어 제목, 5년 타임라인, 대시보드, 탐색 질문.",
        ...(ink.lettering ?? []).map((line) => line.text),
        ...(ink.strokes.length ? ["필기한 내용이 있습니다."] : []),
      ].join(" "),
  };
}

type Bounds = { left: number; right: number; top: number; bottom: number };
const boundsCache = new WeakMap<InkStroke, Bounds>();
// Only committed strokes are indexed; the in-progress pen path is still mutable.
export function boundsOf(stroke: InkStroke) {
  let box = boundsCache.get(stroke);
  if (!box) {
    box = {
      left: Infinity,
      right: -Infinity,
      top: Infinity,
      bottom: -Infinity,
    };
    for (const { x, y } of stroke) {
      box.left = Math.min(box.left, x - 5);
      box.right = Math.max(box.right, x + 5);
      box.top = Math.min(box.top, y - 5);
      box.bottom = Math.max(box.bottom, y + 5);
    }
    boundsCache.set(stroke, box);
  }
  return box;
}

export function repaintErased(
  ctx: CanvasRenderingContext2D,
  ink: PlanInk,
  height: number,
  removed: InkStroke[],
) {
  if (!removed.length) return;
  const boxes = removed.map(boundsOf);
  const left = Math.floor(Math.min(...boxes.map((b) => b.left))),
    right = Math.ceil(Math.max(...boxes.map((b) => b.right)));
  const top = Math.floor(Math.min(...boxes.map((b) => b.top))),
    bottom = Math.ceil(Math.max(...boxes.map((b) => b.bottom)));
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  paintTemplate(ctx, ink, height);
  for (const stroke of ink.strokes) {
    const b = boundsOf(stroke);
    if (
      b.left <= right &&
      b.right >= left &&
      b.top <= bottom &&
      b.bottom >= top
    )
      paintStroke(ctx, stroke);
  }
  ctx.restore();
}

function paintTemplate(
  ctx: CanvasRenderingContext2D,
  ink: PlanInk,
  height: number,
) {
  const { timelineTop: top, timelineBottom: floor, questionRules } = ink;
  ctx.fillStyle = "#FFFDF8";
  ctx.fillRect(0, 0, paperWidth, height);
  ctx.textBaseline = "top";
  ctx.font = label;
  ctx.fillStyle = "#2F2421";
  ctx.fillText("6단어 제목", 24, 32);
  ctx.fillText("5년 타임라인", 24, top - 30);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#E5D5C7";
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const x = 24 + i * col;
    ctx.fillText(i ? `${i}년` : "0년 · 지금", x + (i === 5 ? -35 : 5), top);
    ctx.moveTo(x, top + 24);
    ctx.lineTo(x, floor);
  }
  ctx.moveTo(24, floor);
  ctx.lineTo(776, floor);
  ctx.fillText("대시보드", 24, floor + 24);
  ctx.fillText("탐색 질문", 384, floor + 24);
  for (const y of questionRules) {
    ctx.moveTo(384, y);
    ctx.lineTo(776, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#8B7164";
  ctx.textAlign = "center";
  for (const [i, key] of scoreKeys.entries()) {
    const x = 65 + i * 88;
    ctx.beginPath();
    ctx.arc(x, floor + 98, 30, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ctx.font = label;
    ctx.fillText(ratingLabels[key], x, floor + 110);
    ctx.font = '11px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText(scaleLabels[i], x, floor + 135);
  }
  ctx.textAlign = "start";
}
