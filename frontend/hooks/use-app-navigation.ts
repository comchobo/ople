"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { flushSaves } from "@/api/planners";

export function useAppNavigation() {
  const router = useRouter();
  return useCallback(
    async (path: string, replace = false) => {
      await flushSaves();
      if (replace) router.replace(path);
      else router.push(path);
      return true;
    },
    [router],
  );
}
