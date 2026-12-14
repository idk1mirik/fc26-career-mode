"use client";
// components/room/RoomLists.tsx — «Твои комнаты» (вернуться в игру без кода) и «Открытые комнаты» (войти без кода) на странице мультиплеера.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getRoom } from "@/lib/i18nRoom";
import { getRoomTheme } from "./roomTheme";
import { roomApi } from "@/lib/roomClient";
import type { Locale } from "@/lib/i18n";

interface Open { code: string; status: string; leagueName: string | null; players: number; maxPlayers: number; hostNick: string | null; seasonFinished: boolean }
interface Mine { code: string; status: string; leagueName: string | null; nick: string; clubId: string | null; seasonFinished: boolean; nextRoomCode: string | null }

export default function RoomLists({ theme, locale }: { theme: string; locale: Locale }) {
  const t = getRoom(locale).lists;
  const th = getRoomTheme(theme);
  const router = useRouter();
  const [open, setOpen] = useState<Open[] | null>(null);
  const [mine, setMine] = useState<Mine[] | null>(null);

  useEffect(() => {
    let alive = true;
    const loadOpen = () => fetch("/api/rooms/public", { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(d => { if (alive) setOpen(d?.rooms ?? []); }).catch(() => { if (alive) setOpen([]); });
    loadOpen();
    const timer = setInterval(loadOpen, 10_000);
    // «Твои комнаты» — только если анонимная сессия уже есть: просто зайдя на страницу, пользователя в Supabase не создаём
    let hasSession = false;
    try { hasSession = !!localStorage.getItem("fc26-room-auth"); } catch { /* нет доступа к хранилищу */ }
    if (hasSession) roomApi<{ rooms: Mine[] }>("/mine").then(d => { if (alive) setMine(d.rooms); }).catch(() => { if (alive) setMine([]); });
    else setMine([]);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  const statusText = (m: Mine) => (m.nextRoomCode ? t.moved : m.status === "lobby" ? t.inLobby : m.seasonFinished ? t.seasonDone : t.inGame);
  const goMine = (m: Mine) => router.push(`/multiplayer/${m.nextRoomCode ?? m.code}`);

  const Row = ({ left, sub, action, onClick, live }: { left: string; sub: string; action: string; onClick: () => void; live?: boolean }) => (
    <li className={`flex items-center gap-3 px-3 py-2.5 transition-transform hover:-translate-y-0.5 ${th.row}`}>
      <span className="relative shrink-0">
        <span className={`block px-2.5 py-1.5 font-mono font-black tracking-[0.2em] text-sm ${th.avatar}`} style={{ borderRadius: th.pill === "rounded-none" ? 0 : 12 }}>{left}</span>
        {live != null && <span className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${live ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />}
      </span>
      <span className={`${th.muted} text-xs flex-1 min-w-0 line-clamp-2`}>{sub}</span>
      <button className={`${th.btn} !py-2 !px-4 !text-[11px] shrink-0`} onClick={onClick}>{action}</button>
    </li>
  );
  const skeleton = (
    <ul className="space-y-2">{[0, 1].map(i => <li key={i} className={`h-[52px] animate-pulse ${th.row}`} />)}</ul>
  );

  return (
    <div className="grid md:grid-cols-2 gap-5 mt-10 max-w-3xl mx-auto text-left">
      <section className={`${th.card} p-5`}>
        <h2 className={`${th.head} text-2xl leading-none mb-4`} style={{ fontFamily: th.headFont }}>{t.mineTitle}</h2>
        {mine === null ? skeleton : mine.length === 0 ? <p className={`${th.muted} text-sm`}>{t.noneMine}</p> : (
          <ul className="space-y-2">{mine.map(m => <Row key={m.code} live={m.status === "lobby" ? false : true} left={m.code} sub={`${m.clubId ?? m.nick} · ${m.leagueName ?? "—"} · ${statusText(m)}`} action={t.open} onClick={() => goMine(m)} />)}</ul>
        )}
      </section>
      <section className={`${th.card} p-5`}>
        <h2 className={`${th.head} text-2xl leading-none mb-4`} style={{ fontFamily: th.headFont }}>{t.openTitle}</h2>
        {open === null ? skeleton : open.length === 0 ? <p className={`${th.muted} text-sm`}>{t.noneOpen}</p> : (
          <ul className="space-y-2">{open.map(r => (
            <Row key={r.code} live={r.status !== "lobby"} left={r.code} action={t.join} onClick={() => router.push(`/multiplayer/${r.code}`)}
              sub={`${r.leagueName ?? "—"} · ${t.players(r.players, r.maxPlayers)}${r.hostNick ? ` · ${t.hostBy(r.hostNick)}` : ""} · ${r.status === "lobby" ? t.inLobby : t.inGame}`} />
          ))}</ul>
        )}
      </section>
    </div>
  );
}
