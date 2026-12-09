"use client";

import Image from "next/image";
import type { MouseEvent } from "react";
import { useAppNavigation } from "@/hooks/use-app-navigation";

export function SiteFooter() {
  const navigate = useAppNavigation();
  function followPolicy(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    void navigate(event.currentTarget.pathname);
  }
  return (
    <footer className="border-t border-rule bg-sheet text-sm text-muted-ink">
      <div className="mx-auto flex max-w-[82rem] flex-wrap items-center justify-between gap-x-6 px-6 py-2">
        <span className="flex items-center gap-3">
          <Image
            src="/ople-logo.svg"
            alt="Ople"
            width={52}
            height={32}
            loading="eager"
          />{" "}
          오디세이 플래너
        </span>
        <nav className="flex flex-wrap gap-x-5" aria-label="서비스 정책">
          <a
            className="inline-flex min-h-11 items-center hover:underline"
            href="/privacy"
            onClick={followPolicy}
          >
            개인정보처리방침
          </a>
          <a
            className="inline-flex min-h-11 items-center hover:underline"
            href="/terms"
            onClick={followPolicy}
          >
            서비스 약관
          </a>
        </nav>
      </div>
    </footer>
  );
}
