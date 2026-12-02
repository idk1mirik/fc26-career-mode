// lib/roomLive.ts — живые матчи комнаты (человек против человека и человек против ИИ).
// Ход с матчами людей играется в два этапа: первый тайм → перерыв (замены и тактика обеих сторон) → второй тайм.
//   • Сервер единственный источник истины: считает оба тайма и отдаёт в тур готовый результат (matchOverrides).
//   • Приказы на перерыв лежат в room_live_orders (клиентам недоступна): соперник не видит замен до второго тайма.
//   • Перерыв заканчивается, когда все участвующие готовы или вышло время.
import { getAdmin } from "@/lib/supabaseAdmin";
import { supabase } from "@/lib/supabase";
import { getPlayersByClub } from "@/lib/players";
import { getClubTactic } from "@/lib/matchEngine";
import { generateMatchEvents, type MatchEvent } from "@/lib/matchReport";
import { loadFitness } from "@/lib/fitnessServer";
import { applyFitness, injuryRiskById } from "@/lib/fitness";
import {
  simulateHalfGoals, simulateSegmentGoals, lineupAfterEvents, validateSubs, applyHalftimeSubs, entryMinutes, inMatchDrain,
  subsUsed, MAX_TOTAL_SUBS, FIRST_HALF, type Side, type Sub, type Squad,
} from "@/lib/liveMatch";
import { fillUnavailable, autoXI, safeTactic, type HumanSetup } from "@/lib/humans";
import { simulateMatchday, type UserMatchOverride } from "@/lib/simulateMatchday";
import { POST as cupAdvance } from "@/app/api/cup/advance/route";
import { internalTickHeaders } from "@/lib/roomGuard";
import { planAfter, loadRoomHumans, type NextEvent, type TickResult } from "@/lib/roomPlan";
import { encodeEvent } from "@/lib/roomRules";
import type { RoomRow } from "@/lib/roomServer";

const keyOf = (p: any) => String(p?.id ?? p?.name);
const lower = (s: string) => String(s ?? "").toLowerCase();
export interface Light { id: string; name: string; position: string; overall: number; fitness: number }
const light = (p: any, fitness?: Map<string, number>): Light => ({ id: keyOf(p), name: p.name, position: p.position, overall: p.overall, fitness: fitness?.get(keyOf(p)) ?? 100 });

/** Скамейка: запасной вратарь + лучшие из остальных. */
function benchOf(available: any[], xi: any[], size = 9): any[] {
  const used = new Set(xi.map(keyOf));
  const pool = available.filter(p => !used.has(keyOf(p))).sort((a, b) => b.overall - a.overall);
  const gk = pool.find(p => p.position === "GK");
  const rest = pool.filter(p => p !== gk).slice(0, gk ? size - 1 : size);
  return gk ? [gk, ...rest] : rest;
}

// ── Двусторонний движок матча ────────────────────────────────────────────────

export interface PairState {
  v: 3; home: string; away: string; matchday: number;
  homeTactic: string; awayTactic: string; homeCaptain: string | null; awayCaptain: string | null;
  homeStartIds: string[]; homeBenchIds: string[]; awayStartIds: string[]; awayBenchIds: string[];
  humanSides: Side[];
  /** События первого тайма (после перерыва — весь матч). */
  events: MatchEvent[];
}
export interface PairView { homeOn: Light[]; homeBench: Light[]; awayOn: Light[]; awayBench: Light[] }
export interface OrderInput { tactic?: string; subs?: Sub[] }

export interface PairContext {
  seasonId: string; matchday: number; compType: string;
  /** Недоступные игроки по клубам: club(lower) → ids. */
  unavailable: Map<string, Set<string>>;
}

async function prepareSide(ctx: PairContext, club: string, human: HumanSetup | undefined) {
  const squad = await getPlayersByClub(lower(club), ctx.seasonId);
  const unavail = ctx.unavailable.get(lower(club)) ?? new Set<string>();
  const avail = squad.filter((p: any) => !unavail.has(keyOf(p)));
  let xi: any[] = [];
  if (human?.lineup?.length) {
    const f = fillUnavailable(human.lineup, squad, unavail, keyOf);
    xi = f.error ? autoXI(avail) : f.lineup;
  } else xi = autoXI(avail);
  xi = xi.filter(Boolean).slice(0, 11);
  if (xi.length < 11) {                                  // добираем лучшими доступными
    const used = new Set(xi.map(keyOf));
    for (const p of [...avail].sort((a: any, b: any) => b.overall - a.overall)) { if (xi.length >= 11) break; if (!used.has(keyOf(p))) { xi.push(p); used.add(keyOf(p)); } }
  }
  const bench = benchOf(avail, xi);
  const fitness = human ? await loadFitness(ctx.seasonId, club, ctx.matchday) : undefined;
  let captain: string | null = null;
  if (human) {
    const { data } = await supabase.from("standings").select("captain_id").eq("season_id", ctx.seasonId).eq("club_id", club).maybeSingle();
    captain = data?.captain_id ?? null;
  }
  return { xi, bench, tactic: human ? (human.tactic || "Balanced") : getClubTactic(club), fitness, captain };
}

/** Первый тайм матча: считаются обе стороны (человек — по своему составу и тактике, ИИ — автоматически). */
export async function firstHalfPair(ctx: PairContext, home: string, away: string, humans: Map<string, HumanSetup>): Promise<{ state: PairState; view: PairView; goals1: { home: number; away: number } }> {
  const hh = humans.get(lower(home)), ah = humans.get(lower(away));
  const [H, A] = await Promise.all([prepareSide(ctx, home, hh), prepareSide(ctx, away, ah)]);
  const homeP = H.fitness ? applyFitness(H.xi, H.fitness) : H.xi;
  const awayP = A.fitness ? applyFitness(A.xi, A.fitness) : A.xi;
  const g = simulateHalfGoals(homeP, awayP, H.tactic, A.tactic, H.captain, A.captain, 1);
  const fit = new Map<string, number>([...(H.fitness ?? []), ...(A.fitness ?? [])]);
  const risk = injuryRiskById([...(hh ? H.xi : []), ...(ah ? A.xi : [])].map(keyOf), fit);
  const events1 = generateMatchEvents(g.homeGoals, g.awayGoals, H.xi, A.xi, H.bench, A.bench, { window: FIRST_HALF, riskById: risk });
  const humanSides: Side[] = [...(hh ? ["home" as Side] : []), ...(ah ? ["away" as Side] : [])];
  const state: PairState = {
    v: 3, home, away, matchday: ctx.matchday, homeTactic: H.tactic, awayTactic: A.tactic, homeCaptain: H.captain, awayCaptain: A.captain,
    homeStartIds: H.xi.map(keyOf), homeBenchIds: H.bench.map(keyOf), awayStartIds: A.xi.map(keyOf), awayBenchIds: A.bench.map(keyOf),
    humanSides, events: events1,
  };
  const hNow = lineupAfterEvents(H.xi, H.bench, events1, "home"), aNow = lineupAfterEvents(A.xi, A.bench, events1, "away");
  const view: PairView = {
    homeOn: hNow.on.map(p => light(p, H.fitness)), homeBench: hNow.bench.map(p => light(p, H.fitness)),
    awayOn: aNow.on.map(p => light(p, A.fitness)), awayBench: aNow.bench.map(p => light(p, A.fitness)),
  };
  return { state, view, goals1: { home: g.homeGoals, away: g.awayGoals } };
}

async function sidesAt(state: PairState, seasonId: string) {
  const [hs, as_] = await Promise.all([getPlayersByClub(lower(state.home), seasonId), getPlayersByClub(lower(state.away), seasonId)]);
  const pick = (squad: any[], ids: string[]) => { const m = new Map(squad.map(p => [keyOf(p), p])); return ids.map(i => m.get(i)).filter(Boolean) as any[]; };
  return {
    homeXI: pick(hs, state.homeStartIds), homeBench: pick(hs, state.homeBenchIds),
    awayXI: pick(as_, state.awayStartIds), awayBench: pick(as_, state.awayBenchIds),
  };
}

/** Проверка замен игрока на перерыве по реальному составу на поле. */
export async function checkSubs(seasonId: string, state: PairState, side: Side, subs: Sub[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = await sidesAt(state, seasonId);
  const now = side === "home" ? lineupAfterEvents(s.homeXI, s.homeBench, state.events, "home") : lineupAfterEvents(s.awayXI, s.awayBench, state.events, "away");
  const left = Math.max(0, MAX_TOTAL_SUBS - subsUsed(state.events, side));
  return validateSubs(now, subs, left);
}

/** Второй тайм: применяет приказы обеих сторон (замены, тактика), ИИ подстраивается под счёт, возвращает матч целиком. */
export async function secondHalfPair(seasonId: string, state: PairState, orders: Partial<Record<Side, OrderInput>>): Promise<UserMatchOverride> {
  const s = await sidesAt(state, seasonId);
  if (s.homeXI.length < 11 || s.awayXI.length < 11) throw new Error("squad_changed");
  const known = state.events;
  const score = { home: known.filter(e => e.type === "goal" && e.team === "home").length, away: known.filter(e => e.type === "goal" && e.team === "away").length };
  const startIds: Record<Side, string[]> = { home: state.homeStartIds, away: state.awayStartIds };
  const now: Record<Side, Squad> = { home: lineupAfterEvents(s.homeXI, s.homeBench, known, "home"), away: lineupAfterEvents(s.awayXI, s.awayBench, known, "away") };
  const tactics: Record<Side, string> = { home: state.homeTactic, away: state.awayTactic };
  const applied: MatchEvent[] = [];

  for (const side of ["home", "away"] as Side[]) {
    if (state.humanSides.includes(side)) {
      const o = orders[side];
      const subs = (o?.subs ?? []).map(x => ({ outId: String(x.outId), inId: String(x.inId) }));
      const left = Math.max(0, MAX_TOTAL_SUBS - subsUsed(known, side));
      if (subs.length && validateSubs(now[side], subs, left).ok) {
        const a = applyHalftimeSubs(now[side], subs, side, 46);
        now[side] = a.squad; applied.push(...a.events);
      }
      if (o?.tactic) tactics[side] = safeTactic(o.tactic);
    } else {
      // ИИ подстраивается под счёт: проигрывает — идёт вперёд, ведёт на два и больше — закрывается
      const lead = side === "home" ? score.home - score.away : score.away - score.home;
      tactics[side] = lead < 0 ? "High Press" : lead >= 2 ? "Defensive" : tactics[side];
    }
  }

  // Усталость прямо в матче: чем дольше на поле, тем сильнее; вышедшие на замену свежи
  const on: Record<Side, any[]> = { home: now.home.on, away: now.away.on };
  const fitAll = new Map<string, number>();
  for (const side of ["home", "away"] as Side[]) {
    if (!state.humanSides.includes(side)) continue;
    const club = side === "home" ? state.home : state.away;
    const fit = await loadFitness(seasonId, club, state.matchday);
    const entry = entryMinutes([...known, ...applied], side, startIds[side]);
    const fit2 = new Map(fit);
    for (const p of now[side].on) { const id = keyOf(p); fit2.set(id, Math.max(0, (fit2.get(id) ?? 100) - inMatchDrain(Math.max(0, 45 - (entry.get(id) ?? 0))))); }
    on[side] = applyFitness(now[side].on, fit2);
    for (const [k, v] of fit2) fitAll.set(k, v);
  }

  const g = simulateSegmentGoals(on.home, on.away, tactics.home, tactics.away, state.homeCaptain, state.awayCaptain, 46, 90, score);
  const humanOn = [...(state.humanSides.includes("home") ? now.home.on : []), ...(state.humanSides.includes("away") ? now.away.on : [])];
  const risk = injuryRiskById(humanOn.map(keyOf), fitAll);
  const future = generateMatchEvents(g.homeGoals, g.awayGoals, now.home.on, now.away.on, now.home.bench, now.away.bench, {
    window: { from: 46, to: 90 }, riskById: risk, noTacticalSubs: { home: state.humanSides.includes("home"), away: state.humanSides.includes("away") },
  });
  const events = [...known, ...applied, ...future].sort((a, b) => a.minute - b.minute);
  return {
    home: state.home, away: state.away, events,
    homeGoals: events.filter(e => e.type === "goal" && e.team === "home").length,
    awayGoals: events.filter(e => e.type === "goal" && e.team === "away").length,
  };
}

// ── Организация перерыва в комнате ───────────────────────────────────────────

export interface LiveMatch {
  key: string; kind: "league" | "cup"; competitionId?: string; competitionName: string; roundName?: string;
  home: string; away: string; humanClubs: string[]; state: PairState; view: PairView;
}
export interface LiveBlob { phase: "halftime"; eventKind: "league" | "cup"; date: string; competitionIds: string[]; matches: LiveMatch[]; involved: string[] }

const pairKey = (home: string, away: string) => `${home}|${away}`;

async function unavailableFor(seasonId: string, clubs: string[], compType: string | null): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>(clubs.map(c => [lower(c), new Set<string>()]));
  if (!clubs.length) return out;
  const { data } = await supabase.from("player_status").select("*").eq("season_id", seasonId).in("club_id", clubs);
  for (const r of data ?? []) {
    if (r.matches_out > 0 && (r.competition_type === null || r.competition_type === compType)) out.get(lower(r.club_id))?.add(String(r.player_id || r.player_name));
  }
  return out;
}

/** Запускает первый этап хода. false — у людей нет матчей в этом событии (играем ход обычным путём). Занятый захват хода сохраняется. */
export async function startLiveEvent(room: RoomRow, plan: NextEvent, humans: HumanSetup[]): Promise<boolean> {
  if (!room.season_id) return false;
  const seasonId = room.season_id;
  const byClub = new Map(humans.map(h => [lower(h.clubId), h]));
  const involves = (f: any) => byClub.has(lower(f.home_club)) || byClub.has(lower(f.away_club));
  const matches: LiveMatch[] = [];

  if (plan.kind === "league") {
    const { data: season } = await supabase.from("seasons").select("matchday").eq("id", seasonId).maybeSingle();
    const matchday = season?.matchday ?? 1;
    const { data: fixtures } = await supabase.from("fixtures").select("*").eq("season_id", seasonId).eq("matchday", matchday).eq("played", false);
    const mine = (fixtures ?? []).filter(involves);
    const ctx: PairContext = { seasonId, matchday, compType: "league", unavailable: await unavailableFor(seasonId, mine.flatMap((f: any) => [f.home_club, f.away_club]), "league") };
    for (const f of mine) {
      const r = await firstHalfPair(ctx, f.home_club, f.away_club, byClub);
      matches.push({ key: pairKey(f.home_club, f.away_club), kind: "league", competitionName: "League", roundName: `Matchday ${matchday}`, home: f.home_club, away: f.away_club,
        humanClubs: [f.home_club, f.away_club].filter(c => byClub.has(lower(c))), state: r.state, view: r.view });
    }
  } else {
    const { data: season } = await supabase.from("seasons").select("matchday").eq("id", seasonId).maybeSingle();
    for (const competitionId of plan.competitionIds) {
      const { data: comp } = await supabase.from("competitions").select("*").eq("id", competitionId).maybeSingle();
      if (!comp || comp.status === "finished") continue;
      const { data: fixtures } = await supabase.from("cup_fixtures").select("*").eq("competition_id", competitionId).eq("round", comp.current_round).eq("played", false);
      const mine = (fixtures ?? []).filter((f: any) => !f.is_bye && involves(f));
      const ctx: PairContext = { seasonId, matchday: season?.matchday ?? 1, compType: comp.type, unavailable: await unavailableFor(seasonId, mine.flatMap((f: any) => [f.home_club, f.away_club]), comp.type) };
      for (const f of mine) {
        const r = await firstHalfPair(ctx, f.home_club, f.away_club, byClub);
        matches.push({ key: pairKey(f.home_club, f.away_club), kind: "cup", competitionId, competitionName: comp.name, roundName: f.round_name, home: f.home_club, away: f.away_club,
          humanClubs: [f.home_club, f.away_club].filter(c => byClub.has(lower(c))), state: r.state, view: r.view });
      }
    }
  }
  if (!matches.length) return false;

  const involved = [...new Set(matches.flatMap(m => m.humanClubs))];
  const blob: LiveBlob = { phase: "halftime", eventKind: plan.kind, date: plan.date, competitionIds: plan.kind === "cup" ? plan.competitionIds : [], matches, involved };
  const db = getAdmin();
  await db.from("room_live_orders").delete().eq("room_id", room.id);
  await db.from("room_members").update({ tick_ready: false }).eq("room_id", room.id);
  const { error } = await db.from("rooms").update({
    live: blob, tick_state: "halftime", tick_deadline: new Date(Date.now() + (room.live_seconds ?? 45) * 1000).toISOString(),
  }).eq("id", room.id);
  if (error) throw error;
  return true;
}

/** Приказы игрока на перерыв. Если после этого готовы все участвующие — второй тайм играется сразу. */
export async function submitLiveOrders(room: RoomRow, member: { id: string; club_id: string | null }, input: { tactic?: string; subs?: Sub[]; ready: boolean }): Promise<{ ok: true; finished: boolean } | { ok: false; error: string; status: number }> {
  const db = getAdmin();
  const { data: fresh } = await db.from("rooms").select("*").eq("id", room.id).maybeSingle();
  const blob = fresh?.live as LiveBlob | null;
  if (!fresh || fresh.tick_state !== "halftime" || !blob) return { ok: false, error: "no_halftime", status: 409 };
  const club = member.club_id;
  const mine = club ? blob.matches.filter(m => m.humanClubs.some(c => lower(c) === lower(club))) : [];
  if (!club || !mine.length) return { ok: false, error: "not_in_match", status: 403 };

  const subs: Sub[] = (Array.isArray(input.subs) ? input.subs : []).slice(0, MAX_TOTAL_SUBS).map(s => ({ outId: String(s?.outId ?? ""), inId: String(s?.inId ?? "") }));
  for (const m of mine) {
    const side: Side = lower(m.home) === lower(club) ? "home" : "away";
    const v = await checkSubs(fresh.season_id, m.state, side, subs);
    if (!v.ok) return { ok: false, error: "bad_subs", status: 400 };
  }
  const { error } = await db.from("room_live_orders").upsert(
    { room_id: room.id, club_id: club, tactic: input.tactic ? safeTactic(input.tactic) : null, subs, updated_at: new Date().toISOString() },
    { onConflict: "room_id,club_id" },
  );
  if (error) throw error;
  await db.from("room_members").update({ tick_ready: !!input.ready }).eq("id", member.id);

  if (input.ready) {
    const { data: members } = await db.from("room_members").select("club_id, tick_ready").eq("room_id", room.id);
    const everyoneReady = blob.involved.every(c => (members ?? []).some((m: any) => lower(m.club_id) === lower(c) && m.tick_ready));
    if (everyoneReady) {
      const r = await finishLiveEvent(fresh);
      return { ok: true, finished: r.ok };
    }
  }
  return { ok: true, finished: false };
}

/** Играет второй тайм всех матчей людей и завершает событие календаря. Безопасно вызывать из нескольких мест: сработает один. */
export async function finishLiveEvent(room: RoomRow): Promise<TickResult> {
  const db = getAdmin();
  const { data: claimed } = await db.from("rooms")
    .update({ tick_state: "running", tick_started_at: new Date().toISOString() })
    .eq("id", room.id).eq("tick_state", "halftime").select("*");
  if (!claimed?.length) return { ok: false, reason: "busy" };
  const row = claimed[0] as RoomRow;
  const blob = row.live as LiveBlob | null;
  const abort = async (message: string): Promise<TickResult> => {
    await db.from("rooms").update({ live: null, tick_state: "idle" }).eq("id", room.id);
    await db.from("room_live_orders").delete().eq("room_id", room.id);
    return { ok: false, reason: "error", message };
  };
  if (!blob || !row.season_id) return abort("no_live_state");

  try {
    const { data: orderRows } = await db.from("room_live_orders").select("*").eq("room_id", room.id);
    const orderOf = (club: string): OrderInput | undefined => {
      const o = (orderRows ?? []).find((r: any) => lower(r.club_id) === lower(club));
      return o ? { tactic: o.tactic ?? undefined, subs: Array.isArray(o.subs) ? o.subs : [] } : undefined;
    };
    const overrides: Record<string, UserMatchOverride> = {};
    for (const m of blob.matches) {
      overrides[m.key] = await secondHalfPair(row.season_id, m.state, { home: orderOf(m.home), away: orderOf(m.away) });
    }

    const humans = await loadRoomHumans(row);
    if (blob.eventKind === "league") {
      const r = await simulateMatchday(row.season_id, { humans, matchOverrides: overrides });
      if (r.error) throw new Error(r.error);
    } else {
      let played = 0; let lastErr = "";
      for (const competitionId of blob.competitionIds) {
        const own = Object.fromEntries(blob.matches.filter(m => m.competitionId === competitionId).map(m => [m.key, overrides[m.key]]));
        const res = await cupAdvance(new Request("http://internal/api/cup/advance", {
          method: "POST", headers: { "content-type": "application/json", ...internalTickHeaders() },
          body: JSON.stringify({ competitionId, humans, matchOverrides: own }),
        }));
        if (res.ok) played++; else lastErr = (await res.json().catch(() => ({})))?.error ?? "cup_failed";
      }
      if (!played) throw new Error(lastErr || "cup_failed");
    }
    const { finished, involved } = await planAfter(row);
    await db.rpc("finish_room_tick", { p_room: room.id, p_finished: finished, p_seconds: row.tick_seconds ?? 120 });
    await db.from("rooms").update({ live: null, next_involved: involved }).eq("id", room.id);
    await db.from("room_messages").insert({ room_id: room.id, kind: "system", body: encodeEvent({ e: "round", n: (row.tick_no ?? 0) + 1 }) });   // «Ход N сыгран» в чат комнаты
    await db.from("room_live_orders").delete().eq("room_id", room.id);
    return { ok: true, kind: "live", finished };
  } catch (e: any) {
    console.error("[roomLive]", e);
    return abort(e?.message ?? "live_failed");
  }
}
