"use client";

import { CircleUserRound } from "lucide-react";
import Image from "next/image";
import { AccountDialog } from "@/components/auth/account-dialog";
import { Auth } from "@/components/auth/auth";
import { useAccountActions } from "@/hooks/auth/use-account-actions";
import { useAppNavigation } from "@/hooks/use-app-navigation";

export function SiteHeader() {
  const {
    user,
    loading,
    auth,
    setAuth,
    account,
    setAccount,
    error,
    loggedIn,
    googleLogin,
  } = useAccountActions();
  const navigate = useAppNavigation();
  return (
    <>
      <header className="border-b border-rule bg-sheet">
        <div className="mx-auto flex min-h-[72px] max-w-[82rem] items-center justify-between gap-2 px-6">
          <a
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg"
            onClick={(event) => {
              event.preventDefault();
              void navigate("/");
            }}
          >
            <Image
              src="/ople-logo.svg"
              alt="Ople"
              width={74}
              height={45}
              loading="eager"
            />
          </a>
          <nav
            className="flex flex-wrap items-center justify-end gap-2"
            aria-label="계정 메뉴"
          >
            {user ? (
              <>
                <button
                  type="button"
                  className="control control-quiet"
                  onClick={() => void navigate("/planners")}
                >
                  내 플래너
                </button>
                <button
                  type="button"
                  className="control size-11 p-0"
                  aria-label="계정"
                  onClick={() => setAccount(true)}
                >
                  <CircleUserRound className="size-[15px]" />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="control"
                disabled={loading}
                onClick={() => setAuth(true)}
              >
                로그인
              </button>
            )}
          </nav>
        </div>
      </header>
      {error && (
        <p role="alert" className="notice-error mx-6 mt-4">
          {error}
        </p>
      )}
      {auth && (
        <Auth
          close={() => setAuth(false)}
          loggedIn={loggedIn}
          googleLogin={googleLogin}
        />
      )}
      {account && user && (
        <AccountDialog user={user} close={() => setAccount(false)} />
      )}
    </>
  );
}
