"use client";
// components/room/RoomSeasonSummary.tsx — итоги сезона комнаты: чемпион и места всех менеджеров.
import { useEffect, useState } from "react";
import { getClubLogo } from "@/lib/images";
import { UI, uiTheme } from "@/constants/uiTokens";
import type { RoomCopy } from "@/lib/i18nRoom";
import type { TourMember } from "@/lib/useRoomTour";

type Row = { club_id: string; points: number; gf: number; ga: number };

export default function RoomSeasonSummary({ seasonId, members, theme, t }: { seasonId: string; members: TourMember[]; theme: string; t: RoomCopy }) {
  const ui = UI[uiTheme(theme)];
  const th = uiTheme(theme);
  const [loaded, setLoaded] = useState<{ id: string; rows: Row[] } | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`/api/standings?seasonId=${encodeURIComponent(seasonId)}`)
      .then(r => (r.ok ? r.json() : []))
      .then((rows: Row[]) => { if (!off) setLoaded({ id: seasonId, rows: Array.isArray(rows) ? rows : [] }); })
      .catch(() => { if (!off) setLoaded({ id: seasonId, rows: [] }); });
    return () => { off = true; };
  }, [seasonId]);

  const rows = loaded && loaded.id === seasonId ? loaded.rows : null;
  if (!rows) return <p className={`${ui.muted} text-xs mt-4`}>{t.summary.loading}</p>;
  if (!rows.length) return null;
  const champ = rows[0];
  const mine = members.map(m => ({ m, idx: rows.findIndex(r => r.club_id === m.clubId) })).filter(x => x.idx >= 0).sort((a, b) => a.idx - b.idx);
  const gd = (r: Row) => (r.gf ?? 0) - (r.ga ?? 0);
  const gold = th === "classic" ? "#fbbf24" : th === "aurora" ? "#ec4899" : "#e879f9";

  return (
    <div className="mt-4 pk-in">
      <div className={`${ui.eyebrow} mb-2`}>{th === "maleficent" ? `// ${t.summary.title.toUpperCase().replace(/\s+/g, "_")}.exe` : th === "aurora" ? `✦ ${t.summary.title}` : `// ${t.summary.title}`}</div>
      <div className="relative overflow-hidden p-4 flex items-center gap-4 flex-wrap" style={{ border: `1px solid ${gold}66`, borderRadius: th === "maleficent" ? 0 : 24, background: `linear-gradient(120deg, ${gold}22, transparent 70%)`, boxShadow: `0 0 26px ${gold}22` }}>
        <span className="text-4xl" aria-hidden>🏆</span>
        <img src={getClubLogo(champ.club_id) || "/logo.png"} alt="" className="w-14 h-14 object-contain" />
        <div className="min-w-0 flex-1">
          <div className={ui.sub}>{t.summary.champion}</div>
          <div className={`${ui.name} text-xl leading-tight`}>{champ.club_id}</div>
          <div className={`${ui.muted} text-xs mt-0.5`}>{champ.points} {t.summary.pts} · {t.summary.gd} {gd(champ) > 0 ? "+" : ""}{gd(champ)}</div>
        </div>
      </div>
      {mine.length > 0 && (
        <div className="mt-3">
          <div className={`${ui.sub} mb-2`}>{t.summary.managers}</div>
          <ul className="space-y-2">
            {mine.map(({ m, idx }) => (
              <li key={m.id} className={`flex items-center gap-3 px-3 py-2.5 ${ui.row}`}>
                <span className={`w-9 h-9 flex items-center justify-center font-black text-sm shrink-0 ${ui.avatar}`}>{m.nick[0]?.toUpperCase()}</span>
                <img src={getClubLogo(m.clubId ?? "") || "/logo.png"} alt="" className="w-6 h-6 object-contain" />
                <div className="min-w-0 flex-1">
                  <div className={`${ui.name} text-sm truncate`}>{m.nick}</div>
                  <div className={`${ui.muted} text-[11px] truncate`}>{m.clubId}</div>
                </div>
                <div className="text-right">
                  <div className="font-black text-sm" style={{ color: idx === 0 ? gold : undefined }}>{t.summary.place(idx + 1)}</div>
                  <div className={`${ui.muted} text-[11px]`}>{rows[idx].points} {t.summary.pts}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
