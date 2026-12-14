// app/select-club/[id]/page.tsx
"use client";

import { SkeletonGrid } from "@/components/PlayerArt";
import { useEffect, useState, useRef, useCallback, memo, useMemo } from "react";
import { ThemedSelect } from "@/components/ThemedSelect";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getLeagueTheme } from "@/constants/themes";
import { getClubLogo } from "@/data/clublogos";
import { getPlayerPhoto, getPlayerFullPhoto } from "@/lib/images";
import LogoCard from "@/components/LogoCard";
import { useCareerStore } from "@/app/store/careerStore";
import { useThemeStore } from "@/app/store/themeStore";
import ThemeToggle from "@/components/ThemeToggle";
import { PlayerModal, PlayerCard, fmtValue } from "@/app/lib/playerComponents";
import { useClubColor } from "@/app/hooks/useClubColor";
import { normalizeName } from "@/lib/normalize";

const SELECT_CLUB_TEXT: Record<"en" | "ru", Record<"classic" | "aurora" | "maleficent", {
  pageLabel: string; loading: string; searchPlayer: string; allPositions: string;
  sortOvr: string; sortWage: string; sortName: string; startCareer: string; back: string;
  transferBudget: string; playerCount: (n: number) => string;
  confirmEyebrow: string; confirmTitle: string; confirmWarning: string;
  confirmCancel: string; confirmStart: string;
}>> = {
  en: {
    classic: { pageLabel: "// SQUAD SELECTION", loading: "LOADING...", searchPlayer: "Search player…", allPositions: "All Positions", sortOvr: "Sort: OVR", sortWage: "Sort: Wage", sortName: "Sort: Name", startCareer: "Start Career →", back: "← Back", transferBudget: "transfer budget", playerCount: n => `${n} player${n !== 1 ? "s" : ""}`, confirmEyebrow: "Career Mode", confirmTitle: "Start New Career?", confirmWarning: "⚠️ Your current career — squad, stats, standings, everything — will be permanently deleted. This cannot be undone.", confirmCancel: "Cancel", confirmStart: "Start New Career" },
    aurora: { pageLabel: "✦ Your Squad", loading: "LOADING...", searchPlayer: "Search player…", allPositions: "All Positions", sortOvr: "Sort: OVR", sortWage: "Sort: Wage", sortName: "Sort: Name", startCareer: "Begin the Dream →", back: "← Back", transferBudget: "dream budget", playerCount: n => `${n} player${n !== 1 ? "s" : ""}`, confirmEyebrow: "Career Mode", confirmTitle: "Start a New Dream?", confirmWarning: "⚠️ Your current story — squad, stats, standings, everything — will fade away for good. This cannot be undone.", confirmCancel: "Never mind", confirmStart: "Start New Dream" },
    maleficent: { pageLabel: ">_ INIT_SQUAD.exe", loading: "// LOADING_SQUAD...", searchPlayer: "QUERY UNIT...", allPositions: "ALL_POSITIONS", sortOvr: "Sort: OVR", sortWage: "Sort: Wage", sortName: "Sort: Name", startCareer: "DEPLOY →", back: "← BACK", transferBudget: "war chest", playerCount: n => `${n} UNIT${n !== 1 ? "S" : ""}`, confirmEyebrow: ">_ WARNING", confirmTitle: "INITIATE NEW CAMPAIGN?", confirmWarning: "⚠️ Current campaign — roster, stats, standings, everything — will be permanently purged. IRREVERSIBLE.", confirmCancel: "ABORT", confirmStart: "CONFIRM.exe" },
  },
  ru: {
    classic: { pageLabel: "// ВЫБОР СОСТАВА", loading: "ЗАГРУЗКА...", searchPlayer: "Поиск игрока…", allPositions: "Все позиции", sortOvr: "Сортировка: OVR", sortWage: "Сортировка: Зарплата", sortName: "Сортировка: Имя", startCareer: "Начать карьеру →", back: "← Назад", transferBudget: "трансферный бюджет", playerCount: n => `${n} игроков`, confirmEyebrow: "Режим карьеры", confirmTitle: "Начать новую карьеру?", confirmWarning: "⚠️ Твоя текущая карьера — состав, статистика, турнирная таблица, всё — будет удалена навсегда. Отменить будет нельзя.", confirmCancel: "Отмена", confirmStart: "Начать новую карьеру" },
    aurora: { pageLabel: "✦ Твоя команда", loading: "ЗАГРУЗКА...", searchPlayer: "Поиск игрока…", allPositions: "Все позиции", sortOvr: "Сортировка: OVR", sortWage: "Сортировка: Зарплата", sortName: "Сортировка: Имя", startCareer: "Начать мечту →", back: "← Назад", transferBudget: "бюджет мечты", playerCount: n => `${n} игроков`, confirmEyebrow: "Режим карьеры", confirmTitle: "Начать новую мечту?", confirmWarning: "⚠️ Твоя текущая история — состав, статистика, таблица, всё — исчезнет навсегда. Отменить будет нельзя.", confirmCancel: "Не важно", confirmStart: "Начать новую мечту" },
    maleficent: { pageLabel: ">_ ИНИЦИАЛИЗАЦИЯ_СОСТАВА.exe", loading: "// ЗАГРУЗКА_СОСТАВА...", searchPlayer: "ЗАПРОС ЮНИТ...", allPositions: "ВСЕ_ПОЗИЦИИ", sortOvr: "Сортировка: OVR", sortWage: "Сортировка: Зарплата", sortName: "Сортировка: Имя", startCareer: "РАЗВЕРНУТЬ →", back: "← НАЗАД", transferBudget: "военная казна", playerCount: n => `${n} ЮНИТОВ`, confirmEyebrow: ">_ ПРЕДУПРЕЖДЕНИЕ", confirmTitle: "НАЧАТЬ НОВУЮ КАМПАНИЮ?", confirmWarning: "⚠️ Текущая кампания — состав, статистика, таблица, всё — будет уничтожена навсегда. НЕОБРАТИМО.", confirmCancel: "ОТМЕНИТЬ", confirmStart: "ПОДТВЕРДИТЬ.exe" },
  },
};

// ─── GLOBAL UI ────────────────────────────────────────────────────────────────
const GLOBAL_UI = {
  classic: {
    bg: "bg-[#04060f]", text: "text-white",
    pageLabel: "text-emerald-400 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    pageLabelText: "// SQUAD SELECTION",
    headerFont: { fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(2.5rem,7vw,5rem)" },
    headerClass: "text-white uppercase italic",
    backBtn: "border border-red-500/30 bg-red-950/20 text-red-400 hover:bg-red-500 hover:text-white rounded-2xl font-mono text-xs uppercase tracking-widest px-5 py-3",
    searchBg: "bg-slate-950 border border-white/[0.07] text-white placeholder-slate-700 rounded-2xl font-mono px-4 py-3 text-sm outline-none",
    selectBg: "bg-slate-950 border border-white/[0.07] text-white rounded-2xl font-mono px-3 py-3 text-sm outline-none cursor-pointer",
    count: "text-slate-700 font-mono text-[10px] uppercase tracking-widest",
    divider: "border-white/[0.05]",
  },
  aurora: {
    bg: "bg-[#fef6ff]", text: "text-pink-950",
    pageLabel: "text-violet-500 text-[10px] uppercase tracking-[0.5em] font-black",
    pageLabelText: "✦ Your Squad",
    headerFont: { fontFamily: "'Fraunces',serif", fontSize: "clamp(2.5rem,7vw,5rem)", backgroundImage: "linear-gradient(135deg,#a855f7,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" },
    headerClass: "text-transparent bg-clip-text font-black",
    backBtn: "border-2 border-violet-200 bg-white/60 text-violet-600 hover:bg-violet-100 rounded-2xl px-3 py-3 text-sm font-black",
    searchBg: "bg-white border-2 border-pink-100 text-pink-950 placeholder-pink-300 rounded-2xl px-2 py-3 text-sm outline-none",
    selectBg: "bg-white border-2 border-pink-100 text-pink-950 rounded-2xl px-2 py-3 text-sm outline-none cursor-pointer",
    count: "text-pink-400/60 text-xs italic",
    divider: "border-pink-100",
  },
  maleficent: {
    bg: "bg-[#04000a]", text: "text-purple-100",
    pageLabel: "text-fuchsia-500/60 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    pageLabelText: ">_ INIT_SQUAD.exe",
    headerFont: { fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(2.5rem,7vw,5rem)", backgroundImage: "linear-gradient(180deg,#e879f9,#a855f7)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" },
    headerClass: "text-transparent bg-clip-text font-black uppercase tracking-wider",
    backBtn: "border border-purple-900/60 bg-black/60 text-purple-400 hover:border-fuchsia-500 hover:text-fuchsia-400 font-mono text-xs uppercase tracking-widest rounded-none px-5 py-3",
    searchBg: "bg-black/60 border border-purple-900/40 text-fuchsia-400 placeholder-purple-900 rounded-none font-mono px-4 py-3 text-sm outline-none",
    selectBg: "bg-black/60 border border-purple-900/40 text-fuchsia-400 rounded-none font-mono px-3 py-3 text-sm outline-none cursor-pointer",
    count: "text-purple-700/60 font-mono text-[10px] uppercase tracking-widest",
    divider: "border-purple-900/30",
  },
};

// ─── CONFIRM MODAL ────────────────────────────────────────────────────────────
function ConfirmCareerModal({ theme, clubColor, onConfirm, onCancel, text }: {
  theme: string; clubColor: string; onConfirm: () => void; onCancel: () => void; text: typeof SELECT_CLUB_TEXT.en.classic;
}) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onCancel]);

  const panelMap: Record<string, React.CSSProperties> = {
    classic:    { background: "linear-gradient(145deg,#0d1117,#060a12)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 28, boxShadow: "0 40px 120px rgba(0,0,0,0.8)" },
    aurora:     { background: "rgba(255,255,255,0.9)", border: "2px solid rgba(236,72,153,0.15)", borderRadius: 36, boxShadow: "0 40px 100px rgba(168,85,247,0.15)" },
    maleficent: { background: "linear-gradient(160deg,#0a0014,#060009)", border: "1px solid rgba(139,92,246,0.2)", boxShadow: "0 40px 100px rgba(168,85,247,0.2)" },
  };
  const textColor    = { classic: "#fff",        aurora: "#4a044e",    maleficent: "#e879f9" };
  const subColor     = { classic: "rgba(255,255,255,0.35)", aurora: "rgba(131,24,67,0.55)", maleficent: "rgba(192,132,252,0.6)" };
  const overlayColor = { classic: "rgba(0,0,0,0.85)", aurora: "rgba(80,0,100,0.35)", maleficent: "rgba(0,0,0,0.92)" };
  const fontFamily   = theme === "maleficent" ? "'Share Tech Mono',monospace" : theme === "aurora" ? "'Fraunces',serif" : "'Bebas Neue',sans-serif";

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
      style={{ background: (overlayColor as any)[theme] ?? overlayColor.classic, backdropFilter: "blur(6px)", animation: "modalOverlayIn 0.25s ease both" }}
      onClick={onCancel}
    >
      <div
        style={{ ...(panelMap[theme] ?? panelMap.classic), animation: "modalPanelIn 0.3s cubic-bezier(0.16,1,0.3,1) both", width: "100%", maxWidth: 420, position: "relative", padding: "36px 32px 28px" }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ marginBottom: 8, fontSize: 10, fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.4em", color: (subColor as any)[theme], fontFamily }}>
          {text.confirmEyebrow}
        </div>
        <h2 style={{ margin: "0 0 12px", fontSize: "1.6rem", fontWeight: 900, color: (textColor as any)[theme], fontFamily, lineHeight: 1.1 }}>
          {text.confirmTitle}
        </h2>
        <p style={{ margin: "0 0 28px", fontSize: 14, color: (subColor as any)[theme], lineHeight: 1.6 }}>
          {text.confirmWarning}
        </p>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            onClick={onCancel}
            style={{ flex: 1, padding: "12px 0", fontWeight: 900, fontSize: 13, cursor: "pointer", fontFamily,
              background: theme === "aurora" ? "rgba(236,72,153,0.06)" : "rgba(255,255,255,0.04)",
              border: theme === "aurora" ? "1.5px solid rgba(236,72,153,0.2)" : "1px solid rgba(255,255,255,0.1)",
              color: theme === "aurora" ? "rgba(168,85,247,0.7)" : "rgba(255,255,255,0.5)",
              borderRadius: theme === "aurora" ? 20 : theme === "maleficent" ? 0 : 14,
            }}
          >
            {text.confirmCancel}
          </button>
          <button
            onClick={onConfirm}
            style={{ flex: 1, padding: "12px 0", fontWeight: 900, fontSize: 13, cursor: "pointer", fontFamily,
              background: theme === "aurora" ? "linear-gradient(135deg,#a855f7,#ec4899)" : theme === "maleficent" ? "rgba(232,121,249,0.15)" : `linear-gradient(135deg,${clubColor},${clubColor}bb)`,
              color: theme === "maleficent" ? "#e879f9" : "#fff",
              border: theme === "maleficent" ? "1px solid rgba(232,121,249,0.3)" : "none",
              borderRadius: theme === "aurora" ? 20 : theme === "maleficent" ? 0 : 14,
            }}
          >
            {text.confirmStart}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function SelectClubPage() {
  const params         = useParams();
  const router         = useRouter();
  const [club, setClub]               = useState<any>(null);
  const [search, setSearch]           = useState("");
  const [posFilter, setPosFilter]     = useState("ALL");
  const [sortBy, setSortBy]           = useState<"overall" | "name" | "wage">("overall");
  const [modalPlayer, setModalPlayer] = useState<any>(null);
  const [modalClosing, setModalClosing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const theme           = useThemeStore(s => s.theme) as keyof typeof GLOBAL_UI;
  const ui              = GLOBAL_UI[theme] ?? GLOBAL_UI.classic;
  const locale           = useCareerStore(s => s.locale) || "en";
  const text             = SELECT_CLUB_TEXT[locale][theme] ?? SELECT_CLUB_TEXT.en.classic;
  const selectedLeague  = useCareerStore(s => s.selectedLeague);
  const setSelectedClub = useCareerStore(s => s.setSelectedClub);

  const openModal  = useCallback((p: any) => { setModalClosing(false); setModalPlayer(p); }, []);
  const closeModal = useCallback(() => {
    setModalClosing(true);
    setTimeout(() => { setModalPlayer(null); setModalClosing(false); }, 280);
  }, []);

  // ─── ALL useMemo CALLS BEFORE ANY CONDITIONAL RETURN ──────────────────────
  const leagueTheme = useMemo(
    () => getLeagueTheme(selectedLeague?.name || club?.league || "Premier League", theme),
    [selectedLeague?.name, club?.league, theme]
  );
  // Для клубов топ-7 лиг — свой цвет клуба (по эмблеме), иначе цвет лиги как раньше
  const clubLeagueName = selectedLeague?.name || club?.league || "Premier League";
  const clubColor = useClubColor(club?.name, clubLeagueName, club?.name ? getClubLogo(club.name) : null, theme);

  const positions = useMemo(() => {
    const players = club?.players ?? [];
    const unique = Array.from(
      new Set<string>(players.map((p: any) => p.position).filter(Boolean))
    ).sort();
    return ["ALL", ...unique];
  }, [club?.players]);

  const players = useMemo(() => {
    const list = club?.players ?? [];
    return list
      .filter((p: any) => {
        const matchName = normalizeName(p.name).includes(normalizeName(search));
        const matchPos  = posFilter === "ALL" || p.position === posFilter;
        return matchName && matchPos;
      })
      .sort((a: any, b: any) =>
        sortBy === "name" ? a.name.localeCompare(b.name)
        : sortBy === "wage" ? (b.wage || 0) - (a.wage || 0)
        : (b.overall ?? 0) - (a.overall ?? 0)
      );
  }, [club?.players, search, posFilter, sortBy]);

  // Оценка стартового бюджета — та же формула, что и computeInitialBudget()
  // в lib/finance.ts (сервер посчитает и сохранит то же самое при старте карьеры),
  // просто продублирована здесь как чистый расчёт, чтобы показать до старта карьеры.
  const estimatedBudget = useMemo(() => {
    const list = club?.players ?? [];
    if (!list.length) return 0;
    const squadValue = list.reduce((s: number, p: any) => s + (p.market_value ?? 0), 0);
    const avgOverall = list.reduce((s: number, p: any) => s + (p.overall ?? 70), 0) / list.length;
    let ratio: number;
    if (avgOverall >= 80) ratio = 0.17;
    else if (avgOverall >= 74) ratio = 0.13;
    else if (avgOverall >= 68) ratio = 0.09;
    else ratio = 0.06;
    return Math.max(Math.round((squadValue * ratio) / 500_000) * 500_000, 1_500_000);
  }, [club?.players]);

  // ─── FETCH CLUB DATA ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!params.id) return;
    const clubId = decodeURIComponent(params.id as string);

    fetch(`/api/players?club=${encodeURIComponent(clubId)}`)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (!Array.isArray(data)) throw new Error("Bad payload");
        setClub({ id: clubId, name: clubId, league: selectedLeague?.name || "Unknown", players: data });
      })
      .catch(err => {
        console.error("Club fetch error:", err);
        setClub({ id: clubId, name: clubId, league: selectedLeague?.name || "Unknown", players: [] });
      });
  }, [params.id, selectedLeague]);

  // ─── CONDITIONAL RETURN — safe now, all hooks are above ──────────────────
  if (!club) {
    return (
      <div className={`min-h-screen ${ui.bg} p-4 sm:p-8`}>
        <div className="max-w-6xl mx-auto">
          <div className={`font-black text-xl sm:text-3xl tracking-widest animate-pulse mb-6 ${
            theme === "maleficent" ? "text-fuchsia-500 font-mono"
            : theme === "aurora"   ? "text-pink-400" : "text-white"
          }`}>
            {text.loading}
          </div>
          <SkeletonGrid theme={theme} count={10} />
        </div>
      </div>
    );
  }

  const startCareer = async () => {
    setSelectedClub(club);
    try {
      const res = await fetch("/api/season", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leagueId: selectedLeague?.id ?? club.league, clubId: club.name }),
      });
      if (res.ok) {
        const { seasonId } = await res.json();
        useCareerStore.getState().setSeasonId(seasonId);
        useCareerStore.getState().setMatchday(1);
      }
    } catch (e) { console.error("Season create failed", e); }
    router.push("/dashboard");
  };

  return (
    <main className={`min-h-screen ${ui.bg} ${ui.text} relative overflow-hidden`}>
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Fraunces:opsz,wght@9..144,700;9..144,900&family=Share+Tech+Mono&display=swap');
        .p-card-in { animation: pCardIn 0.45s cubic-bezier(0.16,1,0.3,1) both; }
        @keyframes pCardIn { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:none} }
      `}</style>

      <div className="absolute top-6 right-6 z-50 flex items-center gap-2">
        <div className="flex gap-1">
          {(["en", "ru"] as const).map(l => (
            <button key={l} onClick={() => useCareerStore.getState().setLocale(l)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                locale === l
                  ? (theme !== "aurora" ? "bg-white/15 text-white" : "bg-violet-100 text-violet-700")
                  : (theme !== "aurora" ? "text-white/30 hover:text-white/60" : "text-pink-900/30 hover:text-pink-900/60")
              }`}>
              {l}
            </button>
          ))}
        </div>
        <ThemeToggle />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 md:px-10 pt-10 pb-20">
        {/* Header */}
        <div className={`flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-8 border-b ${ui.divider}`}>
          <div className="flex items-end gap-5">
            <LogoCard src={getClubLogo(club.name) || "/logo.png"} alt={club.name} size={72} imageSize={52} />
            <div>
              <div className={`flex items-center gap-2 mb-2 ${ui.pageLabel}`}>{text.pageLabel}</div>
              <h1 className={ui.headerClass} style={ui.headerFont}>{club.name}</h1>
              <p className="text-xs opacity-60 mt-1 uppercase tracking-widest">{club.league}</p>
              {estimatedBudget > 0 && (
                <p className="text-sm font-black mt-1.5" style={{ color: clubColor }}>
                  💰 {fmtValue(estimatedBudget)} {text.transferBudget}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <input
              type="text"
              placeholder={text.searchPlayer}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={ui.searchBg + " w-40"}
            />
            <ThemedSelect value={posFilter} onChange={setPosFilter} className={ui.selectBg} menuMinWidth={150}
              options={positions.map(p => ({ value: p, label: p === "ALL" ? text.allPositions : p }))} />
            <ThemedSelect value={sortBy} onChange={v => setSortBy(v as any)} className={ui.selectBg} menuMinWidth={150}
              options={[
                { value: "overall", label: text.sortOvr },
                { value: "wage", label: text.sortWage },
                { value: "name", label: text.sortName },
              ]} />
            <button
              onClick={() => {
                const existingSeasonId = useCareerStore.getState().seasonId;
                if (existingSeasonId) {
                  setShowConfirm(true);
                } else {
                  startCareer();
                }
              }}
              className="px-5 py-3 rounded-2xl font-black transition-colors duration-200 hover:opacity-90"
              style={{ background: clubColor, color: "#fff" }}
            >
              {text.startCareer}
            </button>
            <Link href={`/league/${encodeURIComponent(selectedLeague?.id ?? "")}`}>
              <button className={ui.backBtn}>{text.back}</button>
            </Link>
          </div>
        </div>

        {/* Player count */}
        <div className={`mb-5 ${ui.count}`}>
          {text.playerCount(players.length)}
        </div>

        {/* Player grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
          {players.map((player: any, i: number) => (
            <div key={player.id ?? player.name} className="p-card-in" style={{ animationDelay: `${Math.min(i * 0.025, 0.6)}s` }}>
              <PlayerCard
                player={player}
                clubName={club.name}
                clubColor={clubColor}
                theme={theme}
                index={i}
                onOpen={openModal.bind(null, player)}
              />
            </div>
          ))}
        </div>
      </div>

      {modalPlayer && (
        <PlayerModal
          player={modalPlayer}
          clubName={club.name}
          clubColor={clubColor}
          theme={theme}
          onClose={closeModal}
          isClosing={modalClosing}
          locale={locale}
        />
      )}

      {showConfirm && (
        <ConfirmCareerModal
          theme={theme}
          clubColor={clubColor}
          text={text}
          onCancel={() => setShowConfirm(false)}
          onConfirm={() => {
            // ВАЖНО: это и было причиной утечки составов между карьерами.
            // localStorage.removeItem("career_state") был устаревшим механизмом который
            // больше ничего не очищал. Теперь реально стираем lineup/lineupsByFormation/
            // customFormations/tactic из стора перед созданием новой карьеры.
            useCareerStore.getState().resetCareer();
            startCareer();
          }}
        />
      )}
    </main>
  );
}
