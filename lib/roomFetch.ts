"use client";
// lib/roomFetch.ts — в комнате все запросы к /api/** должны нести токен игрока (анонимная сессия Supabase):
// сервер по нему решает, чей это клуб (lib/actor.ts). Вместо правки десятков мест с fetch подменяем window.fetch один раз:
// если сессия комнаты есть — добавляем Authorization к запросам на собственные /api/.
import { roomSupabase } from "@/lib/roomClient";

const SESSION_KEY = "fc26-room-auth";
let installed = false;

export function installRoomFetch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : null; // Request-объекты не трогаем
      const isOwnApi = !!url && (url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`));
      if (isOwnApi && localStorage.getItem(SESSION_KEY)) {
        const headers = new Headers(init?.headers);
        if (!headers.has("authorization")) {
          const { data } = await roomSupabase().auth.getSession();   // сам обновляет истёкший токен
          if (data.session) headers.set("authorization", `Bearer ${data.session.access_token}`);
        }
        return original(input, { ...init, headers });
      }
    } catch { /* без токена сервер ответит 401 только для сезонов комнат */ }
    return original(input, init);
  };
}
