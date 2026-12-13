// lib/clubStats.ts — рейтинг и бюджет клубов из списка игроков лиги.
// Формулы те же, что на странице выбора клуба в одиночной игре (app/league/[id]/page.tsx),
// чтобы цифры в лобби мультиплеера совпадали с одиночным режимом.

export type ClubStat = { id: string; name: string; overall: number; budget: number; squadValue: number };

type PlayerRow = { team?: string; overall?: number; market_value?: number };

/** Группирует игроков по клубам и считает OVR (среднее топ-11) и бюджет. */
export function buildClubStats(players: PlayerRow[]): Map<string, ClubStat> {
  const byTeam = new Map<string, PlayerRow[]>();
  for (const p of players) {
    if (!p?.team) continue;
    if (!byTeam.has(p.team)) byTeam.set(p.team, []);
    byTeam.get(p.team)!.push(p);
  }
  const out = new Map<string, ClubStat>();
  for (const [team, squad] of byTeam) {
    const top11 = squad.map(p => p.overall ?? 0).sort((a, b) => b - a).slice(0, 11);
    const overall = top11.length ? Math.round(top11.reduce((s, v) => s + v, 0) / top11.length) : 70;
    const squadValue = squad.reduce((s, p) => s + (p.market_value ?? 0), 0);
    const ratio = 0.2 + (overall - 60) / 100;
    const budget = Math.max(Math.round((squadValue * ratio) / 500_000) * 500_000, 5_000_000);
    out.set(team, { id: team, name: team, overall, budget, squadValue });
  }
  return out;
}

// Кэш на сессию: при смене лиги туда-сюда не качаем игроков заново.
const cache = new Map<string, Promise<Map<string, ClubStat>>>();

export function loadLeagueClubStats(leagueName: string): Promise<Map<string, ClubStat>> {
  const hit = cache.get(leagueName);
  if (hit) return hit;
  const p = fetch(`/api/players?league=${encodeURIComponent(leagueName)}`)
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((players: unknown) => buildClubStats(Array.isArray(players) ? (players as PlayerRow[]) : []))
    .catch(() => { cache.delete(leagueName); return new Map<string, ClubStat>(); });
  cache.set(leagueName, p);
  return p;
}
