"use client";
// components/NetworkStatus.tsx — плашка «нет соединения» (полезно с установленным приложением на телефоне).
import { useEffect, useState } from "react";
import { useThemeStore } from "@/app/store/themeStore";
import { useCareerStore } from "@/app/store/careerStore";
import { uiTheme } from "@/constants/uiTokens";

export default function NetworkStatus() {
  const [online, setOnline] = useState(true);
  const theme = uiTheme(useThemeStore(s => s.theme));
  const ru = useCareerStore(s => s.locale) === "ru";
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  if (online) return null;
  const look = theme === "classic" ? "bg-amber-500 text-black font-mono uppercase tracking-widest text-[11px]" : theme === "aurora" ? "bg-gradient-to-r from-amber-300 to-pink-300 text-pink-950 font-bold text-xs" : "bg-black text-amber-300 border-b border-amber-400/60 font-mono uppercase tracking-widest text-[11px]";
  return (
    <div role="alert" className={`fixed top-0 inset-x-0 z-[1500] text-center py-2 px-3 ${look}`} style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
      {theme === "maleficent" ? ">_ " : "⚠ "}{ru ? "Нет соединения — изменения не сохранятся, пока не появится сеть" : "You're offline — changes won't be saved until you're back online"}
    </div>
  );
}
