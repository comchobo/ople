import { NotebookArt } from "./illustrations";

export function Hero() {
  return (
    <section
      aria-labelledby="home-title"
      className="grid items-center gap-5 border-b border-ople-rule py-8 md:grid-cols-[1.15fr_1fr] md:gap-6 lg:py-12"
    >
      <h1
        id="home-title"
        className="max-w-[16ch] text-balance font-ople-display text-[2.75rem]/[1.15] font-bold sm:text-[3.5rem]/[1.12] lg:text-[4rem]/[1.12]"
      >
        앞으로의 5년, 어떤 삶을 살아볼까요?
      </h1>
      {/* TODO: 히어로 소개 문구를 구현한다. */}
      <NotebookArt />
    </section>
  );
}
