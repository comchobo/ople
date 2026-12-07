"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { googleLoginUrl, login, signup, verifyEmail } from "@/api/auth";
import { useAuth } from "@/hooks/auth/use-auth";
import styles from "./paper.module.css";
import { control, primary } from "./paper-controls";

const input =
  "min-h-11 w-full rounded-lg border border-[var(--control)] bg-[var(--sheet)] px-3";
const headings = { login: "로그인", signup: "회원가입", verify: "이메일 인증" };

export function LoginForm({
  intent,
  googleFailed,
}: {
  intent: "interview" | "planners";
  googleFailed: boolean;
}) {
  const { user, loading, loggedIn } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<keyof typeof headings>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState(
    googleFailed
      ? "Google 로그인에 실패했어요. 다시 시도하거나 이메일로 로그인해 주세요."
      : "",
  );
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (user)
      router.replace(intent === "interview" ? "/planners/new" : "/planners");
  }, [user, intent, router]);

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function changeMode(next: keyof typeof headings) {
    setError("");
    setNotice("");
    setCode("");
    setPassword("");
    setVisible(false);
    setCooldown(0);
    setMode(next);
  }

  async function sendCode() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await signup(email, password);
      setMode("verify");
      setVisible(false);
      setCode("");
      setCooldown(60);
      setNotice("인증 코드를 보냈어요.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "코드를 보내지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "signup") return sendCode();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "verify") {
        await verifyEmail(email, code);
        changeMode("login");
        setNotice("가입이 완료됐어요. 이메일과 비밀번호로 로그인해 주세요.");
      } else {
        loggedIn(await login(email, password));
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "처리하지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--rule)] bg-[var(--sheet)] p-5 sm:p-8">
      <h1 className={`${styles.hand} mb-2`}>{headings[mode]}</h1>
      <p className="mb-6 text-[var(--muted)]">
        {mode === "verify"
          ? "이메일로 받은 일회용 코드를 입력해 주세요."
          : intent === "interview"
            ? "인터뷰를 시작하려면 로그인해 주세요."
            : "로그인하면 내 플래너를 열 수 있어요."}
      </p>
      {loading || user ? (
        <p role="status">
          {loading ? "로그인 상태를 확인하고 있어요." : "이동하고 있어요."}
        </p>
      ) : (
        <>
          <form className="grid gap-4" onSubmit={submit}>
            <label className="grid gap-1 font-semibold">
              이메일
              <input
                className={input}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                readOnly={mode === "verify" || busy}
              />
            </label>
            {mode === "verify" ? (
              <label className="grid gap-1 font-semibold">
                인증 코드
                <input
                  className={input}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  title="숫자 6자리"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  readOnly={busy}
                />
              </label>
            ) : (
              <div>
                <label className="grid gap-1 font-semibold">
                  비밀번호
                  <input
                    className={input}
                    type={visible ? "text" : "password"}
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    maxLength={128}
                    aria-describedby={
                      mode === "signup" ? "signup-password-length" : undefined
                    }
                    required
                    readOnly={busy}
                  />
                </label>
                {mode === "signup" && (
                  <p
                    id="signup-password-length"
                    className="mt-1 text-sm text-[var(--muted)]"
                  >
                    비밀번호는 8~128자로 입력해 주세요.
                  </p>
                )}
                <button
                  className="min-h-11 cursor-pointer text-sm font-semibold text-[var(--primary)] hover:underline"
                  type="button"
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? "비밀번호 숨기기" : "비밀번호 보기"}
                </button>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-[var(--danger)]">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="text-sm">
                {notice}
              </p>
            )}
            <button
              className={`${primary} cursor-pointer`}
              type="submit"
              disabled={busy}
            >
              {busy
                ? "처리하고 있어요…"
                : mode === "signup"
                  ? "인증 코드 받기"
                  : mode === "verify"
                    ? "이메일 인증하기"
                    : "이메일로 로그인"}
            </button>
          </form>
          {mode === "login" && (
            <a
              className={`${control} mt-3 w-full border border-[var(--control)] hover:bg-[var(--paper)]`}
              href={`${googleLoginUrl}?intent=${intent}`}
            >
              Google로 로그인
            </a>
          )}
          {mode === "verify" && (
            <button
              className="mt-3 min-h-11 w-full cursor-pointer font-semibold text-[var(--primary)] hover:underline disabled:cursor-default"
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => void sendCode()}
            >
              {cooldown > 0
                ? `코드 다시 받기 (${cooldown}초)`
                : "코드 다시 받기"}
            </button>
          )}
          <button
            className="mt-3 min-h-11 w-full cursor-pointer font-semibold text-[var(--primary)] hover:underline"
            type="button"
            disabled={busy}
            onClick={() =>
              changeMode(
                mode === "login"
                  ? "signup"
                  : mode === "signup"
                    ? "login"
                    : "signup",
              )
            }
          >
            {mode === "login"
              ? "이메일로 회원가입"
              : mode === "signup"
                ? "로그인으로 돌아가기"
                : "이메일 변경하기"}
          </button>
        </>
      )}
    </section>
  );
}
