import { Hero } from "./hero";
import { HomeHeader } from "./home-header";
import { InterviewExample } from "./interview-example";
import { MakePlanner } from "./make-planner";
import { PlannerExample } from "./planner-example";
import { PlannerOverview } from "./planner-overview";

export function HomeScreen() {
  return (
    <div className="w-full min-w-0 self-start bg-ople-paper text-base leading-normal text-ople-ink selection:bg-ople-apricot selection:text-ople-ink [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-ople-focus">
      <HomeHeader />
      <main className="mx-auto grid w-full max-w-[84rem] gap-8 px-4 pb-8 sm:px-6">
        <Hero />
        <PlannerExample />
        <PlannerOverview />
        <InterviewExample />
        <MakePlanner />
      </main>
      <footer className="border-t border-ople-rule">
        <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-5 px-4 py-3 text-sm text-ople-muted sm:px-6">
          <span>Ople</span>
          <nav aria-label="서비스 정책" className="flex flex-wrap gap-x-5">
            <a
              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              href="/privacy"
            >
              개인정보처리방침
            </a>
            <a
              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              href="/terms"
            >
              서비스 약관
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
