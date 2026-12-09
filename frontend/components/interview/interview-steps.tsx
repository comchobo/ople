export function InterviewSteps({ current }: { current: number }) {
  return (
    <nav className="mb-7" aria-label="플래너 만들기 단계">
      <ol className="m-0 grid list-none grid-cols-3 gap-1.5 p-0">
        {["인터뷰", "인터뷰 완료", "플래너 만들기"].map((label, i) => (
          <li
            key={label}
            aria-current={i === current ? "step" : undefined}
            className={`flex flex-wrap items-center justify-center gap-x-2 rounded-lg border px-1 py-3 text-center text-sm ${i === current ? "border-primary bg-apricot font-semibold" : "border-rule bg-sheet text-muted-ink"}`}
          >
            <span>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
    </nav>
  );
}
