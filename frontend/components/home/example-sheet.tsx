import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { Example } from "./examples";
import styles from "./paper.module.css";

const scales = [
  ["나의 자원", "0", "100"],
  ["선호도", "차가움", "뜨거움"],
  ["자신감", "비어 있음", "가득 참"],
  ["일관성", "0", "100"],
] as const;

export function ExampleSheet({
  plan,
  detail = false,
}: {
  plan: Example;
  detail?: boolean;
}) {
  const Title = detail ? "h1" : "h3";
  const Heading = detail ? "h2" : "h4";
  const titleId = `title-${plan.slug}`;
  return (
    <article
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col rounded-xl border border-[var(--rule)] bg-[var(--sheet)] p-5 sm:p-6"
    >
      <header className="mb-6 min-h-[9.5rem] border-b border-[var(--rule)] pb-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
          <p className="text-sm font-semibold text-[var(--primary)]">
            {plan.name}
          </p>
          {!detail && (
            <Link
              aria-label={`${plan.name} 예시 열기`}
              href={`/examples/${plan.slug}`}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              예시 열기 <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
        <Title id={titleId} className={styles.hand}>
          {plan.title}
        </Title>
        <p className="mt-2 text-sm text-[var(--muted)]">{plan.premise}</p>
      </header>
      <section className="mb-6">
        <Heading className="mb-3 font-semibold">5년 타임라인</Heading>
        <ol className={styles.timeline}>
          {plan.timeline.map(([work, life], year) => (
            <li
              key={work}
              className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2 border-t border-[var(--rule)] pt-3"
            >
              <span className="text-sm font-semibold text-[var(--primary)] tabular-nums">
                {year === 0 ? "현재 (0년)" : `${year}년`}
              </span>
              <dl className={`${styles.writing} space-y-1`}>
                <div>
                  <dt className="inline pr-2 font-sans text-sm font-semibold text-[var(--muted)]">
                    일
                  </dt>
                  <dd className="inline">{work}</dd>
                </div>
                <div>
                  <dt className="inline pr-2 font-sans text-sm font-semibold text-[var(--muted)]">
                    개인 생활
                  </dt>
                  <dd className="inline">{life}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      </section>
      <section className="mb-6 border-t border-[var(--rule)] pt-4">
        <Heading className="mb-2 font-semibold">탐색 질문</Heading>
        <ul className={`${styles.writing} list-disc space-y-1 pl-5`}>
          {plan.questions.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      </section>
      <section className="mt-auto border-t border-[var(--rule)] pt-4">
        <Heading className="mb-3 font-semibold">자기평가</Heading>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {scales.map(([label, min, max], index) => {
            const value = plan.ratings[index];
            const text =
              value === 0 && min !== "0"
                ? min
                : value === 100 && max !== "100"
                  ? max
                  : `${value} / 100`;
            return (
              <div key={label}>
                <dt className="font-semibold">{label}</dt>
                <dd className="text-[var(--muted)] tabular-nums">
                  {value === null ? (
                    "미평가"
                  ) : (
                    <>
                      <span>{text}</span>
                      <meter
                        className={`${styles.meter} block`}
                        min={0}
                        max={100}
                        value={value}
                        aria-label={label}
                        aria-valuetext={text}
                      />
                      {min !== "0" && (
                        <span
                          aria-hidden="true"
                          className="flex flex-wrap justify-between gap-x-2"
                        >
                          <span>{min}</span>
                          <span>{max}</span>
                        </span>
                      )}
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </article>
  );
}
