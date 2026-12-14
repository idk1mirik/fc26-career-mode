"use client";
import { useEffect, useState } from "react";
import { useThemeStore } from "@/app/store/themeStore";
import { useCareerStore } from "@/app/store/careerStore";
import { isFeedbackOn, setFeedbackOn, feedback } from "@/lib/feedback";

const THEMES = [
  { key: "classic" as const, emoji: "⚽", activeBg: "bg-emerald-500 text-white ring-2 ring-emerald-400", font: "font-mono" },
  { key: "aurora" as const, emoji: "🦄", activeBg: "bg-pink-400 text-white ring-2 ring-pink-300", font: "" },
  { key: "maleficent" as const, emoji: "😈", activeBg: "bg-purple-950 text-white ring-2 ring-purple-500", font: "font-mono" },
];

export default function ThemeToggle() {
  const { theme, setTheme } = useThemeStore();
  const ru = useCareerStore(s => s.locale) === "ru";
  const [sound, setSound] = useState(true);
  useEffect(() => { setSound(isFeedbackOn()); }, []);
  const toggleSound = () => { const next = !sound; setSound(next); setFeedbackOn(next); if (next) feedback.ok(); };

  return (
    <div className="flex gap-2">
      {THEMES.map(t => (
        <button key={t.key} onClick={() => setTheme(t.key)}
          className={`px-4 py-2 rounded-xl transition-all duration-200 ${t.font} ${
            theme === t.key ? t.activeBg : "bg-black/60 text-white border border-white/10 hover:border-white/30"
          }`}>
          {t.emoji}
        </button>
      ))}
      <button onClick={toggleSound} aria-pressed={sound}
        aria-label={ru ? (sound ? "Выключить звук и вибрацию" : "Включить звук и вибрацию") : (sound ? "Turn sound and vibration off" : "Turn sound and vibration on")}
        title={ru ? "Звук и вибрация" : "Sound & vibration"}
        className="px-3 py-2 rounded-xl transition-all duration-200 bg-black/60 text-white border border-white/10 hover:border-white/30">
        {sound ? "🔊" : "🔇"}
      </button>
    </div>
  );
}
