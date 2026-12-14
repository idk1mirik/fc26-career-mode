"use client";
// components/SigningCelebration.tsx — короткий праздник при подписании игрока: конфетти, карточка с лицом, надпись «Подписан!».
// Оформление под тему. Закрывается сам (~2.6 с) или по клику.
import { useEffect, useState } from "react";
import { feedback } from "@/lib/feedback";
import { FaceTile, artTheme } from "@/components/PlayerArt";
import { getRatingColor, FlagImage } from "@/app/lib/playerComponents";

const PALETTE = {
  classic: ["#fbbf24", "#34d399", "#ffffff", "#60a5fa"],
  aurora: ["#f9a8d4", "#c4b5fd", "#7dd3fc", "#fde68a"],
  maleficent: ["#e879f9", "#a855f7", "#22d3ee", "#f43f5e"],
} as const;

export default function SigningCelebration({ player, theme, locale, onDone }: {
  player: { name: string; overall?: number; position?: string; team?: string; club?: string; nationality?: string; nation?: string };
  theme: string; locale: string; onDone: () => void;
}) {
  const th = artTheme(theme);
  const colors = PALETTE[th];
  // случайные параметры считаем один раз при создании
  const [bits] = useState(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100, dx: (Math.random() - 0.5) * 160, rot: 360 + Math.random() * 720,
    dur: 1.8 + Math.random() * 1.4, delay: Math.random() * 0.5, size: 6 + Math.random() * 8,
    color: colors[i % colors.length], round: th !== "maleficent" && i % 3 !== 0,
    star: th === "aurora" && i % 4 === 0,
  })));
  useEffect(() => { feedback.sign(); const id = setTimeout(onDone, 2600); return () => clearTimeout(id); }, [onDone]);

  const ovr = player.overall ?? 75;
  const ovrColor = getRatingColor(ovr, th);
  const accent = th === "classic" ? "#fbbf24" : th === "aurora" ? "#ec4899" : "#e879f9";
  const label = locale === "ru" ? "ПОДПИСАН!" : "SIGNED!";

  return (
    <div className="fixed inset-0 z-[1300] flex flex-col items-center justify-center cursor-pointer" onClick={onDone}
      style={{ background: th === "aurora" ? "rgba(131,24,67,0.35)" : "rgba(0,0,0,0.78)", backdropFilter: "blur(5px)", animation: "signBackdrop .25s ease both" }}>
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {bits.map((b, i) => (
          <span key={i} className="confetti-bit" style={{
            left: `${b.left}%`, width: b.size, height: b.star ? undefined : b.size * (b.round ? 1 : 0.5), background: b.star ? "transparent" : b.color,
            borderRadius: b.round ? "50%" : 0, color: b.color, fontSize: b.size * 1.8, lineHeight: 1,
            ["--dx" as string]: `${b.dx}px`, ["--rot" as string]: `${b.rot}deg`, ["--dur" as string]: `${b.dur}s`, ["--delay" as string]: `${b.delay}s`,
          }}>{b.star ? "✦" : null}</span>
        ))}
      </div>
      <div style={{ animation: "signCard .6s cubic-bezier(.16,1,.3,1) both", filter: `drop-shadow(0 0 40px ${accent}88)` }}>
        <FaceTile player={{ ...player, club: player.team ?? player.club }} theme={th} clubColor={accent} ovrColor={ovrColor} width={150}
          flag={<FlagImage country={player.nationality || player.nation || ""} size={14} />} />
      </div>
      <div className="mt-6 text-center" style={{ animation: "signText .6s cubic-bezier(.16,1,.3,1) .35s both" }}>
        <div className="font-black text-4xl sm:text-5xl"
          style={{ color: th === "aurora" ? "#9d174d" : "#fff", fontFamily: th === "classic" ? "'Bebas Neue',sans-serif" : th === "aurora" ? "'Fraunces',serif" : "'Share Tech Mono',monospace",
            textShadow: th === "aurora" ? "0 0 12px #fff" : `0 0 28px ${accent}`, letterSpacing: "0.08em" }}>{label}</div>
        <div className="mt-1 text-base font-bold" style={{ color: th === "aurora" ? "#831843" : "rgba(255,255,255,0.85)" }}>{player.name}</div>
      </div>
    </div>
  );
}
