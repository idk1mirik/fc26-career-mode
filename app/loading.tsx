"use client";
import { useThemeStore } from "@/app/store/themeStore";
import { SkeletonGrid } from "@/components/PlayerArt";

// Показывается Next.js, пока страница подгружается: скелетон в стиле темы вместо белого экрана.
export default function Loading() {
  const theme = useThemeStore(s => s.theme) ?? "classic";
  const bg = theme === "aurora" ? "bg-gradient-to-br from-pink-50 via-violet-50 to-sky-50" : theme === "maleficent" ? "bg-[#04000a]" : "bg-[#04060f]";
  return (
    <main className={`min-h-screen p-4 sm:p-8 ${bg}`} aria-busy="true">
      <div className="max-w-6xl mx-auto"><SkeletonGrid theme={theme} count={10} /></div>
    </main>
  );
}
