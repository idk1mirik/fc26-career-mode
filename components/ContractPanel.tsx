// components/ContractPanel.tsx
// Куда ставить: fc26_career_mode/components/ContractPanel.tsx
//
// v2 — редизайн под более "профессиональный" вид: сегментированный выбор
// роли вместо нативного <select> ("будто от гугла" — жалоба пользователя),
// карточка "текущий контракт vs предложение" рядом, журнал переговоров
// (раньше показывался только последний раунд), рыночная подсказка по
// зарплате, встроенная короткая подсказка "как это работает".
"use client";
import { localizeApiError } from "@/lib/apiErrors";
import { useState, useEffect, useCallback } from "react";
import { getContractsCopy } from "@/lib/i18nContracts";
import { Stars } from "@/components/ThemeBits";
import { calculateWageDemand, type SquadRole } from "@/lib/contracts";
import type { Locale } from "@/lib/i18n";
import { HelpHint } from "@/components/HelpHint";

type ThemeKey = "classic" | "aurora" | "maleficent";

const ROLES: SquadRole[] = ["star", "important", "rotation", "prospect", "backup"];
const ROLE_ICON: Record<SquadRole, string> = { star: "⭐", important: "🔷", rotation: "🔁", prospect: "🌱", backup: "🪑" };

const PANEL_STYLES: Record<ThemeKey, {
  overlay: string; panel: string; title: string; sub: string; label: string; input: string;
  primaryBtn: string; secondaryBtn: string; barBg: string; barFill: string; reaction: string;
  chip: string; chipActive: string; card: string; divider: string; historyBg: string; infoBg: string;
}> = {
  classic: {
    overlay: "fixed inset-0 bg-black/70 backdrop-blur-sm z-[1100] flex items-center justify-center p-4",
    panel: "bg-slate-950 border border-white/[0.08] rounded-2xl p-6 w-full max-w-xl text-white max-h-[90vh] overflow-y-auto",
    title: "text-xl font-black uppercase tracking-wide", sub: "text-xs text-slate-500",
    label: "text-[10px] text-slate-400 uppercase tracking-widest font-bold",
    input: "w-full bg-white/[0.05] border border-white/[0.1] text-white rounded-xl px-3 py-2 mt-1 outline-none focus:border-emerald-500/50",
    primaryBtn: "bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl px-5 py-2.5 transition disabled:opacity-40",
    secondaryBtn: "bg-white/[0.06] hover:bg-white/[0.1] text-white rounded-xl px-4 py-2.5 transition",
    barBg: "bg-white/[0.08]", barFill: "bg-emerald-400", reaction: "text-emerald-300",
    chip: "bg-white/[0.04] border border-white/[0.08] text-slate-400 hover:bg-white/[0.08]",
    chipActive: "bg-emerald-500/15 border border-emerald-500/50 text-emerald-300",
    card: "bg-white/[0.03] border border-white/[0.07] rounded-xl", divider: "border-white/[0.06]",
    historyBg: "bg-white/[0.02]", infoBg: "bg-blue-500/10 border border-blue-500/20 text-blue-300",
  },
  aurora: {
    overlay: "fixed inset-0 bg-pink-950/20 backdrop-blur-sm z-[1100] flex items-center justify-center p-4",
    panel: "bg-white border-2 border-pink-100 rounded-2xl p-6 w-full max-w-xl text-pink-950 max-h-[90vh] overflow-y-auto",
    title: "text-xl font-black uppercase tracking-wide", sub: "text-xs text-pink-400",
    label: "text-[10px] text-pink-400 uppercase tracking-widest font-bold",
    input: "w-full bg-pink-50/50 border border-pink-100 text-pink-950 rounded-xl px-3 py-2 mt-1 outline-none focus:border-pink-400",
    primaryBtn: "bg-pink-500 hover:bg-pink-400 text-white font-bold rounded-xl px-5 py-2.5 transition disabled:opacity-40",
    secondaryBtn: "bg-pink-50 hover:bg-pink-100 text-pink-700 rounded-xl px-4 py-2.5 transition",
    barBg: "bg-pink-100", barFill: "bg-pink-500", reaction: "text-pink-600",
    chip: "bg-pink-50/70 border border-pink-100 text-pink-400 hover:bg-pink-100",
    chipActive: "bg-pink-500/15 border border-pink-400 text-pink-600",
    card: "bg-pink-50/40 border border-pink-100 rounded-xl", divider: "border-pink-100",
    historyBg: "bg-pink-50/30", infoBg: "bg-violet-100/50 border border-violet-200 text-violet-700",
  },
  maleficent: {
    overlay: "fixed inset-0 bg-black/85 backdrop-blur-sm z-[1100] flex items-center justify-center p-4",
    panel: "bg-black border border-purple-900/40 rounded-none p-6 w-full max-w-xl text-fuchsia-300 font-mono max-h-[90vh] overflow-y-auto",
    title: "text-2xl font-bold uppercase tracking-widest", sub: "text-xs text-purple-500",
    label: "text-[10px] text-purple-500 uppercase tracking-widest font-bold",
    input: "w-full bg-black/60 border border-purple-900/40 text-fuchsia-400 px-3 py-2 mt-1 outline-none font-mono focus:border-fuchsia-600",
    primaryBtn: "bg-fuchsia-600 hover:bg-fuchsia-500 text-black font-bold px-5 py-2.5 transition uppercase disabled:opacity-40",
    secondaryBtn: "bg-black border border-purple-900/40 hover:border-fuchsia-600/60 text-fuchsia-400 px-4 py-2.5 transition uppercase",
    barBg: "bg-purple-950/40", barFill: "bg-fuchsia-500", reaction: "text-fuchsia-400",
    chip: "bg-purple-950/20 border border-purple-900/40 text-purple-500 hover:bg-purple-950/40",
    chipActive: "bg-fuchsia-900/30 border border-fuchsia-600/60 text-fuchsia-300",
    card: "bg-purple-950/15 border border-purple-900/30 rounded-none", divider: "border-purple-900/20",
    historyBg: "bg-purple-950/10", infoBg: "bg-fuchsia-950/30 border border-fuchsia-800/40 text-fuchsia-400",
  },
};

export interface ContractPanelPlayer {
  contractId: string;
  playerId: string;
  playerName: string;
  overall: number;
  age: number;
  avgRatingLastSeason?: number;
  currentWage: number;
  currentYears: number;
  currentRole: SquadRole;
  happiness: number;
  releaseClause?: number | null;
}

interface HistoryEntry { round: number; offer: number; outcome: "open" | "agreed" | "rejected"; }

export function ContractPanel({
  player, theme = "classic", locale = "en", clubReputationDiscount = 0, onClose, onSigned,
  isFreeAgent = false, signingClubId, seasonId, clubId, onReleased, currentMatchday = 1,
}: {
  player: ContractPanelPlayer;
  theme?: ThemeKey;
  locale?: Locale;
  clubReputationDiscount?: number;
  onClose: () => void;
  onSigned?: (contract: any) => void;
  /** true, если это подписание свободного агента (нет текущего клуба) */
  isFreeAgent?: boolean;
  /** клуб, который подписывает агента — обязателен вместе с isFreeAgent */
  signingClubId?: string;
  /** если переданы вместе с onReleased — показываем кнопку "Отпустить игрока" */
  seasonId?: string;
  clubId?: string;
  onReleased?: () => void;
  /** текущий тур сезона — нужен, чтобы посчитать, сколько туров осталось до конца "остывания" после отказа */
  currentMatchday?: number;
}) {
  const t = getContractsCopy(locale, theme);
  const s = PANEL_STYLES[theme];
  // Акцентные цвета темы для мест, где раньше были жёстко зашиты classic-цвета
  const goodC = theme === "aurora" ? "#16a34a" : theme === "maleficent" ? "#4ade80" : "#34d399";
  const badC = theme === "aurora" ? "#e11d48" : "#f87171";
  const accentC = theme === "aurora" ? "#8b5cf6" : theme === "maleficent" ? "#e879f9" : "#10b981";
  const isMal = theme === "maleficent";
  const dangerBtn = theme === "aurora" ? "bg-rose-500 text-white hover:bg-rose-400 rounded-lg"
    : isMal ? "bg-black border border-red-700 text-red-400 hover:bg-red-950/40 rounded-none uppercase tracking-wider"
    : "bg-red-500 text-white hover:bg-red-400 rounded-lg";
  const ru = locale === "ru";

  const [role, setRole] = useState<SquadRole>(player.currentRole);

  // Рыночная оценка — считаем ДО инициализации слайдера зарплаты. У
  // свободных агентов currentWage всегда 0 (контракт истёк) — раньше
  // слайдер стартовал именно с 0, и для дорогого игрока (высокий overall)
  // это означало предложение в разы ниже рынка. За 3 раунда переговоров
  // такой разрыв не всегда успевал сойтись, особенно если сам двигал
  // ползунок вручную не туда — со стороны выглядело как "не могу подписать
  // никого дороже определённого рейтинга". Теперь стартуем с честной
  // рыночной цифры, а не с нуля.
  const initialMarketWage = calculateWageDemand(
    { overall: player.overall, age: player.age, avgRatingLastSeason: player.avgRatingLastSeason },
    { reputationDiscount: clubReputationDiscount }, player.currentRole
  );
  const [wage, setWage] = useState(player.currentWage > 0 ? player.currentWage : initialMarketWage);
  const [years, setYears] = useState(player.currentYears || 2);
  const [bonus, setBonus] = useState(0);

  const [negotiation, setNegotiation] = useState<any>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [confirmingRelease, setConfirmingRelease] = useState(false);

  // Рыночная оценка — та же формула, что и на сервере, чтобы подсказка
  // была честной и совпадала с реальной логикой переговоров.
  const marketWage = calculateWageDemand(
    { overall: player.overall, age: player.age, avgRatingLastSeason: player.avgRatingLastSeason },
    { reputationDiscount: clubReputationDiscount }, role
  );

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // Раньше это состояние не подтягивалось с сервера вовсе — окно всегда
  // открывалось "с чистого листа", даже если по этому контракту уже шли
  // переговоры (или сервер уже отклонил оффер). Теперь при открытии
  // сначала спрашиваем текущее состояние, ничего не отправляя игроку.
  useEffect(() => {
    if (!player.contractId) return;
    let cancelled = false;
    fetch(`/api/contracts/negotiate?contractId=${encodeURIComponent(player.contractId)}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        // "expired" — уже израсходованная (подписанная) запись, окно открываем с чистого листа
        if (cancelled || !data?.negotiation || data.negotiation.status === "expired") return;
        const neg = data.negotiation;
        setNegotiation(neg);
        setHistory([{ round: neg.round, offer: neg.club_offer?.wage ?? wage, outcome: neg.status }]);
        // Если игрок уже согласился — подставляем ровно те условия, на которые
        // он согласился, иначе кнопка "принять" не совпадёт с ними.
        if (neg.status === "agreed" && neg.club_offer) {
          setWage(neg.club_offer.wage); setYears(neg.club_offer.years);
          setBonus(neg.club_offer.bonus ?? 0); setRole(neg.club_offer.role);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.contractId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const sendOffer = useCallback(async (accept = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/contracts/negotiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: player.contractId,
          clubOffer: { wage, years, bonus, role },
          player: { overall: player.overall, age: player.age, avgRatingLastSeason: player.avgRatingLastSeason },
          club: { reputationDiscount: clubReputationDiscount },
          accept, seasonId, clubId,
          ...(isFreeAgent && signingClubId ? { signingClubId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "OFFER_CHANGED") throw new Error(t.termsChanged);
        throw new Error(localizeApiError(data.error) ?? "Negotiation failed");
      }

      // Принятие уже согласованных условий — в журнал новый раунд не пишем
      if (!accept) {
        setNegotiation(data.negotiation);
        setHistory(h => [...h, { round: data.negotiation.round, offer: wage, outcome: data.negotiation.status }]);
        // Ползунок зарплаты больше НЕ прыгает сам на встречное предложение
        // игрока — раньше это выглядело как "зарплата растёт сама". Запрос
        // игрока показывается отдельной строкой ниже, подставить его можно
        // кнопкой.
      }
      if (data.contract && onSigned) onSigned(data.contract);
    } catch (e: any) {
      setError(e.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [player, wage, years, bonus, role, clubReputationDiscount, onSigned, t]);

  const reactionText =
    negotiation?.status === "agreed" ? t.reactionHappy :
    negotiation?.status === "rejected" ? t.reactionAngry :
    negotiation ? t.reactionCounter : null;

  const turnsUntilRetry = negotiation?.blocked && negotiation?.retry_after_matchday
    ? Math.max(0, negotiation.retry_after_matchday - currentMatchday)
    : 0;

  // Условия, на которые игрок уже согласился. Если после этого хоть что-то
  // (зарплата, срок, бонус, роль) изменили — принять нельзя, нужно отправить
  // предложение заново (сервер проверяет то же самое).
  const agreedOffer = negotiation?.status === "agreed" ? negotiation.club_offer : null;
  const offerChanged = !!agreedOffer && !(
    Number(agreedOffer.wage) === wage && Number(agreedOffer.years) === years &&
    Number(agreedOffer.bonus ?? 0) === bonus && agreedOffer.role === role
  );
  const canAccept = negotiation?.status === "agreed" && !offerChanged;
  const playerAsk: number | null = negotiation?.status === "open" ? (negotiation.player_demand?.wage ?? null) : null;

  const gapPct = Math.round(((wage - marketWage) / marketWage) * 100);
  const gapClamped = Math.max(-40, Math.min(40, gapPct)); // для позиции маркера на шкале ниже

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={`${s.panel} animate-modal-pop`} onClick={(e) => e.stopPropagation()}>
        {/* Header — компактный, один инфо-хинт на всю логику переговоров вместо
            четырёх разбросанных по разным блокам */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className={s.title}>{t.title}</div>
            <div className={s.sub}>{player.playerName} · {player.overall} OVR · {player.age} {ru ? "лет" : "y.o."}</div>
          </div>
          <HelpHint id="contract-panel-intro" theme={theme} title={t.howItWorks}
            text={ru
              ? "Ты предлагаешь условия — игрок либо соглашается, либо (до 3 раундов) выставляет встречное предложение ближе к своей рыночной оценке. Слишком заниженный оффер могут отклонить сразу, а после отказа нужно подождать несколько туров, прежде чем подойти снова."
              : "You make an offer — the player either accepts or counters (up to 3 rounds) closer to their market value. A lowball offer can be rejected outright, and after a rejection you'll need to wait a few matchdays before trying again."} />
        </div>

        {/* Статус-баннер — раньше реакция игрока пряталась мелким текстом внизу
            под кучей других блоков. Теперь это первое, что видно, если что-то
            вообще происходит. */}
        {negotiation?.blocked ? (
          <div className={`mb-4 p-3 ${isMal ? "" : "rounded-xl"} text-sm font-bold ${s.infoBg}`}>
            ⏳ {t.statusOnCooldown(turnsUntilRetry)}
          </div>
        ) : offerChanged ? (
          <div className={`mb-4 p-3 ${isMal ? "" : "rounded-xl"} text-sm font-bold ${s.infoBg}`}>
            ✏️ {t.termsChanged}
          </div>
        ) : reactionText ? (
          <div className={`mb-4 p-3 ${isMal ? "" : "rounded-xl"} ${s.card}`}>
            <div className={`font-bold ${s.reaction}`}>{reactionText}</div>
            <div className={`${s.sub} mt-0.5`}>
              {negotiation.status === "agreed" ? t.statusAgreed : negotiation.status === "rejected" ? t.statusRejected : t.statusOpen}
            </div>
            {playerAsk != null && (
              <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-black min-w-0">{t.playerAsks}: €{playerAsk.toLocaleString()}/{ru ? "нед" : "wk"}</span>
                <button type="button" onClick={() => setWage(playerAsk)} className={`${s.secondaryBtn} !px-3 !py-1.5 text-xs font-bold`}>
                  {t.takeTheAsk}
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Обзор — три мини-колонки в один ряд вместо двух отдельных
            бордюрованных карточек (контракт/рынок) плюс отдельной полосы
            довольства ниже. */}
        <div className={`grid grid-cols-3 gap-3 p-3 mb-4 ${s.card}`}>
          <div>
            <div className={s.label}>{isFreeAgent ? (ru ? "Статус" : "Status") : t.currentDeal}</div>
            <div className="text-sm font-bold mt-1">
              {isFreeAgent ? `🆓 ${ru ? "Своб. агент" : "Free agent"}` : `€${player.currentWage.toLocaleString()}/${ru ? "нед" : "wk"}`}
            </div>
            {!isFreeAgent && <div className={`text-[11px] ${s.sub}`}>{player.currentYears} {ru ? "г. осталось" : "yr(s) left"}</div>}
          </div>
          <div>
            <div className={s.label}>{t.marketRate}</div>
            <div className="text-sm font-bold mt-1">€{marketWage.toLocaleString()}/{ru ? "нед" : "wk"}</div>
            {player.releaseClause ? <div className={`text-[11px] ${s.sub}`}>{t.releaseClause}: €{(player.releaseClause / 1_000_000).toFixed(1)}M</div> : null}
          </div>
          <div>
            <div className={`${s.label} flex items-center gap-1`}>
              {t.happiness}
              <HelpHint id="contract-happiness" theme={theme} title={t.happiness}
                text={ru
                  ? "Растёт от справедливой сделки и игрового времени, падает от заниженной зарплаты и простоя на скамейке."
                  : "Rises from a fair deal and playing time, drops from lowball wages and bench time."} />
            </div>
            <div className="text-sm font-bold mt-1 flex items-center gap-2 flex-wrap">
              <span>{player.happiness}/100</span>
              <Stars value={player.happiness / 20} theme={theme} size={12} />
              <span>{isMal ? (player.happiness >= 70 ? "[ :) ]" : player.happiness >= 40 ? "[ :| ]" : "[ >:( ]") : (player.happiness >= 70 ? "😊" : player.happiness >= 40 ? "😐" : "😠")}</span>
            </div>
            <div className={`h-1.5 rounded-full mt-1.5 ${s.barBg}`}>
              <div className={`h-1.5 rounded-full transition-all ${s.barFill}`} style={{ width: `${player.happiness}%` }} />
            </div>
          </div>
        </div>

        {/* Твоё предложение — роль + зарплата + срок + бонус объединены в ОДНУ
            карточку с внутренними разделителями вместо трёх плавающих блоков. */}
        <div className={`p-3.5 mb-4 ${s.card}`}>
          <div className={`${s.label} mb-2`}>{t.yourOffer}</div>

          <div className={`pb-3 mb-3 border-b ${s.divider}`}>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map(r => (
                <button key={r} type="button" onClick={() => setRole(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${role === r ? s.chipActive : s.chip}`}>
                  <span>{ROLE_ICON[r]}</span>
                  <span>{t[`role${r.charAt(0).toUpperCase()}${r.slice(1)}` as keyof typeof t] as string}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={`pb-3 mb-3 border-b ${s.divider}`}>
            <div className="flex items-center justify-between mb-1">
              <span className={`${s.label} flex items-center gap-1.5`}>
                {t.wage} (€/{ru ? "нед" : "wk"})
                <HelpHint id="contract-wage" theme={theme} side="right" title={t.wage}
                  text={ru
                    ? "Ползунок ограничен разумной вилкой вокруг рыночной оценки игрока. Оффер намного ниже рынка рискует получить отказ уже с первого раунда."
                    : "The slider is bounded around a fair market range. An offer far below market risks an outright rejection on the first round."} />
              </span>
              <span className="font-black text-lg">€{wage.toLocaleString()}</span>
            </div>
            {/* Шкала "ниже рынка / рынок / выше рынка" — заменяет голый текстовый
                процент, на который жаловались: на глаз понятно сразу */}
            <div className={`relative h-2 rounded-full mt-2 mb-1 ${s.barBg}`}>
              <div className="absolute inset-y-0 left-1/2 w-px bg-current opacity-20" />
              <div className={`absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full ${s.barFill}`}
                style={{ left: `${50 + (gapClamped / 40) * 50}%`, transform: "translate(-50%, -50%)" }} />
            </div>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] ${s.sub}`}>{ru ? "ниже рынка" : "below market"}</span>
              <span className="text-[11px] font-bold" style={{ color: gapPct >= 0 ? goodC : badC }}>
                {gapPct >= 0 ? "+" : ""}{gapPct}%
              </span>
              <span className={`text-[10px] ${s.sub}`}>{ru ? "выше рынка" : "above market"}</span>
            </div>
            <input type="range" className="w-full mt-2" style={{ accentColor: accentC }} min={Math.round(marketWage * 0.5)} max={Math.round(marketWage * 1.8)} step={500}
              value={wage} onChange={(e) => setWage(Number(e.target.value))} />
            <div className="flex items-center gap-2 mt-1">
              <button type="button" className={`w-7 h-7 rounded-lg flex items-center justify-center font-black transition ${s.chip}`}
                onClick={() => setWage(w => Math.max(500, w - 500))}>−</button>
              <span className={`flex-1 text-center text-[11px] ${s.sub}`}>{ru ? "точная подстройка" : "fine-tune"}</span>
              <button type="button" className={`w-7 h-7 rounded-lg flex items-center justify-center font-black transition ${s.chip}`}
                onClick={() => setWage(w => w + 500)}>+</button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className={s.label}>{t.years}</span>
              <div className="flex gap-1.5 mt-1.5 flex-wrap">
                {[1, 2, 3, 4, 5].map(y => (
                  <button key={y} type="button" onClick={() => setYears(y)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${years === y ? s.chipActive : s.chip}`}>
                    {y}{ru ? "г" : "y"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={s.label}>{t.bonus}</span>
              <div className="flex items-center gap-2 mt-1.5">
                <button type="button" className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-sm transition ${s.chip}`}
                  onClick={() => setBonus(b => Math.max(0, b - 1000))}>−</button>
                <span className="font-black text-sm flex-1 text-center">€{bonus.toLocaleString()}</span>
                <button type="button" className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-sm transition ${s.chip}`}
                  onClick={() => setBonus(b => b + 1000)}>+</button>
              </div>
            </div>
          </div>
        </div>

        {/* Журнал переговоров — компактная строка "раундов" вместо
            разлинованного списка, занимает намного меньше места по вертикали */}
        {history.length > 0 && (
          <div className="mb-4">
            <div className={`${s.label} mb-1.5`}>{t.log}</div>
            <div className="flex flex-wrap gap-1.5">
              {history.map((h, i) => (
                <div key={i} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 ${s.chip}`}>
                  <span className="opacity-60">{t.round} {h.round}</span>
                  <span>€{(h.offer / 1000).toFixed(1)}k</span>
                  <span className={h.outcome === "open" ? "opacity-50" : ""} style={h.outcome === "agreed" ? { color: goodC } : h.outcome === "rejected" ? { color: badC } : undefined}>
                    {h.outcome === "agreed" ? "✓" : h.outcome === "rejected" ? "✕" : "…"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && <div className="text-red-400 text-sm mb-3">{error}</div>}

        <div className={`flex gap-3 justify-between items-center pt-3 border-t ${s.divider}`}>
          {!isFreeAgent && seasonId && clubId && onReleased ? (
            confirmingRelease ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-red-400">
                  {ru ? "Точно? Станет своб. агентом." : "Sure? They'll become a free agent."}
                </span>
                <button
                  onClick={async () => {
                    setConfirmingRelease(false);
                    setReleasing(true);
                    try {
                      const res = await fetch("/api/contracts/release", {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ seasonId, clubId, playerId: player.playerId }),
                      });
                      if (!res.ok) throw new Error((await res.json()).error ?? "Release failed");
                      onReleased();
                      onClose();
                    } catch (e: any) {
                      setError(e.message ?? "Release failed");
                    } finally {
                      setReleasing(false);
                    }
                  }}
                  disabled={releasing || loading}
                  className={`text-xs font-black px-2.5 py-1 transition disabled:opacity-40 ${dangerBtn}`}>
                  {releasing ? "…" : (ru ? "Да, отпустить" : "Yes, release")}
                </button>
                <button onClick={() => setConfirmingRelease(false)} disabled={releasing}
                  className="text-xs font-bold opacity-60 hover:opacity-100 transition">
                  {ru ? "Отмена" : "Cancel"}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmingRelease(true)}
                disabled={releasing || loading}
                className="text-xs font-bold text-red-400 hover:text-red-300 transition disabled:opacity-40">
                🗑 {ru ? "Отпустить игрока" : "Release player"}
              </button>
            )
          ) : <span />}
          <div className="flex gap-2.5">
            <button className={`${s.secondaryBtn} text-sm py-3 px-5`} onClick={onClose} disabled={loading}>{t.cancelButton}</button>
            {canAccept ? (
              <button className={`${s.primaryBtn} text-sm py-3 px-6`} onClick={() => sendOffer(true)} disabled={loading}>
                {isFreeAgent ? (ru ? "Подписать" : "Sign player") : t.acceptButton}
              </button>
            ) : (
              <button className={`${s.primaryBtn} text-sm py-3 px-6`} onClick={() => sendOffer(false)}
                disabled={loading || (negotiation?.status === "rejected" && !negotiation?.blocked) || (negotiation?.blocked && turnsUntilRetry > 0)}>
                {loading ? "…" : offerChanged ? t.resendOffer : t.offerButton}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/*
 * ── Интеграция ────────────────────────────────────────────────────────────
 * Проп player.releaseClause — опциональный, можно не передавать, если в
 * контракте отступных нет (release_clause: null в таблице contracts).
 * Остальная интеграция не изменилась с предыдущей версии компонента —
 * см. app/squad/page.tsx, где кнопка "💰 Contract" встроена в PlayerModal
 * через onManageContract.
 */
