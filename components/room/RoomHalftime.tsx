"use client";
// components/room/RoomHalftime.tsx — перерыв живого матча в комнате: счёт и события первого тайма, замены и тактика на второй.
// Приказы уходят на сервер и скрыты от соперника; второй тайм начинается, когда готовы все участвующие или вышло время.
import { useEffect, useMemo, useState } from "react";
import { getRoom, roomError } from "@/lib/i18nRoom";
import { getRoomTheme } from "./roomTheme";
import { formatMmSs, type LivePublic, type LiveOrders, type LightPlayer } from "@/lib/useRoomTour";
import { TACTICS } from "@/lib/tactics";
import { MAX_TOTAL_SUBS } from "@/lib/liveMatch";
import type { Locale } from "@/lib/i18n";

const ICON: Record<string, string> = { goal: "⚽", yellow: "🟨", red: "🟥", substitution: "🔁", injury: "🩹" };
const low = (s: string) => s.toLowerCase();

export default function RoomHalftime({ live, myClub, defaultTactic, locale, theme, secondsLeft, busy, error, onSubmit }: {
  live: LivePublic; myClub: string; defaultTactic: string; locale: Locale; theme: string; secondsLeft: number | null; busy: boolean; error: string;
  onSubmit: (orders: LiveOrders, ready: boolean) => Promise<void>;
}) {
  const t = getRoom(locale);
  const th = getRoomTheme(theme);
  const match = live.matches.find(m => m.humanClubs.some(c => low(c) === low(myClub)));
  const [tactic, setTactic] = useState(defaultTactic || "Balanced");
  const [subs, setSubs] = useState<{ outId: string; inId: string }[]>([]);
  const iAmReady = !!live.ready[Object.keys(live.ready).find(c => low(c) === low(myClub)) ?? ""];

  // Новый матч — чистые приказы
  const key = match?.key;
  useEffect(() => { setSubs([]); setTactic(defaultTactic || "Balanced"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const side = match && low(match.home) === low(myClub) ? "home" : "away";
  const on: LightPlayer[] = match ? (side === "home" ? match.view.homeOn : match.view.awayOn) : [];
  const bench: LightPlayer[] = match ? (side === "home" ? match.view.homeBench : match.view.awayBench) : [];
  const used = match ? match.events.filter(e => e.type === "substitution" && e.team === side).length : 0;
  const left = Math.max(0, MAX_TOTAL_SUBS - used);
  const tactics = useMemo(() => Object.keys(TACTICS), []);

  if (!match) return <div className={`${th.card} p-3 mb-5 text-sm ${th.muted}`}>{t.live.othersPlaying}</div>;

  const chosenOut = new Set(subs.map(s => s.outId)), chosenIn = new Set(subs.map(s => s.inId));
  const setSub = (i: number, patch: Partial<{ outId: string; inId: string }>) => setSubs(subs.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const complete = subs.filter(s => s.outId && s.inId);
  const submit = (ready: boolean) => onSubmit({ tactic, subs: complete }, ready);
  const showEvents = match.events.filter(e => ICON[e.type]);
  const nameOf = (club: string) => club;

  return (
    <div className={`${th.card} p-4 mb-5`}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="mr-auto">
          <p className={`${th.accent} text-xs font-black uppercase tracking-[0.25em]`}>{t.live.title} · {t.live.halftime}</p>
          <p className="text-lg font-black">{nameOf(match.home)} {match.score.home}–{match.score.away} {nameOf(match.away)}</p>
          <p className={`${th.muted} text-xs`}>{match.competitionName}{match.roundName ? ` · ${match.roundName}` : ""}</p>
        </div>
        {secondsLeft !== null && <span className={`font-mono text-lg ${secondsLeft <= 10 ? "text-red-400" : th.muted}`}>{formatMmSs(secondsLeft)}</span>}
      </div>

      <ul className="text-sm space-y-0.5 mb-4">
        {showEvents.length === 0 && <li className={th.muted}>{t.live.noEvents}</li>}
        {showEvents.map((e, i) => (
          <li key={i} className={e.team === side ? "font-semibold" : th.muted}>{e.minute}′ {ICON[e.type]} {e.player}{e.player2 ? ` → ${e.player2}` : ""}</li>
        ))}
      </ul>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className={`${th.muted} text-xs block mb-1`}>{t.live.tactic}</label>
          <select value={tactic} onChange={e => setTactic(e.target.value)} disabled={iAmReady || busy} className={`${th.input} w-full !py-2 text-sm`}>
            {tactics.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className={`${th.muted} text-xs`}>{t.live.subsTitle} · {t.live.subsLeft(Math.max(0, left - subs.length))}</span>
            <button className={th.btnGhost + " !py-1 !px-3 text-xs"} disabled={iAmReady || busy || subs.length >= left} onClick={() => setSubs([...subs, { outId: "", inId: "" }])}>{t.live.addSub}</button>
          </div>
          <div className="space-y-2">
            {subs.map((s, i) => (
              <div key={i} className="flex gap-2 items-center">
                <select value={s.outId} onChange={e => setSub(i, { outId: e.target.value })} disabled={iAmReady || busy} className={`${th.input} flex-1 !py-1.5 text-xs`}>
                  <option value="">{t.live.out}</option>
                  {on.filter(p => p.id === s.outId || !chosenOut.has(p.id)).map(p => <option key={p.id} value={p.id}>{p.position} {p.name} · {p.overall}</option>)}
                </select>
                <span>→</span>
                <select value={s.inId} onChange={e => setSub(i, { inId: e.target.value })} disabled={iAmReady || busy} className={`${th.input} flex-1 !py-1.5 text-xs`}>
                  <option value="">{t.live.inn}</option>
                  {bench.filter(p => p.id === s.inId || !chosenIn.has(p.id)).map(p => <option key={p.id} value={p.id}>{p.position} {p.name} · {p.overall}</option>)}
                </select>
                <button className={th.btnDanger} disabled={iAmReady || busy} onClick={() => setSubs(subs.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button className={th.btn} disabled={busy} onClick={() => submit(!iAmReady)}>{iAmReady ? t.live.notReady : t.live.ready}</button>
        <ul className="flex flex-wrap gap-2">
          {live.involved.map(c => (
            <li key={c} className={`text-xs rounded-full border px-3 py-1 ${live.ready[c] ? th.chipOn : th.chipOff}`}>{live.ready[c] ? "✓ " : ""}{c}</li>
          ))}
        </ul>
      </div>
      {iAmReady && <p className={`${th.muted} text-xs mt-2`}>{t.live.waiting}</p>}
      <p className={`${th.muted} text-[11px] mt-1`}>{t.live.secret}</p>
      {error && <p className="text-red-400 text-xs mt-2">{roomError(locale, error)}</p>}
    </div>
  );
}
