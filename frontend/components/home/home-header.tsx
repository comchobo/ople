import Image from "next/image";
import Link from "next/link";
import { HomeLogin } from "./home-login";

const sections = [
  ["planner-example", "플래너 예시"],
  ["what-is-it", "오디세이 플래너란?"],
  ["interview-example", "인터뷰 예시"],
  ["make-planner", "내 플래너 만들기"],
];

export function HomeHeader() {
  return (
    <header className="border-b border-ople-rule">
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <a href="/" className="inline-flex min-h-11 items-center">
          <Image
            src="/ople-logo.svg"
            alt="Ople"
            width={72}
            height={44}
            unoptimized
          />
        </a>
        <nav
          aria-label="섹션 바로가기"
          className="order-last flex w-full flex-wrap items-center gap-x-1 gap-y-1 md:order-none md:w-auto"
        >
          {sections.map(([id, name]) => (
            <Link
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-ople-sheet hover:underline hover:underline-offset-4"
            >
              {name}
            </Link>
          ))}
        </nav>
        <HomeLogin />
      </div>
    </header>
  );
}
