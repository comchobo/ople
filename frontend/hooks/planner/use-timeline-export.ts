"use client";

import { useState } from "react";
import type { Plan } from "@/api/core";
import { loadPaperFonts, paintPaper } from "./worksheet-paper";

export function useTimelineExport() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  async function download(plan: Plan, filename: string) {
    setExporting(true);
    setError("");
    try {
      await loadPaperFonts(plan);
      const canvas = document.createElement("canvas");
      // Stay within common tablet canvas area limits for long papers.
      paintPaper(canvas, plan, 1);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error("이미지 생성에 실패했습니다.")),
          "image/png",
        ),
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${filename.replace(/[\\/:*?"<>|]/g, "_")}.png`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setExporting(false);
    }
  }
  return { exporting, error, download };
}
