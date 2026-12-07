import Link from "next/link";
import type { ReactNode } from "react";
import { AccountLink } from "./account-link";
import styles from "./paper.module.css";

export const control =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold";
export const primary = `${control} ${styles.primary}`;

export function Paper({
  children,
  showAccount = true,
}: {
  children: ReactNode;
  showAccount?: boolean;
}) {
  return (
    <div className={styles.paper}>
      <header className="border-b border-[var(--rule)]">
        <div
          className={`${styles.frame} ${styles.wide} flex min-h-[68px] items-center justify-between gap-4`}
        >
          <Link href="/" aria-label="Ople 홈" className={styles.logo}>
            Ople<span aria-hidden="true">.</span>
          </Link>
          {showAccount && <AccountLink />}
        </div>
      </header>
      {children}
      <footer className="mt-12 border-t border-[var(--rule)]">
        <div
          className={`${styles.frame} ${styles.wide} flex flex-wrap items-center justify-between gap-x-6 py-4 text-sm text-[var(--muted)]`}
        >
          <span>Ople · 오디세이 플래너</span>
          <div className="flex flex-wrap gap-x-4">
            <Link className="inline-flex min-h-11 items-center" href="/privacy">
              개인정보처리방침
            </Link>
            <Link className="inline-flex min-h-11 items-center" href="/terms">
              서비스 약관
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
