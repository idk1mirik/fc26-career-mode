// lib/roomAuthError.ts — разбор ошибки анонимного входа Supabase: понятная причина + технические детали для показа и логов.
export interface AuthErrorLike { code?: string; status?: number; message?: string; name?: string }

export function classifyAuthError(error: AuthErrorLike | null | undefined): { code: string; detail: string } {
  const code = String(error?.code ?? "");
  const status = Number(error?.status ?? 0);
  const msg = String(error?.message ?? "");
  const m = msg.toLowerCase();
  const detail = [code, status ? `HTTP ${status}` : "", msg].filter(Boolean).join(" · ").slice(0, 200);

  if (code === "anonymous_provider_disabled" || m.includes("anonymous sign-ins are disabled")) return { code: "anon_disabled", detail };
  if (code === "signup_disabled" || m.includes("signups not allowed") || m.includes("signup is disabled")) return { code: "signup_disabled", detail };
  if (code === "captcha_failed" || m.includes("captcha")) return { code: "anon_captcha", detail };
  if (code === "over_request_rate_limit" || status === 429 || m.includes("rate limit")) return { code: "rate_limited", detail };
  if (/invalid api key|no api key|apikey/.test(m) || code === "invalid_api_key" || code === "no_api_key") return { code: "anon_bad_key", detail };
  if (error?.status === 0 || /failed to fetch|network|fetch failed|load failed/.test(m) || error?.name === "AuthRetryableFetchError") return { code: "network", detail };
  return { code: "anon_auth_failed", detail };
}
