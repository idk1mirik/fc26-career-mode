// components/room/roomTheme.ts — классы лобби для трёх тем проекта (classic / aurora / maleficent).
// Общие вещи (панель, строка, аватар, шрифт заголовков, акцент, формы) берутся из constants/uiTokens.ts.
import { UI } from "@/constants/uiTokens";

export interface RoomTheme {
  page: string; card: string; title: string; accent: string; muted: string; input: string;
  btn: string; btnGhost: string; btnDanger: string; chipOn: string; chipOff: string; chipBlocked: string;
  mine: string; rowSystem: string; bubbleMe: string; bubbleOther: string;
  row: string; avatar: string; code: string; codeEdge: string; head: string; headFont: string;
  hex: string; bubbleShape: string; pill: string;
}
export const ROOM_THEMES: Record<string, RoomTheme> = {
  classic: {
    page: "bg-[#04060f] text-slate-100", card: UI.classic.panel,
    title: "text-white font-black tracking-tight", accent: "text-emerald-400", muted: "text-slate-400",
    input: "bg-slate-950 border border-white/[0.08] text-white placeholder-slate-600 focus:border-emerald-500 outline-none rounded-2xl px-4 py-3 font-mono",
    btn: "bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black font-mono uppercase tracking-widest text-xs rounded-2xl px-6 py-3.5 transition hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0",
    btnGhost: "border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] hover:text-white text-white/70 font-mono uppercase tracking-widest text-xs rounded-2xl px-4 py-2.5 transition",
    btnDanger: "border border-red-500/40 text-red-400 hover:bg-red-500/10 rounded-xl px-3 py-1 text-[10px] font-mono uppercase tracking-widest transition",
    chipOn: "border-emerald-500 bg-emerald-500/15 text-emerald-300", chipOff: "border-slate-700 hover:border-slate-500 text-slate-200", chipBlocked: "border-slate-800 text-slate-600 cursor-not-allowed",
    mine: "ring-1 ring-emerald-500/60", rowSystem: "text-slate-500", bubbleMe: "bg-emerald-500/20 text-emerald-50", bubbleOther: "bg-slate-800 text-slate-100",
    row: UI.classic.row, avatar: UI.classic.avatar,
    code: UI.classic.code, codeEdge: UI.classic.codeEdge, head: UI.classic.head, headFont: UI.classic.headFont,
    hex: UI.classic.hex, bubbleShape: UI.classic.bubbleShape, pill: UI.classic.pill,
  },
  aurora: {
    page: "bg-gradient-to-br from-pink-50 via-violet-50 to-sky-50 text-slate-800", card: UI.aurora.panel,
    title: "text-violet-900 font-black tracking-tight", accent: "text-pink-600", muted: "text-slate-500",
    input: "bg-white border-2 border-pink-100 text-pink-950 placeholder-pink-300 focus:border-pink-400 outline-none rounded-2xl px-4 py-3",
    btn: "bg-gradient-to-r from-pink-400 to-violet-500 hover:from-pink-500 hover:to-violet-600 text-white font-black rounded-2xl px-6 py-3.5 shadow-[0_6px_18px_rgba(236,72,153,0.25)] transition hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0",
    btnGhost: "border-2 border-violet-200 bg-white/60 hover:bg-violet-50 text-violet-600 font-bold rounded-2xl px-4 py-2.5 transition",
    btnDanger: "border-2 border-red-200 text-red-500 hover:bg-red-50 rounded-xl px-3 py-1 text-xs font-bold transition",
    chipOn: "border-pink-400 bg-pink-100 text-pink-700", chipOff: "border-pink-100 hover:border-pink-300 text-slate-700", chipBlocked: "border-slate-100 text-slate-300 cursor-not-allowed",
    mine: "ring-2 ring-pink-300", rowSystem: "text-slate-400", bubbleMe: "bg-pink-100 text-pink-900", bubbleOther: "bg-violet-100 text-violet-900",
    row: UI.aurora.row, avatar: UI.aurora.avatar,
    code: UI.aurora.code, codeEdge: UI.aurora.codeEdge, head: UI.aurora.head, headFont: UI.aurora.headFont,
    hex: UI.aurora.hex, bubbleShape: UI.aurora.bubbleShape, pill: UI.aurora.pill,
  },
  maleficent: {
    page: "bg-[#04000a] text-purple-100", card: UI.maleficent.panel,
    title: "text-fuchsia-300 font-black tracking-tight font-mono", accent: "text-fuchsia-400", muted: "text-purple-300/60",
    input: "bg-black/60 border border-purple-900/40 text-fuchsia-300 placeholder-purple-900 focus:border-fuchsia-500 outline-none rounded-none px-4 py-3 font-mono",
    btn: "bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black font-mono uppercase tracking-widest text-xs rounded-none px-6 py-3.5 shadow-[0_0_18px_rgba(217,70,239,0.35)] transition disabled:opacity-40 disabled:cursor-not-allowed",
    btnGhost: "border border-purple-900/60 bg-black/60 hover:border-fuchsia-500 hover:text-fuchsia-400 text-purple-400 font-mono uppercase tracking-widest text-xs rounded-none px-4 py-2.5 transition",
    btnDanger: "border border-red-600/50 text-red-400 hover:bg-red-900/20 rounded-none px-3 py-1 text-[10px] font-mono uppercase tracking-widest transition",
    chipOn: "border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-200", chipOff: "border-purple-900 hover:border-purple-600 text-purple-200", chipBlocked: "border-purple-950 text-purple-900 cursor-not-allowed",
    mine: "ring-1 ring-fuchsia-500/60", rowSystem: "text-purple-400/50", bubbleMe: "bg-fuchsia-500/20 text-fuchsia-50", bubbleOther: "bg-purple-900/40 text-purple-100",
    row: UI.maleficent.row, avatar: UI.maleficent.avatar,
    code: UI.maleficent.code, codeEdge: UI.maleficent.codeEdge, head: UI.maleficent.head, headFont: UI.maleficent.headFont,
    hex: UI.maleficent.hex, bubbleShape: UI.maleficent.bubbleShape, pill: UI.maleficent.pill,
  },
};
export const getRoomTheme = (t: string): RoomTheme => ROOM_THEMES[t] ?? ROOM_THEMES.classic;
