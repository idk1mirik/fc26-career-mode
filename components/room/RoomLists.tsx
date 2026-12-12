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

  const Row = ({ left, sub, action, onClick }: { left: string; sub: string; action: string; onClick: () => void }) => (
    <li className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${th.chipOff}`}>
      <span className="font-mono font-black tracking-[0.2em]">{left}</span>
      <span className={`${th.muted} text-xs flex-1 truncate`}>{sub}</span>
      <button className={`${th.btn} !py-1.5 !px-4 text-sm`} onClick={onClick}>{action}</button>
    </li>
  );

  return (
    <div className="grid md:grid-cols-2 gap-5 mt-10 max-w-3xl mx-auto text-left">
      <section className={`${th.card} p-5`}>
        <h2 className={`${th.title} text-sm uppercase tracking-widest mb-3`}>{t.mineTitle}</h2>
        {mine === null ? <p className={`${th.muted} text-sm`}>{t.loading}</p> : mine.length === 0 ? <p className={`${th.muted} text-sm`}>{t.noneMine}</p> : (
          <ul className="space-y-2">{mine.map(m => <Row key={m.code} left={m.code} sub={`${m.clubId ?? m.nick} · ${m.leagueName ?? "—"} · ${statusText(m)}`} action={t.open} onClick={() => goMine(m)} />)}</ul>
        )}
      </section>
      <section className={`${th.card} p-5`}>
        <h2 className={`${th.title} text-sm uppercase tracking-widest mb-3`}>{t.openTitle}</h2>
        {open === null ? <p className={`${th.muted} text-sm`}>{t.loading}</p> : open.length === 0 ? <p className={`${th.muted} text-sm`}>{t.noneOpen}</p> : (
          <ul className="space-y-2">{open.map(r => (
            <Row key={r.code} left={r.code} action={t.join} onClick={() => router.push(`/multiplayer/${r.code}`)}
              sub={`${r.leagueName ?? "—"} · ${t.players(r.players, r.maxPlayers)}${r.hostNick ? ` · ${t.hostBy(r.hostNick)}` : ""} · ${r.status === "lobby" ? t.inLobby : t.inGame}`} />
          ))}</ul>
        )}
      </section>
    </div>
  );
}
