"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/auth/use-auth";

export function AccountLink() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return (
    <Link
      className="inline-flex min-h-11 min-w-11 items-center font-semibold hover:underline"
      href={user ? "/planners" : "/login"}
    >
      {user ? "내 플래너" : "로그인"}
    </Link>
  );
}
