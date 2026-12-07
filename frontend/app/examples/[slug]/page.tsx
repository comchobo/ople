import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExampleSheet } from "@/components/home/example-sheet";
import { examples } from "@/components/home/examples";
import { Paper } from "@/components/home/paper";
import styles from "@/components/home/paper.module.css";

export function generateStaticParams() {
  return examples.map(({ slug }) => ({ slug }));
}

export default async function ExamplePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const plan = examples.find((example) => example.slug === slug);
  if (!plan) notFound();
  return (
    <Paper>
      <main className={`${styles.frame} max-w-3xl pt-5`}>
        <Link
          href="/#examples-heading"
          className="mb-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--primary)] hover:underline"
        >
          <ArrowLeft size={18} aria-hidden="true" /> 플래너 예시로 돌아가기
        </Link>
        <ExampleSheet plan={plan} detail />
      </main>
    </Paper>
  );
}
