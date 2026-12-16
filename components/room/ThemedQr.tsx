"use client";
// components/room/ThemedQr.tsx — QR-код в стиле темы (classic / aurora / maleficent).
// Контраст всегда «тёмные модули на светлом фоне» + тихая зона. Формы модулей (скруглённые квадраты в aurora, зазор в
// maleficent) проверены настоящим декодером; круглые точки не читались, поэтому их здесь нет.
import { useMemo } from "react";
import { qrMatrix } from "@/lib/qr";
import { uiTheme } from "@/constants/uiTokens";

const QUIET = 3;

export default function ThemedQr({ value, theme, caption, size = 220 }: { value: string; theme: string; caption?: string; size?: number }) {
  const th = uiTheme(theme);
  const m = useMemo(() => qrMatrix(value), [value]);
  if (!m) return null;
  const n = m.length;
  const inEye = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const eyes: [number, number][] = [[0, 0], [n - 7, 0], [0, n - 7]];

  const bg = th === "maleficent" ? "#faf5ff" : "#ffffff";
  const dark = th === "classic" ? "#0f172a" : th === "aurora" ? "#5b21b6" : "#2e1065";
  const eyeOuter = th === "classic" ? "#0f172a" : th === "aurora" ? "#5b21b6" : "#86198f";
  const eyeInner = th === "classic" ? "#047857" : th === "aurora" ? "#be185d" : "#2e1065";

  const cells: React.ReactNode[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y][x] || inEye(x, y)) continue;
    if (th === "aurora") cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.01} height={1.01} rx={0.3} fill="url(#qrGrad)" />);
    else if (th === "maleficent") cells.push(<rect key={`${x}-${y}`} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} fill={dark} />);
    else cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={dark} />);
  }

  const rx = th === "aurora" ? 1 : 0;   // скруглённые «глаза» — проверено декодером: читаются
  const frame =
    th === "classic" ? "rounded-3xl border border-white/10 bg-slate-950 p-4"
      : th === "aurora" ? "rounded-[2rem] border-2 border-pink-200 bg-gradient-to-br from-pink-50 to-violet-50 p-4 shadow-[0_8px_30px_rgba(236,72,153,0.18)]"
        : "rounded-none border border-fuchsia-600/60 bg-black p-4 shadow-[0_0_28px_rgba(217,70,239,0.35)] relative";

  return (
    <div className={`inline-flex flex-col items-center gap-3 ${frame}`}>
      {th === "maleficent" && ["top-1 left-1 border-t border-l", "top-1 right-1 border-t border-r", "bottom-1 left-1 border-b border-l", "bottom-1 right-1 border-b border-r"].map(c => (
        <span key={c} className={`absolute w-3 h-3 border-fuchsia-500 ${c}`} />
      ))}
      <svg viewBox={`${-QUIET} ${-QUIET} ${n + QUIET * 2} ${n + QUIET * 2}`} width={size} height={size} role="img" aria-label={caption ?? value}
        style={{ background: bg, borderRadius: th === "maleficent" ? 0 : th === "aurora" ? 20 : 14, display: "block", shapeRendering: th === "aurora" ? "auto" : "crispEdges" }}>
        <defs>
          <linearGradient id="qrGrad" x1="0" y1="0" x2={n} y2={n} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#be185d" /><stop offset="1" stopColor="#5b21b6" />
          </linearGradient>
        </defs>
        <rect x={-QUIET} y={-QUIET} width={n + QUIET * 2} height={n + QUIET * 2} fill={bg} />
        {cells}
        {eyes.map(([ex, ey]) => (
          <g key={`${ex}-${ey}`}>
            <rect x={ex} y={ey} width={7} height={7} rx={rx} fill={eyeOuter} />
            <rect x={ex + 1} y={ey + 1} width={5} height={5} rx={rx * 0.6} fill={bg} />
            <rect x={ex + 2} y={ey + 2} width={3} height={3} rx={rx * 0.4} fill={eyeInner} />
          </g>
        ))}
      </svg>
      {caption && (
        <div className={th === "classic" ? "text-emerald-400 font-mono text-[10px] uppercase tracking-[0.4em]" : th === "aurora" ? "text-violet-500 text-xs font-bold tracking-widest" : "text-fuchsia-400 font-mono text-[10px] uppercase tracking-[0.35em]"}>
          {th === "maleficent" ? `>_ ${caption}` : th === "aurora" ? `✦ ${caption} ✦` : `// ${caption}`}
        </div>
      )}
    </div>
  );
}
