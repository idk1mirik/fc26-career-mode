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
export const BigPhoto = memo(function BigPhoto({ name, objectPosition = "50% 8%", imgStyle }: {
  name: string; objectPosition?: string; imgStyle?: CSSProperties;
}) {
  // стадия привязана к имени: при смене игрока автоматически начинаем с большого фото (без setState в эффекте)
  const [st, setSt] = useState<{ name: string; stage: 0 | 1 | 2 }>({ name, stage: 0 });
  const stage = st.name === name ? st.stage : 0;
  const setStage = (s: 0 | 1 | 2) => setSt({ name, stage: s });
  if (stage === 2) return null;
  if (stage === 1) {
    return (
      <img src={getPlayerPhoto(name)} alt="" loading="lazy" decoding="async" onError={() => setStage(2)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%", ...imgStyle }} />
    );
  }
  return (
    <img src={getPlayerFullPhoto(name)} alt="" loading="lazy" decoding="async" onError={() => setStage(1)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition, ...imgStyle }} />
  );
});

// ─── ФОН С БОЛЬШИМ ФОТО (под каждую тему) ──────────────────────────────────────
// variant "card"  — фото справа, слева затемнение под мини-карточку;
// variant "modal" — фото на всю шапку, плавно уходит вниз.
export const PlayerBackdrop = memo(function PlayerBackdrop({ name, theme, clubColor, variant = "card", children }: {
  name: string; theme: string; clubColor: string; variant?: "card" | "modal"; children?: ReactNode;
}) {
  const th = artTheme(theme);
  const isCard = variant === "card";

  const base =
    th === "classic"
      ? `linear-gradient(135deg, ${clubColor}66 0%, #0d1117 72%)`
      : th === "aurora"
        ? `linear-gradient(150deg, #fdf2f8 0%, ${clubColor}40 52%, #ddd6fe 100%)`
        : `linear-gradient(160deg, #1a0030 0%, #07000d 70%)`;

  const photoWrap: CSSProperties = isCard
    ? { position: "absolute", top: 0, right: "-8%", width: "82%", height: "100%", ...maskStyle("linear-gradient(to right, transparent 0%, #000 34%)") }
    : { position: "absolute", top: 0, bottom: 0, left: "14%", right: "-6%", ...maskStyle("linear-gradient(to bottom, #000 60%, transparent 100%)") };

  const photoFilter =
    th === "classic" ? "saturate(1.05) contrast(1.03)"
      : th === "aurora" ? "saturate(1.1) brightness(1.04)"
        : "grayscale(0.45) contrast(1.15) brightness(0.92)";

  const fadeTo = th === "classic" ? "#0d1117" : th === "aurora" ? "rgba(255,255,255,0.96)" : "#0a0014";

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: base }}>
      {th === "classic" && (
        <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(115deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 16px)" }} />
      )}
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at ${isCard ? "72% 30%" : "50% 28%"}, ${clubColor}${th === "aurora" ? "55" : "40"}, transparent 62%)` }} />

      <div style={photoWrap}>
        <BigPhoto name={name} objectPosition={isCard ? "50% 6%" : "50% 10%"} imgStyle={{ filter: photoFilter }} />
      </div>

      {!isCard && (
        /* затемнение слева под фамилию и OVERALL */
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none",
          background: `linear-gradient(to right, ${th === "classic" ? "rgba(5,8,14,0.78)" : th === "aurora" ? "rgba(255,255,255,0.6)" : "rgba(5,0,10,0.78)"} 0%, transparent 62%)` }} />
      )}

      {th === "maleficent" && (
        <>
          {/* пурпурный дуотон поверх фото + строки развёртки */}
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(168,85,247,0.55), rgba(232,121,249,0.22))", mixBlendMode: "color", pointerEvents: "none" }} />
          <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0 1px, transparent 1px 3px)", pointerEvents: "none" }} />
          {["top-1.5 left-1.5 border-t border-l", "top-1.5 right-1.5 border-t border-r", "bottom-1.5 left-1.5 border-b border-l", "bottom-1.5 right-1.5 border-b border-r"].map(c => (
            <span key={c} className={`absolute w-3 h-3 border-fuchsia-500/70 ${c}`} />
          ))}
        </>
      )}
      {th === "aurora" && (
        <>
          <span style={{ position: "absolute", top: isCard ? 14 : 22, right: isCard ? 16 : 30, color: "#fff", fontSize: isCard ? 14 : 22, textShadow: `0 0 10px ${clubColor}`, opacity: 0.9 }}>✦</span>
          <span style={{ position: "absolute", top: isCard ? 52 : 90, right: isCard ? 52 : 70, color: "#fff", fontSize: isCard ? 9 : 14, opacity: 0.8 }}>✦</span>
        </>
      )}

      {/* нижний переход в цвет карточки */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: isCard ? "46%" : "42%", background: `linear-gradient(to top, ${fadeTo}, transparent)`, pointerEvents: "none" }} />
      {children}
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

  return (
    <div style={{ position: "relative", width, height, flexShrink: 0 }}>
      <div style={{ position: "absolute", inset: 0, ...frame }}>
        <div style={{ position: "absolute", overflow: "hidden", ...inner }}>
          {/* лицо */}
          {!err ? (
            <img src={getPlayerPhoto(player.name)} alt={player.name} loading="lazy" decoding="async" onError={() => setErrName(player.name)}
              style={{ position: "absolute", left: "50%", bottom: "17%", transform: "translateX(-50%)", height: "70%", width: "auto", maxWidth: "none", objectFit: "contain",
                filter: th === "maleficent" ? "drop-shadow(0 0 8px rgba(217,70,239,0.55))" : "drop-shadow(0 4px 6px rgba(0,0,0,0.35))" }} />
          ) : (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: width * 0.5, opacity: 0.2 }}>👤</div>
          )}
          {/* рейтинг + позиция */}
          <div style={{ position: "absolute", top: "6%", left: "9%", zIndex: 3, lineHeight: 1 }}>
            <div style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.27, color: th === "aurora" ? ovrColor : "#fff", textShadow: th === "aurora" ? "none" : `0 0 10px ${ovrColor}aa` }}>{ovr}</div>
            <div style={{ fontFamily: numFont, fontWeight: 900, fontSize: width * 0.13, letterSpacing: "0.08em", color: textCol, opacity: 0.85, marginTop: 2 }}>{pos}</div>
          </div>
          {/* низ: флаг + герб */}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "17%", zIndex: 3, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            background: th === "aurora" ? "rgba(236,72,153,0.10)" : "rgba(0,0,0,0.45)" }}>
            {flag}
            {club ? <img src={getClubLogo(club)} alt="" onError={e => (e.currentTarget.style.display = "none")} style={{ height: "70%", width: "auto", objectFit: "contain" }} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
});
