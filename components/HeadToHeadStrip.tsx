"use client";
// components/HeadToHeadStrip.tsx — «личные встречи» с ближайшим соперником: счёт за всю карьеру, серия, последние результаты.
// Одна и та же полоска в одиночной игре и в комнате.
import { useEffect, useState } from "react";
import { getRoomTheme } from "@/components/room/roomTheme";
import type { H2HSummary } from "@/lib/headToHead";

const COLOR = { W: "bg-emerald-500/90 text-white", D: "bg-slate-500/80 text-white", L: "bg-red-500/90 text-white" } as const;

export default function HeadToHeadStrip({ seasonId, club, opponent, locale, theme }: {
  seasonId: string; club: string; opponent: string; locale: "en" | "ru"; theme: string;
}) {
  const th = getRoomTheme(theme);
  const [s, setS] = useState<H2HSummary | null>(null);
  const ru = locale === "ru";

  useEffect(() => {
    let alive = true;
    setS(null);
    fetch(`/api/head-to-head?seasonId=${encodeURIComponent(seasonId)}&clubId=${encodeURIComponent(club)}&opponent=${encodeURIComponent(opponent)}`)
      .then(r => (r.ok ? r.json() : null)).then(d => { if (alive && d) setS(d); }).catch(() => {});
    return () => { alive = false; };
  }, [seasonId, club, opponent]);

  if (!s) return null;
  if (s.played === 0) {
    return <div className={`${th.card} px-4 py-3 text-sm ${th.muted}`}>{ru ? `Первая встреча с ${opponent}` : `First meeting with ${opponent}`}</div>;
  }
  const streakWord = s.streak && s.streak.n >= 2
    ? (ru ? { W: "побед", D: "ничьих", L: "поражений" }[s.streak.kind] : { W: "wins", D: "draws", L: "defeats" }[s.streak.kind])
    : null;
  return (
    <div className={`${th.card} px-4 py-3`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="mr-auto min-w-0">
          <p className={`${th.accent} text-[11px] font-black uppercase tracking-[0.2em]`}>{ru ? "Личные встречи" : "Head to head"} · {opponent}</p>
          <p className="text-sm font-bold">
            {ru ? `${s.wins} В · ${s.draws} Н · ${s.losses} П` : `${s.wins}W · ${s.draws}D · ${s.losses}L`}
            <span className={`${th.muted} font-normal`}> · {ru ? "голы" : "goals"} {s.gf}–{s.ga}</span>
            {streakWord && <span className={`${th.muted} font-normal`}> · {s.streak!.n} {streakWord} {ru ? "подряд" : "in a row"}</span>}
          </p>
        </div>
        <ul className="flex gap-1.5" aria-label={ru ? "Последние встречи" : "Last meetings"}>
          {s.last.map((m, i) => (
            <li key={i} title={`${m.competition}${m.round ? ` · ${m.round}` : ""} · ${m.home} ${m.homeGoals}–${m.awayGoals} ${m.away}${m.penalties ? (ru ? " (пен.)" : " (pens)") : ""}`}
              className={`${COLOR[m.result]} rounded-md w-7 h-7 flex items-center justify-center text-xs font-black cursor-default`}>
              {ru ? { W: "В", D: "Н", L: "П" }[m.result] : m.result}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
