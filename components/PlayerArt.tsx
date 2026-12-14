"use client";
// components/PlayerArt.tsx
//
// Визуал игрока в стиле карточек FC Mobile:
//   • BigPhoto / PlayerBackdrop — БОЛЬШОЕ фото (бакет players_full), обрезанное по верхней части
//     тела, как фон карточки или шапки окна игрока;
//   • FaceTile — мини-карточка, на которой ТОЛЬКО лицо (бакет players) + рейтинг и позиция.
// У каждой темы (classic / aurora / maleficent) своё оформление, обрезка и маски.
import { memo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { getPlayerPhoto, getPlayerFullPhoto, getClubLogo } from "@/lib/images";

export type PlayerLike = { name: string; overall?: number; ovr?: number; position?: string; club?: string; team?: string; [k: string]: unknown };
export type ArtTheme = "classic" | "aurora" | "maleficent";
export const artTheme = (t: string | null | undefined): ArtTheme => (t === "aurora" || t === "maleficent" ? t : "classic");

const maskStyle = (gradient: string): CSSProperties => ({ WebkitMaskImage: gradient, maskImage: gradient });

// ─── БОЛЬШОЕ ФОТО ──────────────────────────────────────────────────────────────
// Цепочка: большое фото → (если нет) лицо → (если нет) ничего, фон остаётся градиентом.
export const BigPhoto = memo(function BigPhoto({ name, objectPosition = "100% 100%", imgStyle }: {
  name: string; objectPosition?: string; imgStyle?: CSSProperties;
}) {
  // стадия привязана к имени: при смене игрока автоматически начинаем с большого фото (без setState в эффекте)
  const [st, setSt] = useState<{ name: string; stage: 0 | 1 | 2 }>({ name, stage: 0 });
  const stage = st.name === name ? st.stage : 0;
  const setStage = (s: 0 | 1 | 2) => setSt({ name, stage: s });
  if (stage === 2) return null;
  // objectFit: contain — фото показывается ЦЕЛИКОМ, ничего не обрезается
  const common: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", objectPosition, ...imgStyle };
  return stage === 1
    ? <img src={getPlayerPhoto(name)} alt="" loading="lazy" decoding="async" onError={() => setStage(2)} style={common} />
    : <img src={getPlayerFullPhoto(name)} alt="" loading="lazy" decoding="async" onError={() => setStage(1)} style={common} />;
});

// ─── ФОН С БОЛЬШИМ ФОТО (под каждую тему) ──────────────────────────────────────
// variant "card"  — фото справа, слева затемнение под мини-карточку;
// variant "modal" — фото на всю шапку, плавно уходит вниз.
export const PlayerBackdrop = memo(function PlayerBackdrop({ name, theme, clubColor, variant = "card", radius = 0, fadeColor }: {
  name: string; theme: string; clubColor: string; variant?: "card" | "modal"; radius?: number; fadeColor?: string;
}) {
  const th = artTheme(theme);
  const isCard = variant === "card";

  const base =
    th === "classic"
      ? `linear-gradient(135deg, ${clubColor}66 0%, #0d1117 72%)`
      : th === "aurora"
        ? `linear-gradient(150deg, #fdf2f8 0%, ${clubColor}40 52%, #ddd6fe 100%)`
        : `linear-gradient(160deg, #1a0030 0%, #07000d 70%)`;
  const fadeTo = fadeColor ?? (th === "classic" ? "#0d1117" : th === "aurora" ? "rgba(255,255,255,0.96)" : "#0a0014");

  // Фото в своём блоке, который НЕ обрезается рамкой: в окне оно чуть выступает вправо за край шапки.
  // Снизу — только мягкое затухание, по бокам масок нет.
  const cardBox: CSSProperties = { position: "absolute", right: -4, bottom: 0, width: "92%", height: "100%" };
  // окно игрока: фигура от нижнего края, голова чуть выше шапки. На телефоне фото живёт справа, текст слева.
  const modalBox = "absolute top-[-4%] bottom-0 left-[34%] right-[-10px] sm:top-[9%] sm:bottom-[1%] sm:left-[-9%] sm:right-[-9%]";
  const photoFilter =
    th === "classic" ? "saturate(1.05) contrast(1.03)"
      : th === "aurora" ? "saturate(1.1) brightness(1.04)"
        : "grayscale(0.45) contrast(1.15) brightness(0.92)";

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* фон и декор — обрезаются по форме шапки */}
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: base, borderRadius: radius }}>
        {th === "classic" && (
          <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(115deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 16px)" }} />
        )}
        <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at ${isCard ? "72% 40%" : "62% 62%"}, ${clubColor}${th === "aurora" ? "55" : "40"}, transparent 62%)` }} />
        {th === "maleficent" && (
          <>
            <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0 1px, transparent 1px 3px)", pointerEvents: "none" }} />
            {["top-1.5 left-1.5 border-t border-l", "top-1.5 right-1.5 border-t border-r", "bottom-1.5 left-1.5 border-b border-l", "bottom-1.5 right-1.5 border-b border-r"].map(c => (
              <span key={c} className={`absolute w-3 h-3 border-fuchsia-500/70 ${c}`} />
            ))}
          </>
        )}
        {th === "aurora" && (
          <>
            <span style={{ position: "absolute", top: isCard ? 14 : 22, right: isCard ? 16 : 40, color: "#fff", fontSize: isCard ? 14 : 22, textShadow: `0 0 10px ${clubColor}`, opacity: 0.9 }}>✦</span>
            <span style={{ position: "absolute", top: isCard ? 52 : 90, right: isCard ? 52 : 70, color: "#fff", fontSize: isCard ? 9 : 14, opacity: 0.8 }}>✦</span>
          </>
        )}
      </div>

      {/* большое фото целиком */}
      <div className={isCard ? undefined : modalBox} style={{ ...(isCard ? cardBox : {}), ...maskStyle("linear-gradient(to bottom, #000 88%, transparent 100%)"), pointerEvents: "none" }}>
        <BigPhoto name={name} objectPosition={isCard ? "100% 100%" : "50% 82%"} imgStyle={{ filter: photoFilter }} />
      </div>

      {/* пурпурный дуотон для maleficent поверх фото */}
      {th === "maleficent" && (
        <div style={{ position: "absolute", inset: 0, borderRadius: radius, background: "linear-gradient(180deg, rgba(168,85,247,0.45), rgba(232,121,249,0.18))", mixBlendMode: "color", pointerEvents: "none" }} />
      )}

      {/* карточка: нижний переход в цвет карточки */}
      {isCard && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "34%", background: `linear-gradient(to top, ${fadeTo}, transparent)`, pointerEvents: "none" }} />
      )}
    </div>
  );
});

// ─── МИНИ-КАРТОЧКА ТОЛЬКО С ЛИЦОМ ──────────────────────────────────────────────
export const FaceTile = memo(function FaceTile({ player, theme, clubColor, ovrColor, flag, width = 92 }: {
  player: PlayerLike; theme: string; clubColor: string; ovrColor: string; flag?: ReactNode; width?: number;
}) {
  const th = artTheme(theme);
  const [errName, setErrName] = useState<string | null>(null);
  const err = errName === player.name;

  const height = Math.round(width * 1.42);
  const ovr = player.overall ?? player.ovr ?? 75;
  const pos = player.position || "CM";
  const club = player.club || player.team || "";

  const chamfer = "polygon(0 9%, 12% 0, 88% 0, 100% 9%, 100% 91%, 88% 100%, 12% 100%, 0 91%)";

  const frame: CSSProperties =
    th === "classic"
      ? { background: `linear-gradient(160deg, ${clubColor}, #1f2937 55%, ${clubColor}aa)`, clipPath: chamfer, filter: `drop-shadow(0 6px 14px ${clubColor}66)` }
      : th === "aurora"
        ? { background: "linear-gradient(150deg,#f9a8d4,#c4b5fd,#7dd3fc)", borderRadius: width * 0.26, boxShadow: `0 8px 22px ${clubColor}55` }
        : { background: "linear-gradient(160deg,#e879f9,#6d28d9)", borderRadius: 0, boxShadow: "0 0 18px rgba(217,70,239,0.55)" };

  const inner: CSSProperties =
    th === "classic"
      ? { background: `linear-gradient(170deg, ${clubColor}40, #0b1018 62%)`, clipPath: chamfer, inset: 2 }
      : th === "aurora"
        ? { background: "linear-gradient(170deg,#fff,#fdf2f8 60%,#ede9fe)", borderRadius: width * 0.26 - 2, inset: 2.5 }
        : { background: "linear-gradient(170deg,#1b0630,#05000a 70%)", borderRadius: 0, inset: 1.5 };

  const numFont = th === "classic" ? "'Bebas Neue',sans-serif" : th === "aurora" ? "'Fraunces',serif" : "'Share Tech Mono',monospace";
  const textCol = th === "aurora" ? "#831843" : "#fff";

  const lineCol = th === "aurora" ? "rgba(131,24,67,0.18)" : "rgba(255,255,255,0.14)";

  return (
    <div style={{ position: "relative", width, height, flexShrink: 0 }}>
      <div style={{ position: "absolute", inset: 0, ...frame }}>
        {/* три зоны, которые не перекрываются: шапка (рейтинг/позиция) → лицо → флаг и герб */}
        <div style={{ position: "absolute", overflow: "hidden", display: "flex", flexDirection: "column", ...inner }}>
          <div style={{ height: "23%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 9%", borderBottom: `1px solid ${lineCol}`, background: th === "aurora" ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.3)" }}>
            <span style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.25, lineHeight: 1, color: th === "aurora" ? ovrColor : "#fff", textShadow: th === "aurora" ? "none" : `0 0 8px ${ovrColor}aa` }}>{ovr}</span>
            <span style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.14, letterSpacing: "0.06em", color: textCol, opacity: 0.9 }}>{pos}</span>
          </div>
          <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
            {!err ? (
              <img src={getPlayerPhoto(player.name)} alt={player.name} loading="lazy" decoding="async" onError={() => setErrName(player.name)}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%",
                  filter: th === "maleficent" ? "drop-shadow(0 0 8px rgba(217,70,239,0.55))" : "drop-shadow(0 4px 6px rgba(0,0,0,0.35))" }} />
            ) : (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: width * 0.4, opacity: 0.2 }}>👤</div>
            )}
          </div>
          <div style={{ height: "16%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, borderTop: `1px solid ${lineCol}`,
            background: th === "aurora" ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.45)" }}>
            {flag}
            {club ? <img src={getClubLogo(club)} alt="" onError={e => (e.currentTarget.style.display = "none")} style={{ height: "68%", width: "auto", objectFit: "contain" }} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
});

// ─── РЕДКИЕ ИГРОКИ ──────────────────────────────────────────────────────────────
/** 0 — обычный, 1 — звезда (86–89), 2 — элита (90+). */
export const eliteTier = (ovr: number): 0 | 1 | 2 => (ovr >= 90 ? 2 : ovr >= 86 ? 1 : 0);

/** Рамка и блик поверх карточки. Родитель должен быть relative (и обычно overflow-hidden). */
export function EliteOverlay({ ovr, theme }: { ovr: number; theme: string }) {
  const tier = eliteTier(ovr);
  if (!tier) return null;
  const th = artTheme(theme);
  const c = th === "classic" ? "#fbbf24" : th === "aurora" ? "#c084fc" : "#e879f9";
  const glow = th === "classic" ? "rgba(251,191,36,0.35)" : th === "aurora" ? "rgba(192,132,252,0.4)" : "rgba(217,70,239,0.5)";
  return (
    <div className={tier === 2 ? "elite-sheen" : undefined} aria-hidden
      style={{ position: "absolute", inset: 0, zIndex: 30, pointerEvents: "none", overflow: "hidden", borderRadius: "inherit",
        border: `${tier === 2 ? 2 : 1.5}px solid ${c}${tier === 2 ? "" : "88"}`,
        boxShadow: `inset 0 0 ${tier === 2 ? 26 : 14}px ${glow}, 0 0 ${tier === 2 ? 22 : 0}px ${glow}`,
        ["--elite-sheen" as string]: th === "aurora" ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.25)" }} />
  );
}

// ─── СКЕЛЕТОНЫ ──────────────────────────────────────────────────────────────────
/** Заглушка карточки игрока на время загрузки. */
export function PlayerCardSkeleton({ theme, height = 330 }: { theme: string; height?: number }) {
  const th = artTheme(theme);
  const box = th === "classic" ? "bg-white/[0.03] border border-white/[0.07] rounded-2xl" : th === "aurora" ? "bg-white/70 border border-pink-100 rounded-[28px]" : "bg-black/60 border border-purple-900/40 rounded-none";
  const bar = th === "classic" ? "bg-white/[0.07]" : th === "aurora" ? "bg-pink-100" : "bg-purple-950/60";
  const hi = th === "aurora" ? "rgba(255,255,255,0.9)" : th === "maleficent" ? "rgba(217,70,239,0.14)" : "rgba(255,255,255,0.08)";
  return (
    <div className={`relative overflow-hidden ${box}`} style={{ height, ["--sk-hi" as string]: hi }}>
      <div className={`h-[150px] sm:h-[190px] ${bar} sk-shimmer`} />
      <div className="p-3 space-y-2.5">
        <div className={`h-4 w-3/4 rounded ${bar}`} />
        <div className={`h-3 w-1/2 rounded ${bar}`} />
        <div className="grid grid-cols-3 gap-2 pt-1">{[0, 1, 2].map(i => <div key={i} className={`h-9 rounded-lg ${bar}`} />)}</div>
      </div>
      <div className="absolute inset-0 sk-shimmer pointer-events-none" />
    </div>
  );
}

export function SkeletonGrid({ theme, count = 10, height }: { theme: string; count?: number; height?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
      {Array.from({ length: count }, (_, i) => <PlayerCardSkeleton key={i} theme={theme} height={height} />)}
    </div>
  );
}

/** Рамка аватара на поле/в списке для звёзд (86+) и элиты (90+). Пустой объект для обычных игроков. */
export function eliteRing(tier: 0 | 1 | 2, theme: string): CSSProperties {
  if (!tier) return {};
  const th = artTheme(theme);
  const c = th === "classic" ? "#fbbf24" : th === "aurora" ? "#c084fc" : "#e879f9";
  return { borderColor: c, boxShadow: `0 0 ${tier === 2 ? 16 : 8}px ${c}${tier === 2 ? "cc" : "77"}` };
}
