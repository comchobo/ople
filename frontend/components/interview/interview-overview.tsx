import Image from "next/image";

export function InterviewOverview({
  active,
  done,
  index,
}: {
  active: boolean;
  done: boolean;
  index: number;
}) {
  return (
    <section className="min-w-0 landscape:pt-5">
      <h1 className="page-title">
        나의 5년을 그리는
        <br />
        음성 인터뷰
      </h1>
      <div className={active ? "portrait:hidden" : ""}>
        <p className="mt-6 max-w-[31ch] text-muted-ink">
          열 가지 질문에 답하면, 내 이야기를 바탕으로 세 가지 삶의 초안이
          만들어져요.
        </p>
        <Image
          src="/interview-paths.svg"
          width={310}
          height={122}
          alt=""
          className="my-6 h-24 w-auto max-w-full landscape:my-10 landscape:h-32"
        />
      </div>
      <div
        className={`max-w-[30rem] border-t border-rule pt-4 ${active ? "portrait:mt-6" : ""}`}
      >
        <div className="flex justify-between gap-3 text-sm">
          <span className="font-semibold tabular-nums" role="status">
            {active ? `질문 ${done ? 10 : index + 1} / 10` : "질문 10개"}
          </span>
          <span className="text-muted-ink">
            {done ? "답변 완료" : active ? "진행 중" : "시작 전"}
          </span>
        </div>
        <div aria-hidden="true" className="mt-3 flex gap-1.5">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((number) => (
            <span
              key={number}
              className={`h-1.5 flex-1 rounded-sm ${done || number <= index ? "bg-primary" : active && number === index + 1 ? "border border-primary bg-apricot" : "bg-rule"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
