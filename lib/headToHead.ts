// lib/headToHead.ts — история личных встреч двух клубов за всю карьеру (все сезоны карьеры: лига и кубки).
// Работает и в одиночной игре (против любого клуба), и в комнате (менеджер против менеджера).
import { supabase } from "./supabase";
import { getCareerId } from "./contracts";

export interface H2HMeeting {
  seasonNum: number; competition: string; round: string | null;
  home: string; away: string; homeGoals: number; awayGoals: number;
  /** С точки зрения клуба, для которого строится история. Ничья в кубке решается по победителю (пенальти). */
  result: "W" | "D" | "L"; penalties: boolean;
}
export interface H2HSummary {
  club: string; opponent: string; played: number; wins: number; draws: number; losses: number; gf: number; ga: number;
  /** Последние встречи, новые первыми. */
  last: H2HMeeting[];
  biggestWin: H2HMeeting | null; biggestLoss: H2HMeeting | null;
  /** Текущая серия: сколько встреч подряд один и тот же результат (новые первыми). */
  streak: { kind: "W" | "D" | "L"; n: number } | null;
}

const lc = (s: string) => String(s ?? "").toLowerCase();

/** Чистая сводка по списку встреч (порядок — от старых к новым). */
export function summarizeH2H(club: string, opponent: string, meetings: H2HMeeting[]): H2HSummary {
  const gf = (m: H2HMeeting) => (lc(m.home) === lc(club) ? m.homeGoals : m.awayGoals);
  const ga = (m: H2HMeeting) => (lc(m.home) === lc(club) ? m.awayGoals : m.homeGoals);
  const s: H2HSummary = { club, opponent, played: meetings.length, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, last: [], biggestWin: null, biggestLoss: null, streak: null };
  for (const m of meetings) {
    s.gf += gf(m); s.ga += ga(m);
    if (m.result === "W") s.wins++; else if (m.result === "L") s.losses++; else s.draws++;
    const diff = gf(m) - ga(m);
    if (m.result === "W" && diff > 0 && (!s.biggestWin || diff > gf(s.biggestWin) - ga(s.biggestWin))) s.biggestWin = m;
    if (m.result === "L" && diff < 0 && (!s.biggestLoss || diff < gf(s.biggestLoss) - ga(s.biggestLoss))) s.biggestLoss = m;
  }
  s.last = [...meetings].reverse().slice(0, 5);
  if (s.last.length) {
    const kind = s.last[0].result; let n = 0;
    for (const m of [...meetings].reverse()) { if (m.result === kind) n++; else break; }
    s.streak = { kind, n };
  }
  return s;
}

function resultFor(club: string, home: string, hg: number, ag: number, winner: string | null | undefined): { result: "W" | "D" | "L"; penalties: boolean } {
  const mine = lc(home) === lc(club) ? hg : ag, theirs = lc(home) === lc(club) ? ag : hg;
  if (mine > theirs) return { result: "W", penalties: false };
  if (mine < theirs) return { result: "L", penalties: false };
  if (winner) return { result: lc(winner) === lc(club) ? "W" : "L", penalties: true };   // кубок: ничья в основное время решена пенальти
  return { result: "D", penalties: false };
}

/** Все сыгранные встречи клуба с соперником за карьеру сезона seasonId. */
export async function loadH2H(seasonId: string, club: string, opponent: string): Promise<H2HSummary> {
  const careerId = await getCareerId(seasonId);
  const { data: seasonRows } = await supabase.from("seasons").select("id, season_num").eq("career_id", careerId);
  const seasons = (seasonRows?.length ? seasonRows : (await supabase.from("seasons").select("id, season_num").eq("id", seasonId)).data) ?? [];
  const numOf = new Map<string, number>(seasons.map((s: any) => [s.id, s.season_num ?? 1]));
  const seasonIds = seasons.map((s: any) => s.id);
  const meetings: (H2HMeeting & { sortKey: string })[] = [];
  if (!seasonIds.length) return summarizeH2H(club, opponent, []);

  // Лига: два запроса (клуб дома / клуб в гостях) — имена клубов не вставляем в строковые фильтры
  for (const [h, a] of [[club, opponent], [opponent, club]]) {
    const { data } = await supabase.from("fixtures").select("season_id, matchday, home_club, away_club, home_goals, away_goals, played_at")
      .in("season_id", seasonIds).eq("home_club", h).eq("away_club", a).eq("played", true);
    for (const f of data ?? []) {
      const r = resultFor(club, f.home_club, f.home_goals ?? 0, f.away_goals ?? 0, null);
      meetings.push({ seasonNum: numOf.get(f.season_id) ?? 1, competition: "League", round: `Matchday ${f.matchday}`, home: f.home_club, away: f.away_club,
        homeGoals: f.home_goals ?? 0, awayGoals: f.away_goals ?? 0, ...r, sortKey: `${String(numOf.get(f.season_id) ?? 1).padStart(3, "0")}|0|${String(f.matchday).padStart(3, "0")}` });
    }
  }
  // Кубки
  const { data: comps } = await supabase.from("competitions").select("id, season_id, name").in("season_id", seasonIds);
  const compById = new Map<string, any>((comps ?? []).map((c: any) => [c.id, c]));
  if (compById.size) {
    for (const [h, a] of [[club, opponent], [opponent, club]]) {
      const { data } = await supabase.from("cup_fixtures").select("competition_id, round, round_name, home_club, away_club, home_goals, away_goals, winner_club, is_bye")
        .in("competition_id", [...compById.keys()]).eq("home_club", h).eq("away_club", a).eq("played", true);
      for (const f of (data ?? []).filter((x: any) => !x.is_bye)) {
        const c = compById.get(f.competition_id);
        const r = resultFor(club, f.home_club, f.home_goals ?? 0, f.away_goals ?? 0, f.winner_club);
        const n = numOf.get(c.season_id) ?? 1;
        meetings.push({ seasonNum: n, competition: c.name, round: f.round_name ?? null, home: f.home_club, away: f.away_club,
          homeGoals: f.home_goals ?? 0, awayGoals: f.away_goals ?? 0, ...r, sortKey: `${String(n).padStart(3, "0")}|1|${String(f.round ?? 0).padStart(3, "0")}|${f.competition_id}` });
      }
    }
  }
  meetings.sort((x, y) => x.sortKey.localeCompare(y.sortKey));
  return summarizeH2H(club, opponent, meetings.map(({ sortKey, ...m }) => m));
}
