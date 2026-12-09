import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Worksheet } from "@/components/planner/worksheet";
import { examples } from "@/hooks/planner/example-plans";
import { paths } from "@/hooks/planner/worksheet";

export function Intro({ start }: { start: () => void }) {
  const [active, setActive] = useState(0);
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
          {examples.map((plan, index) => (
            <button
              key={plan.kind}
              type="button"
              aria-controls="example-sheet"
              aria-pressed={active === index}
              onClick={() => setActive(index)}
              className={`sheet grid gap-2 p-4 text-left hover:border-primary ${active === index ? "border-primary" : ""}`}
            >
              <span className="text-sm text-primary">{paths[index].name}</span>
              <span className="font-record text-xl">{plan.title}</span>
            </button>
          ))}
        </div>
        <article id="example-sheet" className="sheet mt-4 p-4 sm:p-6">
          <h3 className="plan-title">{examples[active].title}</h3>
          <p className="mb-6 mt-2 text-muted-ink">{paths[active].prompt}</p>
          <Worksheet plan={examples[active]} heading="h4" />
        </article>
      </section>
    </div>
  );
}
