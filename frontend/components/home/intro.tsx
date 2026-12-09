import { ArrowRight } from "lucide-react";
import { RatingSummary } from "@/components/planner/rating-editor";
import { examples, planNames } from "./examples";

export function Intro({ start }: { start: () => void }) {
  return (
    <div className="page-wrap">
      <div className="grid gap-6 border-b border-rule pb-8 md:grid-cols-[1.3fr_1fr] md:items-end">
        <h1 className="page-title sm:text-5xl lg:text-6xl">
          앞으로의 5년,
          <br />
          <span className="relative isolate inline-block">
            어떤 삶을 살아볼까요?
            <svg
              aria-hidden="true"
              viewBox="0 0 400 18"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 -z-10 h-4 w-full text-apricot"
            >
              <path
                d="M4 13Q135 -1 396 9M46 15Q254 4 374 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </h1>
        <div className="max-w-[38ch] md:justify-self-end">
          <p className="mb-4 text-muted-ink">
            지금을 출발점으로 세 가지 삶을 그리는 오디세이 플래너예요. 열 가지
            질문에 답하고 나만의 플래너를 만들어 보세요.
          </p>
          <button
            type="button"
            className="control control-primary"
            onClick={start}
          >
            인터뷰 시작 <ArrowRight aria-hidden="true" size={18} />
          </button>
        </div>
      </div>
      <section aria-labelledby="example-title" className="mt-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="example-title" className="plan-title">
            플래너 예시
          </h2>
          <p className="text-sm text-muted-ink">
            한 사람의 지금에서 출발한, 서로 다른 세 가지 삶
          </p>
        </div>
        <div className="grid gap-4 min-[740px]:grid-cols-3">
          {examples.map(
            ({ title, premise, years, questions, scores }, index) => (
              <article
                key={title}
                className="sheet grid gap-0 p-4 sm:p-5 min-[740px]:row-span-4 min-[740px]:grid-rows-subgrid"
              >
                <header className="pb-4">
                  <p className="mb-1 text-sm font-semibold text-primary">
                    {planNames[index]}
                  </p>
                  <h3 className="plan-title">{title}</h3>
                  <p className="mt-2 text-sm text-muted-ink">{premise}</p>
                </header>
                <section className="border-t border-rule py-4">
                  <h4 className="section-title mb-2">5년 타임라인</h4>
                  <ol className="grid">
                    {years.map(([work, life], year) => (
                      <li
                        key={work}
                        className="grid grid-cols-[3.35rem_minmax(0,1fr)] gap-2 border-b border-rule py-2 last:border-b-0"
                      >
                        <span className="pt-0.5 text-sm font-semibold text-primary">
                          {year === 0 ? "0년 · 지금" : `${year}년`}
                        </span>
                        <dl className="font-record text-[1.125rem] leading-[1.6] wrap-anywhere">
                          <div>
                            <dt className="sr-only">일</dt>
                            <dd>{work}</dd>
                          </div>
                          <div>
                            <dt className="sr-only">개인 생활</dt>
                            <dd className="text-muted-ink">{life}</dd>
                          </div>
                        </dl>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className="border-t border-rule py-4">
                  <h4 className="section-title mb-2">탐색 질문</h4>
                  <ul className="list-disc space-y-1 pl-5 font-record text-lg leading-relaxed">
                    {questions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </section>
                <section className="border-t border-rule pt-4">
                  <h4 className="section-title">자기평가</h4>
                  <RatingSummary scores={scores} />
                </section>
              </article>
            ),
          )}
        </div>
      </section>
    </div>
  );
}
