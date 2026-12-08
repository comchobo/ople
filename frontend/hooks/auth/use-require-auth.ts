"use client";

import { useEffect, useRef } from "react";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { useAuth } from "./use-auth";

export function useRequireAuth() {
  const { user, loading } = useAuth();
  const move = useAppNavigation();
  const authenticated = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (user) authenticated.current = true;
    else void move(authenticated.current ? "/" : "/?login=1", true, true);
  }, [user, loading, move]);
  return { user, loading: loading || !user };
}
