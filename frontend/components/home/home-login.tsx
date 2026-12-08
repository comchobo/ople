"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Auth } from "@/components/auth/auth";
import { useAuth } from "@/hooks/auth/use-auth";

const accountClass =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-ople-control bg-ople-sheet px-4 py-2 font-semibold text-ople-ink transition-colors duration-150 focus-visible:outline-ople-focus! [&:not(:disabled):hover]:border-ople-primary [&:not(:disabled):hover]:bg-ople-apricot motion-reduce:transition-none";

export function HomeLogin() {
  const { user, loading, loggedIn } = useAuth();
  const [dialog, setDialog] = useState<{ error?: string } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const failed = url.searchParams.has("auth_error");
    if (!failed && !url.searchParams.has("login")) return;
    setDialog(
      failed
        ? { error: "Google 로그인에 실패했습니다. 다시 시도해 주세요." }
        : {},
    );
    url.searchParams.delete("login");
    url.searchParams.delete("auth_error");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  return (
    <>
      {user ? (
        <Link href="/planners" className={accountClass}>
          내 플래너
        </Link>
      ) : (
        <button
          ref={trigger}
          type="button"
          disabled={loading}
          onClick={() => setDialog({})}
          className={`${accountClass} cursor-pointer disabled:cursor-wait disabled:bg-ople-paper disabled:text-ople-muted`}
        >
          로그인
        </button>
      )}
      {dialog && !user && (
        <Auth
          close={() => setDialog(null)}
          loggedIn={(value) => {
            loggedIn(value);
            setDialog(null);
          }}
          returnFocusRef={trigger}
          initialError={dialog.error}
        />
      )}
    </>
  );
}
