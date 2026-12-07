import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ExampleSheet } from "./example-sheet";
import { examples } from "./examples";
import { Paper, primary } from "./paper";
import styles from "./paper.module.css";

export function HomeScreen() {
  return (
    <Paper>
      <main className={`${styles.frame} ${styles.wide}`}>
        <section className="py-9 sm:py-12">
          <h1 className={`${styles.display} mb-4`}>
            앞으로의 5년,
            <br />
            <span className="relative inline-block isolate pb-1">
              어떤 삶을 살아볼까요?
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-4 w-full text-[var(--apricot)]"
                viewBox="0 0 400 16"
                preserveAspectRatio="none"
                fill="none"
              >
                <path
                  d="M4 12C86 3 200 2 396 8C267 6 115 13 4 14Z"
                  fill="currentColor"
                />
              </svg>
            </span>
          </h1>
          <p className="mb-5 max-w-[65ch] text-[var(--muted)]">
            Ople은 지금을 출발점으로, 앞으로 5년 동안 살아볼 세 가지 삶을 그리는
            오디세이 플래너예요.
          </p>
          <Link className={primary} href="/planners/new">
            인터뷰 시작 <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
        <section
          aria-labelledby="examples-heading"
          className="border-t border-[var(--rule)] pt-6"
        >
          <h2 id="examples-heading" className={`${styles.hand} mb-1`}>
            플래너 예시
          </h2>
          <p className="mb-5 text-[var(--muted)]">
            책을 편집하고 주말엔 사진을 찍는 한 사람의 세 가지 5년이에요.
          </p>
          <div className="grid gap-4 lg:grid-cols-3">
            {examples.map((plan) => (
              <ExampleSheet key={plan.slug} plan={plan} />
            ))}
          </div>
        </section>
      </main>
    </Paper>
  );
}
