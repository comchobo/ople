"use client";

import { useEffect, useRef } from "react";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { useAuth } from "./use-auth";

export function useRequireAuth(loginHref = "/login") {
  const { user, loading } = useAuth();
  const move = useAppNavigation();
  const authenticated = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (user) authenticated.current = true;
    else {
      void move(authenticated.current ? "/" : loginHref, true, true);
    }
  }, [user, loading, move, loginHref]);
  return { user, loading: loading || !user };
}
