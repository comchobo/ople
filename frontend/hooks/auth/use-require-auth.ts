"use client";

import { useEffect, useRef } from "react";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { useAuth } from "./use-auth";

export function useRequireAuth(interview = false) {
  const { user, loading } = useAuth();
  const move = useAppNavigation();
  const authenticated = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (user) authenticated.current = true;
    else {
      if (!authenticated.current) {
        window.dispatchEvent(
          new CustomEvent("ople:login", { detail: { interview } }),
        );
      }
      void move("/", true, true);
    }
  }, [user, loading, move, interview]);
  return { user, loading: loading || !user };
}
