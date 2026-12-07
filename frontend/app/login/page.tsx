import { LoginForm } from "@/components/home/login-form";
import { Paper } from "@/components/home/paper";
import styles from "@/components/home/paper.module.css";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ intent?: string | string[]; auth_error?: string }>;
}) {
  const { intent, auth_error } = await searchParams;
  return (
    <Paper showAccount={false}>
      <main className={`${styles.frame} max-w-lg py-10`}>
        <LoginForm
          intent={intent === "interview" ? "interview" : "planners"}
          googleFailed={auth_error === "1"}
        />
      </main>
    </Paper>
  );
}
