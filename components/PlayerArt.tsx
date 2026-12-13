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
export const PlayerBackdrop = memo(function PlayerBackdrop({ name, theme, clubColor, variant = "card", radius = 0 }: {
  name: string; theme: string; clubColor: string; variant?: "card" | "modal"; radius?: number;
}) {
  const th = artTheme(theme);
  const isCard = variant === "card";

  const base =
    th === "classic"
      ? `linear-gradient(135deg, ${clubColor}66 0%, #0d1117 72%)`
      : th === "aurora"
        ? `linear-gradient(150deg, #fdf2f8 0%, ${clubColor}40 52%, #ddd6fe 100%)`
        : `linear-gradient(160deg, #1a0030 0%, #07000d 70%)`;
  const fadeTo = th === "classic" ? "#0d1117" : th === "aurora" ? "rgba(255,255,255,0.96)" : "#0a0014";

  // Фото в своём блоке, который НЕ обрезается рамкой: в окне оно чуть выступает вправо за край шапки.
  // Снизу — только мягкое затухание, по бокам масок нет.
  const photoBox: CSSProperties = isCard
    ? { position: "absolute", right: -4, bottom: 0, width: "74%", height: "100%" }
    : { position: "absolute", top: "33%", bottom: 0, left: "6%", right: -22 };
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
      <div style={{ ...photoBox, ...maskStyle("linear-gradient(to bottom, #000 78%, transparent 100%)"), pointerEvents: "none" }}>
        <BigPhoto name={name} imgStyle={{ filter: photoFilter }} />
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

  const height = Math.round(width * 1.32);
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

  const halo = th === "aurora" ? "0 0 6px #fff, 0 0 3px #fff, 0 1px 0 #fff" : "0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(0,0,0,0.6)";

  return (
    <div style={{ position: "relative", width, height, flexShrink: 0 }}>
      <div style={{ position: "absolute", inset: 0, ...frame }}>
        <div style={{ position: "absolute", overflow: "hidden", ...inner }} />
      </div>

      {/* лицо — слой поверх рамки, голова чуть выступает за верх карточки */}
      {!err ? (
        <img src={getPlayerPhoto(player.name)} alt={player.name} loading="lazy" decoding="async" onError={() => setErrName(player.name)}
          style={{ position: "absolute", left: "50%", bottom: "15%", transform: "translateX(-50%)", height: "92%", width: "auto", maxWidth: "none", objectFit: "contain", zIndex: 2,
            filter: th === "maleficent" ? "drop-shadow(0 0 8px rgba(217,70,239,0.55))" : "drop-shadow(0 4px 6px rgba(0,0,0,0.35))" }} />
      ) : (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: width * 0.5, opacity: 0.2 }}>👤</div>
      )}

      {/* рейтинг, позиция, флаг и герб — поверх лица, в границах рамки */}
      <div style={{ position: "absolute", overflow: "hidden", zIndex: 3, pointerEvents: "none", ...inner, background: "transparent" }}>
        <div style={{ position: "absolute", top: "6%", left: "9%", lineHeight: 1 }}>
          <div style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.3, color: th === "aurora" ? ovrColor : "#fff", textShadow: halo }}>{ovr}</div>
          <div style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.15, letterSpacing: "0.08em", color: textCol, textShadow: halo, marginTop: 2 }}>{pos}</div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "17%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          background: th === "aurora" ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)" }}>
          {flag}
          {club ? <img src={getClubLogo(club)} alt="" onError={e => (e.currentTarget.style.display = "none")} style={{ height: "70%", width: "auto", objectFit: "contain" }} /> : null}
        </div>
      </div>
    </div>
  );
});
