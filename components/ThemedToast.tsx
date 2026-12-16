"use client";
// components/ThemedToast.tsx — уведомление в стиле текущей темы. Снизу по центру на телефоне, справа на десктопе.
import { useEffect, useRef } from "react";
import { feedback } from "@/lib/feedback";
import { artTheme } from "@/components/PlayerArt";

export default function ThemedToast({ text, kind, theme, onClose, ms = 3200 }: {
  text: string; kind: "ok" | "err"; theme: string; onClose?: () => void; ms?: number;
}) {
  const th = artTheme(theme);
  // onClose держим в ref: родитель передаёт новую функцию на каждом рендере, это не должно сбрасывать таймер и повторять звук
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => { if (kind === "ok") feedback.ok(); else feedback.error(); }, [text, kind]);
  useEffect(() => {
    const id = setTimeout(() => closeRef.current?.(), ms);
    return () => clearTimeout(id);
  }, [text, kind, ms]);

  const ok = kind === "ok";
  const look =
    th === "classic"
      ? { box: `rounded-2xl border ${ok ? "bg-emerald-500 text-slate-950 border-emerald-300" : "bg-red-500 text-white border-red-300"} font-black`, icon: ok ? "✓" : "!" , font: "font-mono uppercase tracking-wider text-xs" }
      : th === "aurora"
        ? { box: `rounded-3xl border-2 ${ok ? "bg-gradient-to-r from-pink-400 to-violet-500 text-white border-white/70" : "bg-gradient-to-r from-rose-500 to-red-500 text-white border-white/70"} font-bold shadow-[0_10px_30px_rgba(236,72,153,0.35)]`, icon: ok ? "✦" : "✕", font: "text-sm" }
        : { box: `rounded-none border ${ok ? "bg-black text-fuchsia-300 border-fuchsia-500 shadow-[0_0_24px_rgba(217,70,239,0.45)]" : "bg-black text-red-400 border-red-500 shadow-[0_0_24px_rgba(239,68,68,0.45)]"} font-black`, icon: ok ? ">_" : "[!]", font: "font-mono uppercase tracking-widest text-xs" };

  return (
    <div role="status" aria-live="polite" onClick={onClose}
      className={`fixed z-[1400] left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 flex items-center gap-3 px-5 py-3 max-w-[92vw] shadow-2xl cursor-pointer ${look.box} ${look.font}`}
      style={{ bottom: "max(1.5rem, env(safe-area-inset-bottom))", animation: "pkIn .35s cubic-bezier(.16,1,.3,1) both" }}>
      <span className="shrink-0 font-black">{look.icon}</span>
      <span className="min-w-0 break-words">{text}</span>
    </div>
  );
}
