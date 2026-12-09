"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { requestPasswordReset, resetPassword } from "@/api/auth";

export function PasswordResetScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setToken(location.hash.slice(1));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (token) {
        await resetPassword(token, password);
        window.history.replaceState(
          window.history.state,
          "",
          location.pathname,
        );
        setPassword("");
      } else await requestPasswordReset(email);
      setDone(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-wrap">
      <section className="sheet mx-auto max-w-lg p-6 sm:p-8">
        <h1 className="page-title">비밀번호 재설정</h1>
        {done ? (
          <p className="my-5" role="status">
            {token
              ? "비밀번호를 변경했어요. 새 비밀번호로 로그인해 주세요."
              : "이메일로 가입한 계정이라면 재설정 링크를 보내 드려요. 받은편지함을 확인해 주세요."}
          </p>
        ) : (
          token !== null && (
            <form onSubmit={submit} className="my-5 grid gap-3">
              {token ? (
                <>
                  <label htmlFor="reset-password">새 비밀번호</label>
                  <input
                    className="field"
                    id="reset-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </>
              ) : (
                <>
                  <label htmlFor="reset-email">가입한 이메일</label>
                  <input
                    className="field"
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </>
              )}
              {error && (
                <p role="alert" className="notice-error">
                  {error}
                </p>
              )}
              <button
                className="control control-primary"
                disabled={busy}
                type="submit"
              >
                {busy
                  ? "처리 중…"
                  : token
                    ? "비밀번호 변경"
                    : "재설정 링크 받기"}
              </button>
              {token && error && (
                <button
                  type="button"
                  className="control"
                  onClick={() => {
                    window.history.replaceState(
                      window.history.state,
                      "",
                      location.pathname,
                    );
                    setToken("");
                    setPassword("");
                    setError("");
                  }}
                >
                  새 링크 요청
                </button>
              )}
            </form>
          )
        )}
        <Link className="control control-quiet" href="/">
          첫 화면으로
        </Link>
      </section>
    </main>
  );
}
