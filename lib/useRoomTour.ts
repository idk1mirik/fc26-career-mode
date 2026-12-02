"use client";
// lib/useRoomTour.ts — состояние общего хода комнаты для игрового экрана: кто готов, сколько времени осталось,
// автоматический запуск хода по таймеру. Realtime ускоряет обновления, опрос раз в 4 секунды — страховка.
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ensureSession, roomApi, roomSupabase } from "@/lib/roomClient";
import type { ChatMsg } from "@/components/room/RoomChat";

export interface LightPlayer { id: string; name: string; position: string; overall: number; fitness: number }
export interface LiveEventLite { minute: number; type: string; team: "home" | "away"; player?: string; player2?: string }
export interface LiveMatchPublic {
  key: string; kind: "league" | "cup"; competitionName: string; roundName: string | null; home: string; away: string; humanClubs: string[];
  events: LiveEventLite[]; score: { home: number; away: number };
  view: { homeOn: LightPlayer[]; homeBench: LightPlayer[]; awayOn: LightPlayer[]; awayBench: LightPlayer[] };
}
export interface LivePublic { eventKind: "league" | "cup"; involved: string[]; ready: Record<string, boolean>; matches: LiveMatchPublic[] }
export interface LiveOrders { tactic: string; subs: { outId: string; inId: string }[] }

export interface TourMember { id: string; nick: string; clubId: string | null; tickReady: boolean; isHost: boolean }
export interface TourState {
  room: { id: string; code: string; status: string; seasonId: string | null; tickNo: number; tickState: "idle" | "running" | "halftime"; liveSeconds: number; nextInvolved: string[] | null; live: LivePublic | null; tickDeadline: string | null; tickSeconds: number; seasonFinished: boolean; matchday: number | null };
  serverNow: string;
  members: TourMember[];
  messages: ChatMsg[];
  me: { memberId: string; isHost: boolean; nextRoomCode: string | null };
}
export interface RoomSetup { tactic: string; lineupIds: string[]; layout: unknown }

export function formatMmSs(sec: number): string {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function mergeMessages(prev: ChatMsg[], next: ChatMsg[]): ChatMsg[] {
  const map = new Map<number, ChatMsg>();
  for (const m of prev) map.set(m.id, m);
  for (const m of next) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.id - b.id).slice(-200);
}

export function useRoomTour(code: string | null) {
  const [state, setState] = useState<TourState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const skew = useRef(0);
  const expiredFor = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!code) return;
    try {
      const s = await roomApi<TourState>(`/${code}/state`);
      skew.current = Date.parse(s.serverNow) - Date.now();
      setState(s); setError("");
      setMessages(prev => mergeMessages(prev, s.messages ?? []));
    } catch (e: any) { setError(e?.code ?? "server_error"); }
  }, [code]);
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);

  const roomId = state?.room.id;
  useEffect(() => { if (code) load(); }, [code, load]);

  useEffect(() => {
    if (!code || !roomId) return;
    const sb = roomSupabase();
    let cancelled = false; let ch: RealtimeChannel | null = null; let timer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => { clearTimeout(timer); timer = setTimeout(() => loadRef.current(), 250); };
    (async () => {
      try {
        const token = await ensureSession(); if (cancelled) return;
        sb.realtime.setAuth(token);
        ch = sb.channel(`tour:${roomId}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, refetch)
          .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, refetch)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` },
            (p: any) => { if (p?.new?.id) setMessages(prev => mergeMessages(prev, [p.new as ChatMsg])); })
          .subscribe();
      } catch { /* остаётся опрос */ }
    })();
    const poll = setInterval(() => { if (!document.hidden) loadRef.current(); }, 4000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { cancelled = true; clearTimeout(timer); clearInterval(poll); clearInterval(clock); if (ch) sb.removeChannel(ch); };
  }, [code, roomId]);

  const deadline = state?.room.tickDeadline ? Date.parse(state.room.tickDeadline) : null;
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - (now + skew.current)) / 1000)) : null;
  const me = state?.members.find(m => m.id === state.me.memberId) ?? null;

  // Время вышло — просим сервер сыграть ход (любой клиент; сервер сам проверит дедлайн и сыграет ровно один раз)
  useEffect(() => {
    if (!code || !state || state.room.seasonFinished || state.room.tickState === "running" || secondsLeft !== 0) return;
    if (expiredFor.current === state.room.tickNo) return;
    expiredFor.current = state.room.tickNo;
    const t = setTimeout(async () => {
      try { await roomApi(`/${code}/tour/expire`, { body: {} }); } catch { /* уже сыгран или рано — подхватит опрос */ }
      loadRef.current();
    }, Math.random() * 1500);
    return () => clearTimeout(t);
  }, [code, state, secondsLeft]);

  const setReady = useCallback(async (ready: boolean, setup?: RoomSetup) => {
    if (!code) return;
    setBusy(true); setError("");
    try { await roomApi(`/${code}/tour/ready`, { body: { ready, setup } }); }
    catch (e: any) { setError(e?.code ?? "server_error"); }
    finally { await loadRef.current(); setBusy(false); }
  }, [code]);

  // Чат комнаты прямо в игре
  const sendMessage = useCallback(async (body: string) => { if (code) await roomApi(`/${code}/messages`, { body: { body } }); }, [code]);

  // Приказы на перерыв живого матча: тактика и замены; ready — «готов, играем второй тайм»
  const submitOrders = useCallback(async (orders: LiveOrders, ready: boolean) => {
    if (!code) return;
    setBusy(true); setError("");
    try { await roomApi(`/${code}/live/orders`, { body: { ...orders, ready } }); }
    catch (e: any) { setError(e?.code ?? "server_error"); }
    finally { await loadRef.current(); setBusy(false); }
  }, [code]);

  // Сезон закончен: запускаем переход комнаты на новый сезон (любой участник; повтор безопасен)
  const startNextSeason = useCallback(async () => {
    if (!code) return;
    setBusy(true); setError("");
    try { await roomApi(`/${code}/next-season`, { body: {} }); }
    catch (e: any) { setError(e?.code ?? "server_error"); }
    finally { await loadRef.current(); setBusy(false); }
  }, [code]);

  return { state, me, messages, sendMessage, secondsLeft, busy, error, setReady, submitOrders, startNextSeason, reload: load };
}
