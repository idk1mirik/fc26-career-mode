import test from "node:test";
import assert from "node:assert/strict";
import { classifyAuthError } from "@/lib/roomAuthError";
import { roomError } from "@/lib/i18nRoom";

test("ошибки входа Supabase получают понятные коды и технические подробности", () => {
  const c = e => classifyAuthError(e).code;
  assert.equal(c({ code: "anonymous_provider_disabled", status: 422, message: "Anonymous sign-ins are disabled" }), "anon_disabled");
  assert.equal(c({ message: "Anonymous sign-ins are disabled" }), "anon_disabled");
  assert.equal(c({ code: "signup_disabled", status: 422, message: "Signups not allowed for this instance" }), "signup_disabled");
  assert.equal(c({ status: 400, message: "Signups not allowed for this instance" }), "signup_disabled");
  assert.equal(c({ code: "captcha_failed", message: "captcha verification process failed" }), "anon_captcha");
  assert.equal(c({ status: 429, message: "Request rate limit reached" }), "rate_limited");
  assert.equal(c({ status: 401, message: "Invalid API key" }), "anon_bad_key");
  assert.equal(c({ message: "No API key found in request" }), "anon_bad_key");
  assert.equal(c({ name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" }), "network");
  assert.equal(c({ status: 500, message: "что-то совсем другое" }), "anon_auth_failed");
  assert.equal(c(null), "anon_auth_failed");
  const d = classifyAuthError({ code: "signup_disabled", status: 422, message: "Signups not allowed" });
  assert.ok(d.detail.includes("signup_disabled") && d.detail.includes("422") && d.detail.includes("Signups not allowed"));
});

test("текст ошибки включает подробности в скобках, если они есть", () => {
  assert.ok(roomError("ru", "signup_disabled").includes("Allow new users to sign up"));
  assert.ok(roomError("en", "anon_auth_failed", "HTTP 500 · boom").endsWith("(HTTP 500 · boom)"));
  assert.ok(!roomError("ru", "anon_disabled").includes("("));
});
