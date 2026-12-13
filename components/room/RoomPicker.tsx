"use client";
// components/room/RoomPicker.tsx
//
// Выбор лиги и клуба в лобби мультиплеера — в том же стиле, что и одиночный режим
// (app/leagues, app/league/[id]), но отдельно под каждую тему: classic / aurora / maleficent.
//   • LeagueSelector — «текущая лига» + сетка карточек лиг (для хоста);
//   • ClubSelector   — карточки клубов (OVR, бюджет, свободен / занят / мой) + баннер «Случайный клуб»;
//   • SettingTile    — переключатели настроек комнаты (живые матчи, случайные клубы, открытая комната);
//   • PickSection    — рамка секции с заголовком в голосе темы.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { getClubLogo } from "@/lib/images";
import { getLeagueLogo } from "@/data/leagueLogos";
import { getLeagueTheme, getOverallColor } from "@/constants/themes";
import { useClubColor } from "@/app/hooks/useClubColor";
import { normalizeName } from "@/lib/normalize";
import { ThemedSelect } from "@/components/ThemedSelect";
import { loadLeagueClubStats, type ClubStat } from "@/lib/clubStats";
import type { RoomCopy } from "@/lib/i18nRoom";

type PT = "classic" | "aurora" | "maleficent";
const key = (t: string): PT => (t === "aurora" || t === "maleficent" ? t : "classic");

// ─── ОФОРМЛЕНИЕ ПО ТЕМАМ (те же приёмы, что на страницах одиночной игры) ─────────
const UI = {
  classic: {
    panel: "bg-slate-950/70 border border-white/[0.06] rounded-[28px]",
    eyebrow: "text-emerald-400 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "uppercase italic text-white font-black leading-none",
    hStyle: { fontFamily: "'Bebas Neue',sans-serif" } as CSSProperties,
    card: "bg-slate-950 border border-white/[0.06] rounded-[24px]",
    cardHover: "hover:border-white/25 hover:-translate-y-0.5",
    name: "uppercase italic font-black text-white",
    sub: "text-white/30 uppercase tracking-[0.3em] text-[9px] font-bold font-mono",
    chip: "bg-white/[0.04] border border-white/[0.08] text-slate-300 rounded-xl",
    input: "bg-slate-950 border border-white/[0.08] text-white placeholder-slate-600 rounded-2xl font-mono",
    ghost: "border border-white/10 bg-white/[0.04] text-white/60 hover:bg-white/[0.09] hover:text-white rounded-2xl font-mono text-xs uppercase tracking-widest",
    ghostOn: "border border-emerald-400/50 bg-emerald-500/15 text-emerald-300 rounded-2xl font-mono text-xs uppercase tracking-widest",
    logoR: 18, logoBg: "rgba(255,255,255,0.06)", logoBd: "1px solid rgba(255,255,255,0.10)",
    muted: "text-white/35 font-mono", text: "text-white", accent: "#34d399", divider: "border-white/5",
  },
  aurora: {
    panel: "bg-white/70 border-2 border-pink-100 rounded-[32px] shadow-[0_4px_20px_rgba(236,72,153,0.07)]",
    eyebrow: "text-violet-500 text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "font-black leading-none text-transparent bg-clip-text",
    hStyle: { fontFamily: "'Fraunces',serif", backgroundImage: "linear-gradient(135deg,#a855f7,#ec4899)" } as CSSProperties,
    card: "bg-white border-2 border-pink-100 rounded-[28px] shadow-[0_4px_16px_rgba(236,72,153,0.06)]",
    cardHover: "hover:border-pink-300 hover:-translate-y-0.5",
    name: "font-black text-pink-950",
    sub: "text-pink-800/50 uppercase tracking-widest text-[9px] font-bold",
    chip: "bg-pink-50 border border-pink-100 text-pink-800 rounded-xl",
    input: "bg-white border-2 border-pink-100 text-pink-950 placeholder-pink-300 rounded-2xl",
    ghost: "border-2 border-violet-200 bg-white/60 text-violet-600 hover:bg-violet-50 rounded-2xl text-sm font-bold",
    ghostOn: "border-2 border-pink-300 bg-gradient-to-r from-pink-100 to-violet-100 text-violet-700 rounded-2xl text-sm font-bold",
    logoR: 18, logoBg: "rgba(255,255,255,0.9)", logoBd: "2px solid rgba(236,72,153,0.12)",
    muted: "text-pink-900/45", text: "text-pink-950", accent: "#a855f7", divider: "border-pink-100",
  },
  maleficent: {
    panel: "bg-black/80 border border-purple-900/50 rounded-none",
    eyebrow: "text-fuchsia-500/60 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "font-black leading-none text-transparent bg-clip-text uppercase tracking-wider",
    hStyle: { fontFamily: "'Share Tech Mono',monospace", backgroundImage: "linear-gradient(180deg,#e879f9,#a855f7,#7c3aed)" } as CSSProperties,
    card: "bg-black border border-purple-950/60 rounded-none",
    cardHover: "hover:border-purple-600/60 hover:-translate-y-0.5",
    name: "uppercase font-black text-fuchsia-400 font-mono tracking-wide",
    sub: "text-purple-500/40 uppercase tracking-[0.3em] text-[9px] font-bold font-mono",
    chip: "bg-purple-950/30 border border-purple-900/40 text-purple-300 rounded-none font-mono",
    input: "bg-black/60 border border-purple-900/40 text-fuchsia-400 placeholder-purple-900 rounded-none font-mono",
    ghost: "border border-purple-900/60 bg-black/60 text-purple-400 hover:border-fuchsia-500 hover:text-fuchsia-400 font-mono text-xs uppercase tracking-widest rounded-none",
    ghostOn: "border border-fuchsia-500 bg-fuchsia-950/40 text-fuchsia-300 font-mono text-xs uppercase tracking-widest rounded-none",
    logoR: 0, logoBg: "rgba(88,28,135,0.15)", logoBd: "1px solid rgba(168,85,247,0.20)",
    muted: "text-purple-400/50 font-mono", text: "text-purple-100", accent: "#e879f9", divider: "border-purple-900/30",
  },
} as const;

/** Шрифты и анимации пикера. Рендерится один раз на странице лобби. */
export function PickerStyles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Fraunces:opsz,wght@9..144,900&family=Share+Tech+Mono&display=swap');
      @keyframes pkIn   { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:none} }
      @keyframes pkDice { 0%,100%{transform:rotate(-9deg) translateY(0)} 50%{transform:rotate(9deg) translateY(-4px)} }
      @keyframes pkReel { 0%{transform:translateY(-16px);opacity:.15;filter:blur(3px)} 55%{opacity:1;filter:blur(0)} 100%{transform:translateY(16px);opacity:.15;filter:blur(3px)} }
      @keyframes pkPop  { 0%{transform:scale(.6);opacity:0} 60%{transform:scale(1.14)} 100%{transform:scale(1);opacity:1} }
      @keyframes pkShine{ 0%{background-position:-220% 0} 100%{background-position:220% 0} }
      .pk-in { animation: pkIn .45s cubic-bezier(.16,1,.3,1) both; }
    `}</style>
  );
}

// ─── МЕЛКИЕ ДЕТАЛИ ──────────────────────────────────────────────────────────────
function LogoBox({ th, src, alt = "", size, glow }: { th: PT; src: string; alt?: string; size: number; glow?: string }) {
  const ui = UI[th];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  return (
    <div className="flex items-center justify-center shrink-0"
      style={{ width: size, height: size, borderRadius: th === "maleficent" ? 0 : Math.round(size * 0.28), background: ui.logoBg, border: ui.logoBd, boxShadow: glow ? `0 0 20px ${glow}28` : undefined }}>
      {failed
        ? <span style={{ fontSize: size * 0.4, fontWeight: 900, opacity: 0.3 }}>{(alt || "?")[0]?.toUpperCase()}</span>
        : <img src={src} alt={alt} loading="lazy" onError={() => setFailedSrc(src)}
            style={{ width: size * 0.7, height: size * 0.7, objectFit: "contain", filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.35))" }} />}
    </div>
  );
}

function Hairline({ th, color }: { th: PT; color: string }) {
  if (th !== "maleficent") return null;
  return <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg,transparent,${color}60,transparent)` }} />;
}

function Switch({ th, on, disabled, onClick }: { th: PT; on: boolean; disabled?: boolean; onClick?: () => void }) {
  const track =
    th === "classic" ? (on ? "bg-emerald-500" : "bg-white/10")
      : th === "aurora" ? (on ? "bg-gradient-to-r from-pink-400 to-violet-500" : "bg-pink-100")
        : (on ? "bg-fuchsia-600 border border-fuchsia-400" : "bg-purple-950 border border-purple-800");
  const radius = th === "maleficent" ? "rounded-none" : "rounded-full";
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onClick}
      className={`relative w-14 h-7 shrink-0 transition-colors duration-200 ${track} ${radius} ${disabled ? "opacity-60 cursor-default" : "cursor-pointer"}`}>
      <span className={`absolute top-0.5 w-6 h-6 bg-white transition-all duration-200 ${radius} ${on ? "left-[30px]" : "left-0.5"}`}
        style={{ boxShadow: "0 2px 6px rgba(0,0,0,0.35)" }} />
    </button>
  );
}

// ─── РАМКА СЕКЦИИ ───────────────────────────────────────────────────────────────
export function PickSection({ theme, eyebrow, title, right, children }: {
  theme: string; eyebrow: string; title: string; right?: ReactNode; children: ReactNode;
}) {
  const th = key(theme); const ui = UI[th];
  const eb = th === "classic" ? `// ${eyebrow}` : th === "aurora" ? `✦ ${eyebrow}` : `// ${eyebrow.toUpperCase().replace(/\s+/g, "_")}.exe`;
  return (
    <section className={`${ui.panel} p-5 md:p-6 relative overflow-hidden`}>
      <Hairline th={th} color="#e879f9" />
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div className="min-w-0">
          <div className={`mb-1.5 ${ui.eyebrow}`}>{eb}</div>
          <h2 className={ui.hCls} style={{ ...ui.hStyle, fontSize: "clamp(1.9rem,4.5vw,2.7rem)", WebkitBackgroundClip: th === "classic" ? undefined : "text", WebkitTextFillColor: th === "classic" ? undefined : "transparent" }}>{title}</h2>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

// ─── ЛИГА ───────────────────────────────────────────────────────────────────────
type LeagueItem = { id: string; name: string; clubCount: number };

const LeagueTile = memo(function LeagueTile({ th, t, league, selected, disabled, memberCount, onPick }: {
  th: PT; t: RoomCopy; league: LeagueItem; selected: boolean; disabled: boolean; memberCount: number; onPick: (id: string) => void;
}) {
  const ui = UI[th];
  const lt = getLeagueTheme(league.name, th);
  const raw = lt.rawColor;
  return (
    <button type="button" disabled={disabled} onClick={() => onPick(league.id)}
      title={disabled ? t.leagueTooSmall(memberCount) : league.name}
      className={`group relative overflow-hidden text-left p-4 transition-all duration-300 ${ui.card} ${disabled ? "opacity-40 cursor-not-allowed" : `${ui.cardHover} cursor-pointer`}`}
      style={{ borderColor: selected ? raw : th === "maleficent" ? `${raw}30` : undefined, boxShadow: selected ? `0 0 0 1px ${raw}, 0 10px 30px ${raw}33` : undefined }}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{ background: `radial-gradient(ellipse at 50% 0%, ${raw}20, transparent 68%)` }} />
      <Hairline th={th} color={raw} />
      {selected && (
        <span className={`absolute top-2 right-2 z-10 w-6 h-6 flex items-center justify-center text-[11px] font-black ${
          th === "classic" ? "bg-emerald-400 text-black rounded-full" : th === "aurora" ? "bg-gradient-to-br from-pink-400 to-violet-500 text-white rounded-full" : "bg-fuchsia-600 text-white rounded-none"}`}>✓</span>
      )}
      <div className="relative z-10 flex items-center gap-3">
        <LogoBox th={th} src={getLeagueLogo(league.name)} alt={league.name} size={52} glow={raw} />
        <div className="min-w-0">
          <div className={ui.sub}>{disabled ? t.picker.needPlayers(memberCount) : t.leagueClubs(league.clubCount)}</div>
          <div className={`${ui.name} text-sm leading-tight mt-1 line-clamp-2`}>{league.name}</div>
        </div>
      </div>
    </button>
  );
});

export function LeagueSelector({ theme, t, leagues, leagueId, memberCount, canEdit, busy, onPick }: {
  theme: string; t: RoomCopy; leagues: LeagueItem[]; leagueId: string | null; memberCount: number;
  canEdit: boolean; busy: boolean; onPick: (id: string) => void;
}) {
  const th = key(theme); const ui = UI[th];
  const [userOpen, setUserOpen] = useState(false);
  const [q, setQ] = useState("");
  const open = !leagueId || userOpen;   // пока лига не выбрана, список открыт всегда

  const current = leagues.find(l => l.id === leagueId) ?? null;
  const list = useMemo(() => {
    const n = normalizeName(q);
    return leagues.filter(l => normalizeName(l.name).includes(n));
  }, [leagues, q]);
  const raw = current ? getLeagueTheme(current.name, th).rawColor : ui.accent;

  return (
    <PickSection theme={theme} eyebrow={t.picker.leagueEyebrow} title={t.leagueTitle}>
      <p className={`${ui.muted} text-xs -mt-3 mb-4`}>{t.leagueHint}</p>

      {current ? (
        <div className={`relative overflow-hidden p-4 md:p-5 flex items-center gap-4 flex-wrap ${ui.card}`}
          style={{ borderColor: th === "maleficent" ? `${raw}50` : undefined, background: undefined, backgroundImage: `linear-gradient(115deg, ${raw}${th === "aurora" ? "26" : "30"}, transparent 66%)` }}>
          <Hairline th={th} color={raw} />
          <LogoBox th={th} src={getLeagueLogo(current.name)} alt={current.name} size={76} glow={raw} />
          <div className="min-w-0 flex-1">
            <div className={ui.sub}>{t.picker.selected}</div>
            <div className={`${ui.name} text-xl md:text-2xl leading-tight mt-1`}
              style={th === "aurora" ? { fontFamily: "'Fraunces',serif", backgroundImage: `linear-gradient(135deg,${raw},#ec4899)`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" } : undefined}>
              {current.name}
            </div>
            <div className={`inline-flex mt-2 px-3 py-1 text-[11px] font-bold ${ui.chip}`}>{t.leagueClubs(current.clubCount)}</div>
          </div>
          {canEdit
            ? <button type="button" disabled={busy} onClick={() => setUserOpen(o => !o)} className={`px-5 py-3 font-black ${open ? ui.ghostOn : ui.ghost}`}>{open ? t.picker.collapse : t.picker.change}</button>
            : <span className={`${ui.muted} text-xs`}>{t.leagueHostOnly}</span>}
        </div>
      ) : !canEdit ? (
        <p className={`${ui.muted} text-sm`}>{t.leagueNone} · {t.leagueHostOnly}</p>
      ) : null}

      {canEdit && open && (
        <div className="mt-4 pk-in">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={t.picker.searchLeagues} className={`w-full sm:w-72 px-4 py-3 text-sm outline-none ${ui.input}`} />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto pr-1 pb-1">
            {list.map((l, i) => (
              <div key={l.id} className="pk-in" style={{ animationDelay: `${Math.min(i * 0.02, 0.35)}s` }}>
                <LeagueTile th={th} t={t} league={l} selected={l.id === leagueId} disabled={busy || l.clubCount < memberCount} memberCount={memberCount}
                  onPick={id => { onPick(id); setUserOpen(false); }} />
              </div>
            ))}
          </div>
          {list.length === 0 && <p className={`${ui.muted} text-sm text-center py-8`}>{t.picker.noResults(q)}</p>}
        </div>
      )}
    </PickSection>
  );
}

// ─── КЛУБЫ ──────────────────────────────────────────────────────────────────────
type Owner = { id: string; nick: string };

const ClubTile = memo(function ClubTile({ th, t, club, leagueName, stat, owner, mine, locked, onToggle }: {
  th: PT; t: RoomCopy; club: string; leagueName: string; stat: ClubStat | undefined; owner: Owner | undefined;
  mine: boolean; locked: boolean; onToggle: (club: string, mine: boolean) => void;
}) {
  const ui = UI[th];
  const logo = getClubLogo(club) || "/logo.png";
  const color = useClubColor(club, leagueName, logo, th);
  const taken = !!owner && !mine;

  return (
    <button type="button" disabled={locked || taken} onClick={() => onToggle(club, mine)}
      title={taken ? t.clubTaken(owner!.nick) : mine ? t.clubMine : t.clubFree}
      className={`group relative overflow-hidden text-left p-4 w-full flex flex-col gap-3 transition-all duration-300 ${ui.card} ${taken ? "opacity-55" : ui.cardHover} ${taken || (locked && !mine) ? "cursor-not-allowed" : "cursor-pointer"}`}
      style={{
        borderColor: mine ? color : th === "maleficent" ? `${color}30` : undefined,
        boxShadow: mine ? `0 0 0 1px ${color}, 0 12px 34px ${color}30` : undefined,
        backgroundImage: mine ? `linear-gradient(135deg, ${color}${th === "aurora" ? "1c" : "26"}, transparent 70%)` : undefined,
      }}>
      {!taken && (
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at 50% 0%, ${color}1c, transparent 70%)` }} />
      )}
      <Hairline th={th} color={color} />
      {mine && (
        <span className={`absolute top-0 right-0 z-10 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${
          th === "classic" ? "bg-emerald-400 text-black rounded-bl-xl" : th === "aurora" ? "bg-gradient-to-r from-pink-400 to-violet-500 text-white rounded-bl-2xl" : "bg-fuchsia-600 text-white"}`}>
          ✓ {t.clubMine}
        </span>
      )}

      <div className="relative z-10 flex items-center gap-3">
        <div className={taken ? "grayscale" : "transition-transform duration-300 group-hover:scale-105"}>
          <LogoBox th={th} src={logo} alt={club} size={58} glow={mine ? color : undefined} />
        </div>
        <div className="min-w-0 pr-6">
          <div className={`${ui.name} text-base md:text-lg leading-tight line-clamp-2`}
            style={th === "aurora" ? { fontFamily: "'Fraunces',serif", backgroundImage: `linear-gradient(135deg,${color},${color}90)`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" } : undefined}>
            {club}
          </div>
        </div>
      </div>

      <div className="relative z-10 flex gap-2 flex-wrap min-h-[28px]">
        {stat ? (
          <>
            <div className={`px-2.5 py-1 text-[11px] font-bold flex items-center gap-1.5 ${ui.chip}`}>
              <span className={getOverallColor(stat.overall)}>●</span> {stat.overall} OVR
            </div>
            <div className={`px-2.5 py-1 text-[11px] font-bold flex items-center gap-1.5 ${ui.chip}`}>💶 €{(stat.budget / 1_000_000).toFixed(0)}M</div>
          </>
        ) : (
          <div className={`h-7 w-32 animate-pulse ${ui.chip}`} />
        )}
      </div>

      <div className={`relative z-10 flex items-center justify-between gap-2 pt-3 border-t ${ui.divider}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${taken ? "bg-red-400" : mine ? "bg-yellow-300" : "bg-emerald-400 animate-pulse"}`} />
          <span className={`text-[11px] font-bold truncate ${ui.muted}`}>
            {taken ? t.clubTaken(owner!.nick) : mine ? (locked ? t.clubMine : t.picker.releaseHint) : t.clubFree}
          </span>
        </div>
        <span className="text-base" aria-hidden>{taken ? "🔒" : mine ? "✓" : "→"}</span>
      </div>
    </button>
  );
});

function RandomBanner({ th, t, freeClubs, myClub, disabled, randomMode, onRandom }: {
  th: PT; t: RoomCopy; freeClubs: string[]; myClub: string | null; disabled: boolean; randomMode: boolean; onRandom: () => Promise<void>;
}) {
  const ui = UI[th];
  const [rolling, setRolling] = useState(false);
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const alive = useRef(true);
  const latest = useRef(myClub);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { latest.current = myClub; }, [myClub]);
  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => setIdx(i => i + 1), 85);
    return () => clearInterval(id);
  }, [rolling]);

  const empty = freeClubs.length === 0;
  const roll = async () => {
    if (rolling || disabled || empty) return;
    const before = latest.current;
    setResult(null); setRolling(true); setIdx(Math.floor(Math.random() * 50));
    const t0 = Date.now();
    try { await onRandom(); } catch { /* ошибку покажет страница */ }
    await new Promise(r => setTimeout(r, Math.max(0, 1100 - (Date.now() - t0)) + 80));
    if (!alive.current) return;
    setRolling(false);
    if (latest.current && latest.current !== before) {
      setResult(latest.current);
      setTimeout(() => { if (alive.current) setResult(null); }, 4000);
    }
  };

  const reelClub = rolling && freeClubs.length ? freeClubs[idx % freeClubs.length] : null;
  const shown = reelClub ?? result;
  const frame =
    th === "classic" ? "border-2 border-dashed border-emerald-400/35 rounded-[24px] bg-gradient-to-r from-emerald-500/[0.08] to-transparent"
      : th === "aurora" ? "border-2 border-pink-200 rounded-[28px] bg-gradient-to-r from-pink-50 via-violet-50 to-sky-50"
        : "border border-fuchsia-600/60 rounded-none bg-gradient-to-r from-fuchsia-950/30 to-black";
  const title =
    th === "maleficent" ? `> ${t.picker.randomTitle.toUpperCase().replace(/\s+/g, "_")}()` : t.picker.randomTitle;

  return (
    <div className={`relative overflow-hidden p-4 md:p-5 flex items-center gap-4 flex-wrap ${frame}`}>
      {th === "aurora" && <span className="absolute top-2 right-4 text-pink-300 text-lg pointer-events-none">✦</span>}
      {th === "maleficent" && <div className="absolute inset-0 pointer-events-none opacity-30" style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.5) 0 1px, transparent 1px 3px)" }} />}

      {/* барабан */}
      <div className="relative z-10 flex items-center justify-center overflow-hidden shrink-0"
        style={{ width: 84, height: 84, borderRadius: th === "maleficent" ? 0 : 22, background: ui.logoBg, border: ui.logoBd, boxShadow: rolling ? `0 0 28px ${ui.accent}66` : undefined }}>
        {shown ? (
          <img key={rolling ? idx : shown} src={getClubLogo(shown) || "/logo.png"} alt=""
            style={{ width: 58, height: 58, objectFit: "contain", animation: rolling ? "pkReel .085s linear" : "pkPop .5s cubic-bezier(.16,1,.3,1) both" }} />
        ) : (
          <span className="text-4xl select-none" style={{ animation: empty ? undefined : "pkDice 1.6s ease-in-out infinite" }}>🎲</span>
        )}
      </div>

      <div className="relative z-10 min-w-0 flex-1 basis-48">
        <div className={ui.sub}>{randomMode ? t.picker.randomOn : t.random.modeTitle}</div>
        <div className={`${ui.name} text-xl leading-tight mt-1`} style={th === "classic" ? { fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.7rem" } : undefined}>
          {rolling ? t.picker.rolling : result ? t.picker.rolled(result) : title}
        </div>
        <div className={`${ui.muted} text-xs mt-1`}>{empty ? t.picker.noFree : t.picker.randomHint}</div>
      </div>

      <button type="button" disabled={disabled || empty || rolling} onClick={roll}
        className={`relative z-10 px-6 py-3 font-black transition-all duration-200 hover:scale-[1.03] disabled:opacity-40 disabled:hover:scale-100 disabled:cursor-not-allowed ${ui.ghostOn}`}>
        {rolling ? t.picker.rolling : t.random.btn}
      </button>
    </div>
  );
}

export function ClubSelector({ theme, t, leagueId, clubs, owners, meId, started, busy, randomMode, onToggle, onRandom }: {
  theme: string; t: RoomCopy; leagueId: string | null; clubs: string[]; owners: Map<string, Owner>; meId?: string;
  started: boolean; busy: boolean; randomMode: boolean; onToggle: (club: string, mine: boolean) => void; onRandom: () => Promise<void>;
}) {
  const th = key(theme); const ui = UI[th];
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"ovr" | "budget" | "name">("ovr");
  const [freeOnly, setFreeOnly] = useState(false);
  const [loaded, setLoaded] = useState<{ id: string; map: Map<string, ClubStat> } | null>(null);
  const stats = loaded && loaded.id === leagueId ? loaded.map : null;

  useEffect(() => {
    if (!leagueId) return;
    let cancelled = false;
    loadLeagueClubStats(leagueId).then(map => { if (!cancelled) setLoaded({ id: leagueId, map }); });
    return () => { cancelled = true; };
  }, [leagueId]);

  const freeClubs = useMemo(() => clubs.filter(c => !owners.has(c)), [clubs, owners]);
  const myClub = useMemo(() => clubs.find(c => owners.get(c)?.id === meId) ?? null, [clubs, owners, meId]);

  const list = useMemo(() => {
    const n = normalizeName(q);
    const base = clubs.filter(c => normalizeName(c).includes(n) && (!freeOnly || !owners.has(c) || owners.get(c)?.id === meId));
    return [...base].sort((a, b) => {
      if (sort === "name") return a.localeCompare(b);
      const sa = stats?.get(a), sb = stats?.get(b);
      const d = sort === "ovr" ? (sb?.overall ?? 0) - (sa?.overall ?? 0) : (sb?.budget ?? 0) - (sa?.budget ?? 0);
      return d || a.localeCompare(b);
    });
  }, [clubs, q, sort, freeOnly, owners, meId, stats]);

  return (
    <PickSection theme={theme} eyebrow={t.picker.clubEyebrow} title={t.clubsTitle}
      right={leagueId ? <span className={`px-3 py-1.5 text-[11px] font-bold ${ui.chip}`}>{t.picker.freeCount(freeClubs.length, clubs.length)}</span> : undefined}>
      {!leagueId ? (
        <p className={`${ui.muted} text-sm`}>{t.clubsNeedLeague}</p>
      ) : (
        <>
          {!started && (
            <div className="mb-4">
              <RandomBanner th={th} t={t} freeClubs={freeClubs} myClub={myClub} disabled={busy} randomMode={randomMode} onRandom={onRandom} />
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap mb-4">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t.picker.searchClubs} className={`px-4 py-3 text-sm outline-none w-full sm:w-52 ${ui.input}`} />
            <ThemedSelect value={sort} onChange={v => setSort(v as "ovr" | "budget" | "name")} className={`px-3 py-3 text-sm outline-none cursor-pointer ${ui.input}`}
              options={[{ value: "ovr", label: t.picker.sortOvr }, { value: "budget", label: t.picker.sortBudget }, { value: "name", label: t.picker.sortName }]} />
            <button type="button" onClick={() => setFreeOnly(v => !v)} className={`px-4 py-3 font-black ${freeOnly ? ui.ghostOn : ui.ghost}`}>{t.picker.freeOnly}</button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {list.map((c, i) => {
              const owner = owners.get(c);
              return (
                <div key={c} className="pk-in" style={{ animationDelay: `${Math.min(i * 0.025, 0.4)}s` }}>
                  <ClubTile th={th} t={t} club={c} leagueName={leagueId} stat={stats?.get(c)} owner={owner}
                    mine={!!owner && owner.id === meId} locked={busy || started} onToggle={onToggle} />
                </div>
              );
            })}
          </div>
          {list.length === 0 && <p className={`${ui.muted} text-sm text-center py-10`}>{t.picker.noResults(q)}</p>}
        </>
      )}
    </PickSection>
  );
}

// ─── НАСТРОЙКИ КОМНАТЫ ──────────────────────────────────────────────────────────
export function SettingTile({ theme, icon, title, hint, on, onLabel, offLabel, editable, busy, onToggle }: {
  theme: string; icon: string; title: string; hint: string; on: boolean; onLabel: string; offLabel: string;
  editable: boolean; busy: boolean; onToggle: () => void;
}) {
  const th = key(theme); const ui = UI[th];
  return (
    <div className={`relative overflow-hidden p-4 flex flex-col gap-3 transition-colors duration-300 ${ui.card}`}
      style={on ? { borderColor: th === "maleficent" ? "#c026d3" : th === "aurora" ? "#f472b6" : "rgba(52,211,153,0.5)" } : undefined}>
      <Hairline th={th} color={ui.accent} />
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 flex items-center justify-center text-xl shrink-0"
          style={{ background: ui.logoBg, border: ui.logoBd, borderRadius: th === "maleficent" ? 0 : 14, boxShadow: on ? `0 0 16px ${ui.accent}44` : undefined }}>{icon}</div>
        <div className={`${ui.name} text-sm leading-tight`}>{title}</div>
      </div>
      <p className={`${ui.muted} text-xs flex-1`}>{hint}</p>
      <div className="flex items-center gap-3">
        <Switch th={th} on={on} disabled={!editable || busy} onClick={onToggle} />
        <span className={`text-xs font-black uppercase tracking-widest ${on ? "" : ui.muted}`} style={on ? { color: ui.accent } : undefined}>
          {th === "maleficent" ? `[ ${on ? onLabel : offLabel} ]` : on ? onLabel : offLabel}
        </span>
      </div>
    </div>
  );
}
