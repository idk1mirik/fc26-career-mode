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

const PREVIEW: Record<string, { colors: string[]; ru: string; en: string }> = {
  classic: { colors: ["#04060f", "#34d399", "#ffffff"], ru: "Тема: Классика", en: "Theme: Classic" },
  aurora: { colors: ["#fef6ff", "#ec4899", "#8b5cf6"], ru: "Тема: Аврора", en: "Theme: Aurora" },
  maleficent: { colors: ["#04000a", "#e879f9", "#7c3aed"], ru: "Тема: Малефисента", en: "Theme: Maleficent" },
};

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
          aria-pressed={theme === t.key} aria-label={ru ? PREVIEW[t.key].ru : PREVIEW[t.key].en} title={ru ? PREVIEW[t.key].ru : PREVIEW[t.key].en}
          className={`px-3 py-1.5 rounded-xl transition-all duration-200 flex flex-col items-center gap-1 ${t.font} ${
            theme === t.key ? t.activeBg : "bg-black/60 text-white border border-white/10 hover:border-white/30"
          }`}>
          <span className="leading-none">{t.emoji}</span>
          {/* мини-превью палитры темы: фон · акцент · второй цвет */}
          <span className="flex h-1.5 w-8 overflow-hidden rounded-full ring-1 ring-white/20" aria-hidden>
            {PREVIEW[t.key].colors.map(c => <span key={c} className="flex-1" style={{ background: c }} />)}
          </span>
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
