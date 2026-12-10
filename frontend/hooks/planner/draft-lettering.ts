import tracer from "skeleton-tracing-js";
import type { InkStroke } from "@/api/core";

// Trace the actual loaded typeface, including mixed Hangul, digits and Latin.
// Only the resulting paper-space pen paths go into the editable document.
export function letterStrokes(
  text: string,
  font: string,
  x: number,
  y: number,
  lineHeight: number,
): InkStroke[] {
  if (!text.trim()) return [];
  const scale = 3;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("초안의 획을 만들지 못했어요.");
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width * scale) + 6;
  canvas.height = lineHeight * scale + 6;
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.textBaseline = "top";
  ctx.fillText(text, 1, 1);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const mask = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < mask.length; i++) mask[i] = Number(data[i * 4 + 3] >= 90);
  const { polylines } = tracer.fromBoolArray(mask, canvas.width, canvas.height);
  const pressure = lineHeight >= 40 ? 0.28 : 0.06;
  return polylines
    .filter((path) => path.length)
    .map((path) =>
      path.map(([px, py]) => ({
        x: Math.max(
          0,
          Math.min(800, Math.round((x - 1 + px / scale) * 10) / 10),
        ),
        y: Math.round((y - 1 + py / scale) * 10) / 10,
        pressure,
      })),
    );
}
