// constants/uiTokens.ts — единые токены оформления тем (classic / aurora / maleficent).
import type { CSSProperties } from "react";

const UI_BASE = {
  classic: {
    panel: "bg-slate-950/70 border border-white/[0.06] rounded-[28px]",
    eyebrow: "text-emerald-400 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "uppercase italic text-white font-black leading-none",
    hStyle: { fontFamily: "'Bebas Neue',sans-serif" } as CSSProperties,
    card: "bg-slate-950 border border-white/[0.06] rounded-[24px]",
    cardHover: "hover:border-white/25 hover:-translate-y-0.5",
    name: "uppercase italic font-black text-white",
    sub: "text-white/45 uppercase tracking-[0.3em] text-[9px] font-bold font-mono",
    chip: "bg-white/[0.04] border border-white/[0.08] text-slate-300 rounded-xl",
    input: "bg-slate-950 border border-white/[0.08] text-white placeholder-slate-600 rounded-2xl font-mono",
    ghost: "border border-white/10 bg-white/[0.04] text-white/60 hover:bg-white/[0.09] hover:text-white rounded-2xl font-mono text-xs uppercase tracking-widest",
    ghostOn: "border border-emerald-400/50 bg-emerald-500/15 text-emerald-300 rounded-2xl font-mono text-xs uppercase tracking-widest",
    logoR: 18, logoBg: "rgba(255,255,255,0.06)", logoBd: "1px solid rgba(255,255,255,0.10)",
    muted: "text-white/55 font-mono", text: "text-white", accent: "#34d399", divider: "border-white/5",
  },
  aurora: {
    panel: "bg-white/70 border-2 border-pink-100 rounded-[32px] shadow-[0_4px_20px_rgba(236,72,153,0.07)]",
    eyebrow: "text-violet-500 text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "font-black leading-none text-transparent bg-clip-text",
    hStyle: { fontFamily: "'Fraunces',serif", backgroundImage: "linear-gradient(135deg,#a855f7,#ec4899)" } as CSSProperties,
    card: "bg-white border-2 border-pink-100 rounded-[28px] shadow-[0_4px_16px_rgba(236,72,153,0.06)]",
    cardHover: "hover:border-pink-300 hover:-translate-y-0.5",
    name: "font-black text-pink-950",
    sub: "text-pink-800/65 uppercase tracking-widest text-[9px] font-bold",
    chip: "bg-pink-50 border border-pink-100 text-pink-800 rounded-xl",
    input: "bg-white border-2 border-pink-100 text-pink-950 placeholder-pink-300 rounded-2xl",
    ghost: "border-2 border-violet-200 bg-white/60 text-violet-600 hover:bg-violet-50 rounded-2xl text-sm font-bold",
    ghostOn: "border-2 border-pink-300 bg-gradient-to-r from-pink-100 to-violet-100 text-violet-700 rounded-2xl text-sm font-bold",
    logoR: 18, logoBg: "rgba(255,255,255,0.9)", logoBd: "2px solid rgba(236,72,153,0.12)",
    muted: "text-pink-900/65", text: "text-pink-950", accent: "#a855f7", divider: "border-pink-100",
  },
  maleficent: {
    panel: "bg-black/80 border border-purple-900/50 rounded-none",
    eyebrow: "text-fuchsia-500/60 font-mono text-[10px] uppercase tracking-[0.5em] font-black",
    hCls: "font-black leading-none text-transparent bg-clip-text uppercase tracking-wider",
    hStyle: { fontFamily: "'Share Tech Mono',monospace", backgroundImage: "linear-gradient(180deg,#e879f9,#a855f7,#7c3aed)" } as CSSProperties,
    card: "bg-black border border-purple-950/60 rounded-none",
    cardHover: "hover:border-purple-600/60 hover:-translate-y-0.5",
    name: "uppercase font-black text-fuchsia-400 font-mono tracking-wide",
    sub: "text-purple-400/65 uppercase tracking-[0.3em] text-[9px] font-bold font-mono",
    chip: "bg-purple-950/30 border border-purple-900/40 text-purple-300 rounded-none font-mono",
    input: "bg-black/60 border border-purple-900/40 text-fuchsia-400 placeholder-purple-900 rounded-none font-mono",
    ghost: "border border-purple-900/60 bg-black/60 text-purple-400 hover:border-fuchsia-500 hover:text-fuchsia-400 font-mono text-xs uppercase tracking-widest rounded-none",
    ghostOn: "border border-fuchsia-500 bg-fuchsia-950/40 text-fuchsia-300 font-mono text-xs uppercase tracking-widest rounded-none",
    logoR: 0, logoBg: "rgba(88,28,135,0.15)", logoBd: "1px solid rgba(168,85,247,0.20)",
    muted: "text-purple-400/75 font-mono", text: "text-purple-100", accent: "#e879f9", divider: "border-purple-900/30",
  },
} as const;

// Дополнительные токены, которыми пользуются лобби, чат, список комнат и панель хода.
const UI_EXTRA = {
  classic: {
    row: "bg-white/[0.03] border border-white/[0.06] rounded-2xl",
    avatar: "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 rounded-full",
    code: "text-emerald-400", codeEdge: "rgba(52,211,153,0.35)",
    head: "uppercase italic text-white font-black", headFont: "'Bebas Neue',sans-serif",
    hex: "#34d399", bubbleShape: "rounded-2xl", pill: "rounded-full",
  },
  aurora: {
    row: "bg-white border-2 border-pink-100 rounded-2xl",
    avatar: "bg-gradient-to-br from-pink-300 to-violet-400 text-white rounded-full",
    code: "text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-violet-500", codeEdge: "#f9a8d4",
    head: "text-violet-900 font-black", headFont: "'Fraunces',serif",
    hex: "#ec4899", bubbleShape: "rounded-3xl", pill: "rounded-full",
  },
  maleficent: {
    row: "bg-black border border-purple-950/70 rounded-none",
    avatar: "bg-fuchsia-950/60 text-fuchsia-300 border border-fuchsia-700/70 rounded-none font-mono",
    code: "text-fuchsia-400 [text-shadow:0_0_22px_#d946ef]", codeEdge: "rgba(192,38,211,0.55)",
    head: "uppercase text-fuchsia-300 font-black font-mono tracking-wider", headFont: "'Share Tech Mono',monospace",
    hex: "#d946ef", bubbleShape: "rounded-none", pill: "rounded-none",
  },
} as const;

export type UiTheme = "classic" | "aurora" | "maleficent";
/** Любое значение темы из стора → одна из трёх тем (по умолчанию classic). */
export const uiTheme = (t: string | null | undefined): UiTheme => (t === "aurora" || t === "maleficent" ? t : "classic");

/**
 * ЕДИНЫЙ ИСТОЧНИК оформления трёх тем для «мультиплеерной» части и новых компонентов:
 * панели, карточки, заголовки, чипы, поля ввода, кнопки, аватарки, формы пузырей, акцентный цвет.
 * roomTheme.ts и RoomPicker.tsx берут стили отсюда — менять вид темы нужно здесь, в одном месте.
 */
export const UI = {
  classic: { ...UI_BASE.classic, ...UI_EXTRA.classic },
  aurora: { ...UI_BASE.aurora, ...UI_EXTRA.aurora },
  maleficent: { ...UI_BASE.maleficent, ...UI_EXTRA.maleficent },
} as const;
