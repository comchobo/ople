"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { User } from "@/api/core";
import { confirmLeave, useAppNavigation } from "@/hooks/use-app-navigation";
import { useAuth } from "./use-auth";

const googleInterviewKey = "ople:google-interview";

function consumeGoogleInterview() {
  try {
    const pending = sessionStorage.getItem(googleInterviewKey) === "1";
    if (pending) sessionStorage.removeItem(googleInterviewKey);
    return pending;
  } catch {
    return false;
  }
}

export function useAccountActions() {
  const { user, loading, loggedIn, logout } = useAuth();
  const navigate = useAppNavigation();
  const [auth, setAuth] = useState(false);
  const [account, setAccount] = useState(false);
  const [error, setError] = useState("");
  const [startInterview, setStartInterview] = useState(false);
  const checkedGoogleReturn = useRef(false);

  useLayoutEffect(() => {
    function login(event: Event) {
      setStartInterview(
        (event as CustomEvent<{ interview?: boolean }>).detail?.interview ===
          true,
      );
      setAuth(true);
    }
    async function signOut() {
      if (!confirmLeave()) return;
      try {
        await logout();
        setAccount(false);
        await navigate("/", true, true);
      } catch (cause) {
        setError((cause as Error).message);
      }
    }
    window.addEventListener("ople:login", login);
    window.addEventListener("ople:logout", signOut);
    if (new URLSearchParams(window.location.search).has("auth_error")) {
      consumeGoogleInterview();
      setError("Google 로그인에 실패했습니다. 다시 시도해주세요.");
      window.history.replaceState(window.history.state, "", "/");
    }
    return () => {
      window.removeEventListener("ople:login", login);
      window.removeEventListener("ople:logout", signOut);
    };
  }, [logout, navigate]);

  useLayoutEffect(() => {
    if (loading || checkedGoogleReturn.current) return;
    checkedGoogleReturn.current = true;
    if (consumeGoogleInterview() && user && window.location.pathname === "/") {
      void navigate("/planners/new", true, true);
    }
  }, [loading, user, navigate]);

  return {
    user,
    loading,
    auth,
    setAuth(open: boolean) {
      setStartInterview(false);
      setAuth(open);
    },
    googleLogin() {
      consumeGoogleInterview();
      if (!startInterview) return;
      try {
        sessionStorage.setItem(googleInterviewKey, "1");
      } catch {
        // Google login can still proceed without the optional return destination.
      }
    },
    account,
    setAccount,
    error,
    loggedIn(value: User) {
      loggedIn(value);
      setAuth(false);
      void navigate(startInterview ? "/planners/new" : "/", true, true);
      setStartInterview(false);
    },
  };
}
