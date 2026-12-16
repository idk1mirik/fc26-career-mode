"use client";
// components/room/RoomTourBar.tsx — панель общего хода на игровом экране комнаты:
// кто готов, таймер, кнопка «Готов». Состав и тактика сохраняются на сервере в момент нажатия.
import RoomSeasonSummary from "./RoomSeasonSummary";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getRoom, roomError } from "@/lib/i18nRoom";
import { getRoomTheme } from "./roomTheme";
import type { useRoomTour } from "@/lib/useRoomTour";
import type { Locale } from "@/lib/i18n";

export default function RoomTourBar({ tour, roomCode, locale, theme, canReady, onToggle, soundOn, onToggleSound }: {
  tour: ReturnType<typeof useRoomTour>; roomCode: string; locale: Locale; theme: string; canReady: boolean; onToggle: () => void;
  soundOn?: boolean; onToggleSound?: () => void;
}) {
  const t = getRoom(locale);
  const th = getRoomTheme(theme);
  const router = useRouter();
  const st = tour.state;
  // Новая комната готова — переезжаем: лобби новой комнаты само настроит карьеру и откроет игру
  const nextCode = st?.me.nextRoomCode ?? null;
  useEffect(() => { if (nextCode) router.push(`/multiplayer/${nextCode}`); }, [nextCode, router]);
  if (!st) return <div className={`${th.card} p-4 mb-4 text-sm ${th.muted}`}>{tour.error ? roomError(locale, tour.error) : t.loading}</div>;

  const members = st.members;
  // Менеджеры без матча в ближайшем событии (кубковый раунд, где они не играют) ждать не должны
  const involvedSet = st.room.nextInvolved ? new Set(st.room.nextInvolved.map(c => c.toLowerCase())) : null;
  const hasMatch = (m: { clubId: string | null }) => !involvedSet || involvedSet.has((m.clubId ?? "").toLowerCase());
  const needed = members.filter(hasMatch);
  const readyCount = needed.filter(m => m.tickReady).length;
  const running = st.room.tickState !== "idle";          // ход играется или идёт перерыв живого матча
  const halftime = st.room.tickState === "halftime";
  const finished = st.room.seasonFinished;
  const isHost = !!st.me.isHost;

  return (
    <div className={`${th.card} p-4 mb-5`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className={`${th.accent} text-xs font-black uppercase tracking-[0.25em]`}>{t.tour.step(st.room.tickNo + 1)} · {roomCode}</p>
          <p className="text-sm font-bold">
            {finished ? t.tour.finished : halftime ? t.live.halftime : running ? t.tour.playing : t.tour.waiting(readyCount, needed.length)}
          </p>
        </div>
        {finished && (
          <button className={th.btn} disabled={tour.busy || !!nextCode} onClick={() => tour.startNextSeason()}>
            {nextCode ? t.tour.movingOn : t.tour.nextSeason}
          </button>
        )}
        {!finished && (
          <button className={th.btn} disabled={tour.busy || running || (!canReady && !tour.me?.tickReady)} onClick={onToggle}
            title={!canReady ? t.tour.notReadyHint : undefined}>
            {tour.me?.tickReady ? t.tour.cancel : t.tour.imReady}
          </button>
        )}
        {isHost && !finished && (!running || halftime) && (
          <button className={th.btnGhost} disabled={tour.busy} onClick={() => tour.forceTick()} title={t.tour.forceHint}>{t.tour.force}</button>
        )}
        {onToggleSound && (
          <button className={th.btnGhost} onClick={onToggleSound} title={soundOn ? t.alerts.soundOn : t.alerts.soundOff} aria-label={soundOn ? t.alerts.soundOn : t.alerts.soundOff}>{soundOn ? "🔔" : "🔕"}</button>
        )}
        <Link href={`/multiplayer/${roomCode}?stay=1`} className={th.btnGhost}>{t.tour.lobby}</Link>
      </div>
      {finished && st.room.seasonId && <RoomSeasonSummary seasonId={st.room.seasonId} members={members} theme={theme} t={t} />}
      {!finished && needed.length > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden" style={{ background: `${th.hex}22`, borderRadius: th.pill === "rounded-none" ? 0 : 999 }}>
          <div className="h-full transition-all duration-500" style={{ width: `${Math.round((readyCount / needed.length) * 100)}%`, background: th.hex, boxShadow: `0 0 10px ${th.hex}` }} />
        </div>
      )}
      <ul className="flex flex-wrap gap-2 mt-3">
        {members.map(m => (
          <li key={m.id} className={`text-xs border pl-1 pr-3 py-1 flex items-center gap-1.5 ${th.pill} ${m.tickReady ? th.chipOn : th.chipOff} ${m.id === tour.me?.id ? th.mine : ""}`}>
            <span className={`w-5 h-5 flex items-center justify-center text-[10px] font-black shrink-0 ${th.avatar}`}>{(m.nick || "?")[0].toUpperCase()}</span>
            {m.tickReady ? "✓ " : ""}{m.nick}{m.clubId ? ` · ${m.clubId}` : ""}{!hasMatch(m) ? ` · ${t.tour.noMatch}` : ""}
          </li>
        ))}
      </ul>
      {!finished && <p className={`${th.muted} text-[11px] mt-2`}>{t.tour.saveNote}</p>}
      {tour.error && <p className="text-red-400 text-xs mt-2">{roomError(locale, tour.error)}</p>}
    </div>
  );
}
