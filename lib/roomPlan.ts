// lib/roomPlan.ts — что играть дальше и чьи составы использовать (общее для обычного хода и живых матчей комнаты).
import { getAdmin } from "@/lib/supabaseAdmin";
import { supabase } from "@/lib/supabase";
import { GET as competitionsDue } from "@/app/api/competitions/due/route";
import { getLeagueMatchdayDate } from "@/lib/seasonCalendar";
import { getPlayersByClub } from "@/lib/players";
import { hydrateLineup, safeTactic, type HumanSetup } from "@/lib/humans";
import type { RoomRow } from "@/lib/roomServer";

export type TickResult =
  | { ok: true; kind: "league" | "cup" | "live" | "none"; finished: boolean }
  | { ok: false; reason: "busy" | "error"; message?: string };

export type NextEvent =
  | { kind: "league"; date: string }
  | { kind: "cup"; date: string; competitionIds: string[] };

/** Ближайшее событие по датам или null, если сезон (лига и кубки) полностью доигран. */
export async function planNextEvent(seasonId: string): Promise<NextEvent | null> {
  const { data: season } = await supabase.from("seasons").select("matchday, status").eq("id", seasonId).single();
  if (!season) return null;
  const leagueFinished = season.status === "finished";
  const res = await competitionsDue(new Request(`http://internal/api/competitions/due?seasonId=${seasonId}`));
  const { due } = (await res.json()) as { due?: { competitionId: string; matchDate: string | null }[] };
  // Кубок без даты считаем «готовым прямо сейчас» (как в runTimeline)
  const dated = (due ?? []).map(d => ({ id: d.competitionId, date: d.matchDate ?? "0000-00-00" })).sort((a, b) => a.date.localeCompare(b.date));
  const nextCup = dated[0] ?? null;
  const leagueDate = leagueFinished ? null : getLeagueMatchdayDate(season.matchday);
  if (nextCup && (!leagueDate || nextCup.date <= leagueDate)) {
    return { kind: "cup", date: nextCup.date, competitionIds: dated.filter(d => d.date === nextCup.date).map(d => d.id) };
  }
  if (leagueDate) return { kind: "league", date: leagueDate };
  return null;
}

/** Составы клубов людей: сохранённые id → игроки текущего состава на сервере (после трансферов), либо автосостав. */
export async function loadRoomHumans(room: RoomRow): Promise<HumanSetup[]> {
  const db = getAdmin();
  const { data: members } = await db.from("room_members").select("club_id").eq("room_id", room.id);
  const clubIds = (members ?? []).map((m: any) => m.club_id).filter(Boolean) as string[];
  if (!clubIds.length || !room.season_id) return [];
  const { data: setups } = await db.from("club_setups").select("*").eq("season_id", room.season_id).in("club_id", clubIds);
  return Promise.all(clubIds.map(async clubId => {
    const squad = await getPlayersByClub(clubId, room.season_id!);
    const setup = (setups ?? []).find((s: any) => s.club_id === clubId);
    const lineup = hydrateLineup(setup?.lineup_ids, squad);
    // Расстановка по слотам годится, только если все её игроки в итоговом составе
    const ids = new Set(lineup.map((p: any) => String(p.id ?? p.name)));
    const layout = setup?.layout?.slots?.every((s: any) => !s.playerId || ids.has(String(s.playerId))) ? setup.layout : null;
    return { clubId, tactic: safeTactic(setup?.tactic), lineup, layout };
  }));
}

const lowerClub = (s: string) => String(s ?? "").toLowerCase();

/** Клубы людей, у которых есть матч в этом событии (в нижнем регистре). */
export async function computeInvolved(seasonId: string, plan: NextEvent, humanClubs: string[]): Promise<string[]> {
  const humans = new Set(humanClubs.map(lowerClub));
  const out = new Set<string>();
  const add = (f: any) => { for (const c of [f.home_club, f.away_club]) if (humans.has(lowerClub(c))) out.add(lowerClub(c)); };
  if (plan.kind === "league") {
    const { data: season } = await supabase.from("seasons").select("matchday").eq("id", seasonId).maybeSingle();
    const { data: fixtures } = await supabase.from("fixtures").select("home_club, away_club").eq("season_id", seasonId).eq("matchday", season?.matchday ?? 1).eq("played", false);
    (fixtures ?? []).forEach(add);
  } else {
    for (const competitionId of plan.competitionIds) {
      const { data: comp } = await supabase.from("competitions").select("current_round").eq("id", competitionId).maybeSingle();
      if (!comp) continue;
      const { data: fixtures } = await supabase.from("cup_fixtures").select("home_club, away_club, is_bye").eq("competition_id", competitionId).eq("round", comp.current_round).eq("played", false);
      (fixtures ?? []).filter((f: any) => !f.is_bye).forEach(add);
    }
  }
  return [...out];
}

/** После хода: закончился ли сезон и кому нужно быть готовым к следующему событию. */
export async function planAfter(room: RoomRow): Promise<{ finished: boolean; involved: string[] }> {
  const plan = await planNextEvent(room.season_id!);
  if (!plan) return { finished: true, involved: [] };
  const { data: members } = await getAdmin().from("room_members").select("club_id").eq("room_id", room.id);
  const clubs = (members ?? []).map((m: any) => m.club_id).filter(Boolean) as string[];
  return { finished: false, involved: await computeInvolved(room.season_id!, plan, clubs) };
}
