import { api, type User } from "./core";

export const googleLoginUrl = "/api/auth/google";

export function getCurrentUser() {
  return api<User>("/auth/me");
}

export function signup(email: string, password: string) {
  return api("/auth/signup", { email, password });
}

export function login(email: string, password: string) {
  return api<User>("/auth/login", { email, password });
}

export function verifyEmail(email: string, code: string) {
  return api<{ ok: boolean }>("/auth/verify", { email, code });
}

export function requestPasswordReset(email: string) {
  return api("/auth/password-reset/request", { email });
}

export function resetPassword(token: string, password: string) {
  return api("/auth/password-reset/complete", { token, password });
}

export function logout() {
  return api("/auth/logout", {});
}
