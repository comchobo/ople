"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function AppFrame({ children }: { children: ReactNode }) {
  if (usePathname() === "/") return children;

  return (
    <div
      id="app"
      className="m-auto flex h-dvh w-[min(100%,1194px)] flex-col overflow-hidden border border-[#d4d4d4] bg-white"
    >
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
