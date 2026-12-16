"use client";
import { useEffect, useState } from "react";
import { useCareerStore } from "@/app/store/careerStore";
import { useThemeStore } from "@/app/store/themeStore";
import DashboardLayout from "@/app/lib/DashboardLayout";
import { pageTheme } from "@/lib/pageTheme";
import { getClubLogo } from "@/data/clublogos";
import { getFx } from "@/lib/i18nFx";
import { PageHeader, Stars } from "@/components/ThemeBits";
import { getPlayerPhoto } from "@/lib/images";

// Сравнение двух игроков: поиск по имени, характеристики рядом.
const FIELD_STATS: [string, string, string][] = [
  ["overall", "OVR", "OVR"], ["potential", "POT", "POT"],
  ["pace", "PAC", "PAC"], ["shooting", "SHO", "SHO"], ["passing", "PAS", "PAS"],
  ["dribbling", "DRI", "DRI"], ["defending", "DEF", "DEF"], ["physical", "PHY", "PHY"],
];
const GK_STATS: [string, string][] = [["gk_diving", "DIV"], ["gk_handling", "HAN"], ["gk_kicking", "KIC"], ["gk_reflexes", "REF"], ["gk_positioning", "POS"]];


/** Маленькое лицо игрока без обрезки (рамка в цвет темы). */
function MiniFace({ name, size, accent, square }: { name: string; size: number; accent: string; square: boolean }) {
  const [bad, setBad] = useState<string | null>(null);
  return (
    <div className="shrink-0 overflow-hidden flex items-end justify-center" style={{ width: size, height: size, borderRadius: square ? 0 : size * 0.3, background: `${accent}14`, border: `1.5px solid ${accent}66` }}>
      {bad === name
        ? <span style={{ fontSize: size * 0.45, opacity: 0.35, alignSelf: "center" }}>👤</span>
        : <img src={getPlayerPhoto(name)} alt={name} loading="lazy" onError={() => setBad(name)} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%" }} />}
    </div>
  );
}

function Picker({ idx, player, onPick, seasonId, t, fx, theme }: { idx: number; player: any; onPick: (p: any) => void; seasonId: string | null; t: ReturnType<typeof pageTheme>; fx: ReturnType<typeof getFx>; theme: string }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<any[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return; }
    const id = setTimeout(() => {
      fetch(`/api/search?kind=players&q=${encodeURIComponent(q)}${seasonId ? `&seasonId=${seasonId}` : ""}`)
        .then(r => r.ok ? r.json() : null).then(d => setList(d?.players ?? [])).catch(() => {});
    }, 220);
    return () => clearTimeout(id);
  }, [q, seasonId]);

  return (
    <div className={`p-4 relative ${t.card} ${t.shadow}`}>
      <div className={`text-[10px] mb-2 ${t.eyebrow} ${t.muted}`}>{fx.cmpPlayer(idx)}</div>
      {player && (
        <div className="flex items-center gap-3 mb-3 min-w-0">
          <MiniFace name={player.name} size={56} accent={t.accent} square={theme === "maleficent"} />
          <img src={getClubLogo(player.team)} alt="" className="w-7 h-7 object-contain shrink-0" onError={e => (e.currentTarget.style.display = "none")} />
          <div className="min-w-0 flex-1">
            <div className="font-black truncate">{player.name}</div>
            <div className={`text-[11px] truncate ${t.muted}`}>{player.position} · {player.age} {fx.yearsOld} · {player.team}</div>
          </div>
        </div>
      )}
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={fx.cmpFind} className={`w-full px-3 py-2.5 text-sm outline-none ${t.input}`} />
      {list.length > 0 && (
        <div className={`absolute left-4 right-4 mt-1 z-20 max-h-64 overflow-y-auto p-1.5 shadow-2xl ${t.panel}`}>
          {list.map(p => (
            <button key={p.id} onClick={() => { onPick(p); setQ(""); setList([]); }} className={`w-full flex items-center gap-2.5 px-2.5 py-2 ${theme === "maleficent" ? "" : "rounded-lg"} ${t.hover} text-left`}>
              <span className="w-8 text-center"><span className="block text-sm font-black leading-none" style={{ color: t.accent }}>{p.overall}</span><Stars value={Math.max(0, (p.overall - 55) / 8)} theme={theme} size={6} /></span>
              <div className="min-w-0 flex-1"><div className="text-sm font-bold truncate">{p.name}</div><div className={`text-[10px] truncate ${t.muted}`}>{p.position} · {p.team}</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ComparePage() {
  const [hydrated, setHydrated] = useState(false);
  const themeRaw = useThemeStore(s => s.theme);
  const seasonId = useCareerStore(s => s.seasonId);
  const locale = (useCareerStore(s => s.locale) || "en") as "en" | "ru";
  const [a, setA] = useState<any>(null);
  const [b, setB] = useState<any>(null);
  useEffect(() => { useCareerStore.persist.rehydrate(); useThemeStore.persist.rehydrate(); setHydrated(true); }, []);
  if (!hydrated) return null;
  const theme = (themeRaw ?? "classic") as string;
  const t = pageTheme(theme);
  const fx = getFx(locale, theme);
  const isM = theme === "maleficent";

  const bothGK = a?.position === "GK" && b?.position === "GK";
  const rows: [string, string][] = [...FIELD_STATS.map(([k, l]) => [k, l] as [string, string]), ...(bothGK ? GK_STATS : [])];
  const extra: { label: string; get: (p: any) => React.ReactNode }[] = [
    { label: fx.cmpAge, get: p => p.age }, { label: fx.cmpValue, get: p => `€${((p.market_value ?? 0) / 1_000_000).toFixed(1)}M` },
    { label: fx.cmpSkill, get: p => <Stars value={p.skillMoves ?? 0} theme={theme} size={13} /> },
    { label: fx.cmpWeak, get: p => <Stars value={p.weakFootAbility ?? 0} theme={theme} size={13} /> },
  ];

  return (
    <DashboardLayout>
      <div className={`min-h-screen p-4 md:p-8 pt-16 lg:pt-8 ${t.text}`} style={t.font}>
        <PageHeader theme={theme} eyebrow={fx.cmpEyebrow} title={fx.cmpTitle} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <Picker idx={1} player={a} onPick={setA} seasonId={seasonId} t={t} fx={fx} theme={theme} />
          <Picker idx={2} player={b} onPick={setB} seasonId={seasonId} t={t} fx={fx} theme={theme} />
        </div>

        {a && b ? (
          <div className={`p-3 md:p-5 ${t.card} ${t.shadow}`}>
            {/* игроки — строки, характеристики идут вправо; на узком экране таблица прокручивается */}
            <div className="overflow-x-auto -mx-1 px-1 pb-1">
              <div style={{ minWidth: 120 + rows.length * 52 + 56 }}>
                <div className="flex items-end gap-1.5 mb-2">
                  <div style={{ width: 120 }} className="shrink-0" />
                  {rows.map(([k, label]) => (
                    <div key={k} className={`flex-1 min-w-[44px] text-center text-[10px] font-black uppercase tracking-widest ${t.muted}`}>{label}</div>
                  ))}
                  <div className={`w-[52px] shrink-0 text-center text-[10px] font-black uppercase tracking-widest ${t.muted}`}>{locale === "ru" ? "ПОБЕД" : "WINS"}</div>
                </div>
                {[{ p: a, o: b }, { p: b, o: a }].map(({ p, o }, idx) => {
                  const wins = rows.filter(([k]) => Number(p[k] ?? 0) > Number(o[k] ?? 0)).length;
                  const leader = wins > rows.filter(([k]) => Number(o[k] ?? 0) > Number(p[k] ?? 0)).length;
                  return (
                    <div key={idx} className={`flex items-center gap-1.5 p-2 mb-2 ${t.cardAlt}`} style={{ borderColor: leader ? `${t.good}66` : undefined, boxShadow: leader && theme !== "classic" ? `0 0 16px ${t.good}22` : undefined }}>
                      <div style={{ width: 120 }} className="shrink-0 flex items-center gap-2 min-w-0">
                        <MiniFace name={p.name} size={44} accent={t.accent} square={isM} />
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate">{p.name.split(" ").slice(-1)[0]}</div>
                          <div className={`text-[10px] truncate ${t.muted}`}>{p.position}</div>
                        </div>
                      </div>
                      {rows.map(([k]) => {
                        const v = Number(p[k] ?? 0), w = Number(o[k] ?? 0);
                        const win = v > w, tie = v === w;
                        return (
                          <div key={k} className="flex-1 min-w-[44px] flex flex-col items-center gap-1 py-1.5"
                            style={{ background: win ? `${t.good}18` : undefined, borderRadius: isM ? 0 : 10 }}>
                            <span className="text-sm font-black leading-none" style={{ color: win ? t.good : undefined, opacity: win || tie ? 1 : 0.55 }}>{v}</span>
                            <div className={`h-1 w-8 ${t.bar} ${isM ? "" : "rounded-full overflow-hidden"}`}><div className="h-full" style={{ width: `${Math.min(100, v)}%`, background: win ? t.good : t.accent, opacity: win ? 1 : 0.5 }} /></div>
                          </div>
                        );
                      })}
                      <div className="w-[52px] shrink-0 text-center">
                        <span className="text-base font-black" style={{ color: leader ? t.good : undefined, opacity: leader ? 1 : 0.6 }}>{leader ? "★ " : ""}{wins}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className={`mt-4 pt-4 border-t grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-2 text-sm ${t.divider}`}>
              {extra.map(e => (
                <div key={e.label} className="contents">
                  <div className="flex justify-end font-bold">{e.get(a)}</div>
                  <div className={`text-[10px] uppercase tracking-widest text-center self-center ${t.muted}`}>{e.label}</div>
                  <div className="flex font-bold">{e.get(b)}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className={`py-12 text-center text-sm ${t.card} ${t.muted}`}>{fx.cmpPick}</div>
        )}
      </div>
    </DashboardLayout>
  );
}
