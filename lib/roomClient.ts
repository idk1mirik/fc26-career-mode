"use client";
// lib/roomClient.ts — браузерная часть комнат: анонимная сессия Supabase + вызовы /api/rooms/**.
// Отдельный клиент со своим storageKey, чтобы не пересекаться с lib/supabase.ts.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { classifyAuthError } from "@/lib/roomAuthError";

let client: SupabaseClient | null = null;

export function roomSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { storageKey: "fc26-room-auth", persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

/** Токен анонимной сессии; при первом заходе создаёт сессию (ник вводится отдельно, в комнате). */
export async function ensureSession(): Promise<string> {
  const sb = roomSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.access_token;
  let res: Awaited<ReturnType<typeof sb.auth.signInAnonymously>>;
  try { res = await sb.auth.signInAnonymously(); }
  catch { throw new RoomApiError(0, "network"); }
  const { data: d, error } = res;
  if (error || !d.session) {
    console.error("[rooms] anonymous sign-in failed:", error);
    const c = classifyAuthError(error as any);
    throw new RoomApiError(c.code === "network" ? 0 : Number((error as any)?.status) || 401, c.code, c.detail);
  }
  return d.session.access_token;
}

export class RoomApiError extends Error {
  /** detail — технические подробности (например, ответ Supabase при входе), показываются рядом с понятным текстом. */
  constructor(public status: number, public code: string, public detail?: string) { super(code); }
}

export async function roomApi<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await ensureSession();
  let res: Response;
  try {
    res = await fetch(`/api/rooms${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new RoomApiError(0, "network");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new RoomApiError(res.status, json?.error || "server_error");
  return json as T;
}

export const NICK_STORAGE_KEY = "fc26-mp-nick";
