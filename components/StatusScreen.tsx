"use client";
// components/StatusScreen.tsx — оформленный под тему экран для 404, ошибок и загрузки.
import Link from "next/link";
import type { ReactNode } from "react";
import { useThemeStore } from "@/app/store/themeStore";
import { useCareerStore } from "@/app/store/careerStore";
import { UI, uiTheme } from "@/constants/uiTokens";

const BG = { classic: "bg-[#04060f] text-white", aurora: "bg-gradient-to-br from-pink-50 via-violet-50 to-sky-50 text-pink-950", maleficent: "bg-[#04000a] text-purple-100" } as const;

export function useStatusCopy() {
  const ru = useCareerStore(s => s.locale) === "ru";
  return { ru };
}

export default function StatusScreen({ code, title, text, children }: { code: string; title: string; text: string; children?: ReactNode }) {
  const theme = uiTheme(useThemeStore(s => s.theme));
  const ui = UI[theme];
  return (
    <main className={`min-h-screen flex items-center justify-center p-6 relative overflow-hidden ${BG[theme]}`}>
      <div className="absolute inset-0 pointer-events-none opacity-[0.03]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,1) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,1) 1px,transparent 1px)", backgroundSize: "48px 48px" }} />
      <div className={`relative max-w-md w-full text-center p-8 ${ui.panel}`}>
        <div className={`${ui.hCls}`} style={{ ...ui.hStyle, fontSize: "clamp(4rem,18vw,7rem)", WebkitBackgroundClip: theme === "classic" ? undefined : "text", WebkitTextFillColor: theme === "classic" ? undefined : "transparent", ...(theme === "classic" ? { color: "#34d399", textShadow: "0 0 40px rgba(52,211,153,0.4)" } : {}) }}>{code}</div>
        <h1 className={`${ui.name} text-xl mt-2`}>{title}</h1>
        <p className={`${ui.muted} text-sm mt-2`}>{text}</p>
        <div className="mt-6 flex flex-wrap gap-3 justify-center">{children}</div>
      </div>
    </main>
  );
}

export function HomeLink() {
  const theme = uiTheme(useThemeStore(s => s.theme));
  const { ru } = useStatusCopy();
  return <Link href="/" className={`px-5 py-3 font-black ${UI[theme].ghostOn}`}>{ru ? "На главную" : "Go home"}</Link>;
}
