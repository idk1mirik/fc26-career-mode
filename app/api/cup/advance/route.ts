import { withCupDefaults, withCupDefaultsOne } from "@/lib/cupRows";
// app/api/cup/advance/route.ts
// Симулирует текущий раунд указанного турнира и продвигает его дальше.
//
// Два режима сосуществуют:
// 1. Кубок страны / Суперкубок / СТАРЫЕ (созданные до этой миграции) еврокубки
//    — простой олимпийский плей-офф с первого раунда, с баями при нечётном
//    числе участников (без изменений по сравнению с прошлой версией).
// 2. НОВЫЕ еврокубки (league_phase_rounds > 0) — реальный формат УЕФА:
//    сначала лиг-фаза (уже вся расписана заранее при создании турнира),
//    затем плей-офф с настоящими двухматчевыми турами (leg 1 / leg 2),
//    кроме финала — он всегда один матч.
import { supabase } from "@/lib/supabase";
import { simulateMatchByRating, simulateMatch, getClubTactic } from "@/lib/matchEngine";
import { getPlayersByClub } from "@/lib/players";
import { getRoundName, generateKnockoutRound1, getClubLeague, LEAGUE_PHASE_CONFIG } from "@/lib/competitions";
import { getStageInfo, getStageDisplayName, KnockoutStageName } from "@/lib/continentalKnockout";
import { getDomesticCupRoundDate } from "@/lib/seasonCalendar";
import { simulatePenaltyShootout, PenaltyShootoutResult } from "@/lib/penaltyShootout";
import { getKnockoutLegDate } from "@/lib/seasonCalendar";
import { generateMatchEvents } from "@/lib/matchReport";
import { generateMatchRatings } from "@/lib/playerRatings";
import { loadFitness, fitnessRowsAfterMatch, saveFitness } from "@/lib/fitnessServer";
import { sanitizeOverride } from "@/lib/simulateMatchday";
import { sanitizeLayout } from "@/lib/lineupLayout";
import { applyFitness, injuryRiskById } from "@/lib/fitness";
import { applyClubEarning } from "@/lib/finance";
import { accumulateCardsAndInjuries, accumulateSeasonStats, persistStatusAndStats, StatusUpdateAcc, SeasonStatAcc } from "@/lib/matchStatsAccumulator";
import { pushNotification } from "@/lib/notifications";
import { normalizeHumans, fillUnavailable } from "@/lib/humans";
import { blockRoomSeason, isInternalTick } from "@/lib/roomGuard";

function getStartingXI(players: any[]): any[] {
  const gk = players.filter(p => p.position === "GK").sort((a, b) => b.overall - a.overall)[0];
  const rest = players.filter(p => p.position !== "GK").sort((a, b) => b.overall - a.overall).slice(0, 10);
  return gk ? [gk, ...rest] : rest;
}

const keyOf = (p: any) => p?.id ?? p?.name;
const rowKeyOf = (row: any) => row.player_id || row.player_name;

const CAL_KEY_BY_NAME: Record<string, "champions_league" | "europa_league" | "conference_league"> = {
  "Champions League": "champions_league",
  "Europa League": "europa_league",
  "Europa Conference League": "conference_league",
};

// ── Жеребьёвка: описание только что составленных пар — клиент показывает её
// в отдельном окне, а клубу пользователя (если он участвует) уходит
// уведомление, чтобы жеребьёвка не терялась даже при автопромотке. ──
export interface DrawInfo {
  competitionId: string; competitionName: string; stage: string;
  pairs: { home: string; away: string }[]; byes: string[];
  standings?: { club: string; points: number; gd: number }[];
}

async function announceDraw(comp: any, userClubIds: string | string[] | undefined, draw: DrawInfo) {
  // Уведомление о жеребьёвке — каждому человеческому клубу (в одиночной игре он один)
  for (const userClubId of Array.isArray(userClubIds) ? userClubIds : userClubIds ? [userClubIds] : []) {
    const involved = draw.byes.includes(userClubId) || draw.pairs.some(p => p.home === userClubId || p.away === userClubId);
    if (!involved) continue;
    const mine = draw.pairs.find(p => p.home === userClubId || p.away === userClubId);
    const msg = mine
      ? `${draw.competitionName} — ${draw.stage}: ${mine.home} vs ${mine.away}`
      : `${draw.competitionName} — ${draw.stage}: ${userClubId} проходит напрямую`;
    await pushNotification({
      seasonId: comp.season_id, clubId: userClubId, type: "cup_draw",
      title: `Жеребьёвка: ${draw.competitionName}`, message: msg, meta: { draw },
    });
  }
}

// Если текущий раунд турнира уже полностью сыгран, а current_round почему-то
// не сдвинулся (сбой на прошлой попытке — например, не вставились матчи
// следующего раунда), дальше его не продвигал никто: "no fixtures" /
// кнопка "играть" на дашборде не делала ничего. Здесь это лечится:
//  - если впереди есть НЕсыгранные заранее созданные раунды (лиг-фаза
//    еврокубка) — просто переставляем на него current_round;
//  - если впереди ничего нет, а турнир нового формата — достраиваем
//    следующий этап (плей-офф / 2-я нога / финал) из уже сыгранных матчей.
async function healStalledCompetition(comp: any, isNewFormatEuro: boolean): Promise<Response | null> {
  const { count: unplayedNow } = await supabase.from("cup_fixtures")
    .select("id", { count: "exact", head: true })
    .eq("competition_id", comp.id).eq("round", comp.current_round).eq("played", false);
  if ((unplayedNow ?? 0) > 0) return null;

  const { data: later } = await supabase.from("cup_fixtures")
    .select("round").eq("competition_id", comp.id).gt("round", comp.current_round).eq("played", false)
    .order("round", { ascending: true }).limit(1);
  if (later?.length) {
    await supabase.from("competitions").update({ current_round: later[0].round }).eq("id", comp.id);
    comp.current_round = later[0].round;
    return null;
  }

  if (!isNewFormatEuro) return null;
  const { data: playedRows } = await supabase.from("cup_fixtures")
    .select("*").eq("competition_id", comp.id).eq("round", comp.current_round).eq("played", true).eq("is_bye", false);
  if (!playedRows?.length) return null;
  const results = playedRows.map((f: any) => ({
    home: f.home_club, away: f.away_club, homeGoals: f.home_goals ?? 0, awayGoals: f.away_goals ?? 0,
    winner: f.winner_club, events: f.events, ratings: f.ratings, penalties: f.penalties,
    fixtureId: f.id, tieId: f.tie_id ?? null, leg: f.leg ?? null,
  }));
  return await advanceNewFormatEuro(comp, results, comp.id, undefined);
}

export async function POST(req: Request) {
  const body = await req.json();
  const { competitionId, userHomeGoals, userAwayGoals } = body;
  // Несколько человек (humans) принимаем только от сервера комнаты; снаружи работает одиночный режим user*.
  const H = normalizeHumans({
    humans: isInternalTick(req) ? body.humans : undefined,
    userClubId: body.userClubId, userTactic: body.userTactic, userLineup: body.userLineup, userLayout: body.userLayout,
  });
  const humanByClub = H.byClub;
  const legacyClub = H.legacyClubId;
  const humanClubIds = H.list.map(h => h.clubId);

  const { data: comp } = await supabase.from("competitions").select("*").eq("id", competitionId).single();
  if (!comp || comp.status === "finished") return Response.json({ error: "Competition not found or finished" }, { status: 404 });
  const blocked = await blockRoomSeason(comp.season_id, req);
  if (blocked) return blocked;

  const isNewFormatEuro = comp.type === "continental" && (comp.league_phase_rounds ?? 0) > 0;

  const healed = await healStalledCompetition(comp, isNewFormatEuro);
  if (healed) return healed;

  const { data: fixtures } = await supabase.from("cup_fixtures")
    .select("*").eq("competition_id", competitionId).eq("round", comp.current_round).eq("played", false);

  // Бай этого раунда (прямой квалификант плей-офф или нечётный остаток в
  // старом формате) уже "сыгран" мгновенно при создании раунда — учитываем
  // отдельно, иначе клуб потеряется при подсчёте победителей.
  const { data: byeRows } = await supabase.from("cup_fixtures")
    .select("*").eq("competition_id", competitionId).eq("round", comp.current_round).eq("is_bye", true);
  const byeWinnersThisRound: string[] = (byeRows ?? []).map((r: any) => r.winner_club).filter(Boolean);

  if (!fixtures?.length && !byeWinnersThisRound.length) return Response.json({ error: "No fixtures for current round" }, { status: 400 });

  if (!fixtures?.length && byeWinnersThisRound.length === 1 && !isNewFormatEuro) {
    // Старый формат: раунд состоял ТОЛЬКО из бая — сразу финализируем турнир.
    const winner = byeWinnersThisRound[0];
    await supabase.from("competitions").update({ status: "finished", winner_club: winner }).eq("id", competitionId);
    await applyClubEarning(comp.season_id, winner, comp.prize_winner, `${comp.name}_winner`, competitionId);
    return Response.json({ finished: true, winner, results: [], walkover: true });
  }

  const safeFixtures = fixtures ?? [];

  // ── Батч: составы и статусы всех клубов раунда — одним параллельным заходом ──
  const allClubs = [...new Set(safeFixtures.flatMap((f: any) => [f.home_club, f.away_club]))];
  const [playersArr, statusRes] = await Promise.all([
    Promise.all(allClubs.map((c: string) => getPlayersByClub(c, comp.season_id))),
    supabase.from("player_status").select("*").eq("season_id", comp.season_id).in("club_id", allClubs).gt("matches_out", 0),
  ]);
  const playersByClub: Record<string, any[]> = Object.fromEntries(allClubs.map((c: string, i: number) => [c, playersArr[i]]));
  const statusRows = statusRes.data ?? [];

  const unavailableByClub: Record<string, Set<string>> = {};
  for (const c of allClubs) unavailableByClub[c] = new Set();
  for (const row of statusRows) {
    if (row.competition_type === null || row.competition_type === comp.type) {
      unavailableByClub[row.club_id]?.add(rowKeyOf(row));
    }
  }

  const ratingCache: Record<string, number> = {};
  const getRating = (clubId: string) => {
    if (ratingCache[clubId] !== undefined) return ratingCache[clubId];
    const players = playersByClub[clubId] ?? [];
    const avg = players.length ? players.slice(0, 18).reduce((s: number, p: any) => s + (p.overall ?? 75), 0) / Math.min(players.length, 18) : 75;
    ratingCache[clubId] = Math.round(avg);
    return ratingCache[clubId];
  };

  for (const h of H.list) {
    if (!h.lineup) continue;
    const unavail = unavailableByClub[h.clubId] ?? new Set<string>();
    if (!h.lineup.some((p: any) => p && unavail.has(keyOf(p)))) continue;
    // Та же автозамена, что и в lib/simulateMatchday.ts (см. lib/humans.ts)
    const filled = fillUnavailable(h.lineup, playersByClub[h.clubId] ?? [], unavail, keyOf);
    if (filled.error) {
      if (legacyClub) return Response.json({ error: filled.error.message, availableCount: filled.error.availableCount, unavailablePlayers: filled.error.unavailablePlayers }, { status: 400 });
      h.lineup = undefined; // комната: тур не встаёт из-за одного клуба — автосостав
    } else {
      h.lineup = filled.lineup;
    }
  }

  const results: any[] = [];
  const statusUpdates: Record<string, StatusUpdateAcc> = {};
  const seasonStatsAccum: Record<string, SeasonStatAcc> = {};
  const fixtureWrites: any[] = [];

  // Матч "решающий" (нужен единоличный победитель ПРЯМО СЕЙЧАС, по итогам
  // именно этого матча) в двух случаях: старый формат (кубок страны,
  // суперкубок, старые еврокубки) — там КАЖДЫЙ раунд однокруговой, ничьих
  // не бывает по определению; либо новый формат еврокубка — но только если
  // это единственный однокруговой матч плей-офф, то есть финал. Ничья в
  // отдельном матче leg1/leg2 двухногового тура НЕ решающая — там победителя
  // определяет сумма двух матчей (см. ниже, advanceNewFormatEuro), и по
  // одной ноге пенальти в реальности не бьют.
  const stageInfoForDecisiveness = isNewFormatEuro
    ? getStageInfo(comp.name, comp.league_phase_rounds ?? 0, comp.current_round)
    : null;
  const isDecisiveSingleMatch = !isNewFormatEuro || stageInfoForDecisiveness?.isFinal === true;

  // Усталость клуба пользователя: кубковый матч в один тур с лигой — без восстановления между ними
  const { data: seasonRow } = await supabase.from("seasons").select("matchday").eq("id", comp.season_id).maybeSingle();
  const seasonMatchday: number = seasonRow?.matchday ?? 1;
  const fitness = new Map<string, number>();
  for (const h of H.list) for (const [k, v] of await loadFitness(comp.season_id, h.clubId, seasonMatchday)) fitness.set(k, v);
  // Капитаны клубов людей — одним запросом
  const captainByClub = new Map<string, string | null>();
  if (humanClubIds.length) {
    const { data: capRows } = await supabase.from("standings").select("club_id, captain_id").eq("season_id", comp.season_id).in("club_id", humanClubIds);
    for (const r of capRows ?? []) captainByClub.set(r.club_id, r.captain_id ?? null);
  }
  const fitnessRows: any[] = [];

  for (const fix of safeFixtures) {
    const homeUnavailable = unavailableByClub[fix.home_club] ?? new Set();
    const awayUnavailable = unavailableByClub[fix.away_club] ?? new Set();
    const homeAvailable = (playersByClub[fix.home_club] ?? []).filter((p: any) => !homeUnavailable.has(keyOf(p)));
    const awayAvailable = (playersByClub[fix.away_club] ?? []).filter((p: any) => !awayUnavailable.has(keyOf(p)));

    const hs = humanByClub.get(fix.home_club);
    const as_ = humanByClub.get(fix.away_club);
    const isUserMatch = !!hs || !!as_;
    let homeGoals: number, awayGoals: number;

    const override = (legacyClub && isUserMatch ? sanitizeOverride(body.userMatchOverride, fix.home_club, fix.away_club) : null)
      ?? sanitizeOverride(isInternalTick(req) ? body.matchOverrides?.[`${fix.home_club}|${fix.away_club}`] : undefined, fix.home_club, fix.away_club);
    if (override) {
      homeGoals = override.homeGoals; awayGoals = override.awayGoals;      // матч по минутам
    } else if (legacyClub && isUserMatch && userHomeGoals !== undefined && userAwayGoals !== undefined) {
      homeGoals = userHomeGoals; awayGoals = userAwayGoals;
    } else if (isUserMatch && (hs?.lineup?.length || as_?.lineup?.length)) {
      const homeXI = hs?.lineup?.length ? applyFitness(hs.lineup.filter((p: any) => !homeUnavailable.has(keyOf(p))), fitness) : getStartingXI(homeAvailable);
      const awayXI = as_?.lineup?.length ? applyFitness(as_.lineup.filter((p: any) => !awayUnavailable.has(keyOf(p))), fitness) : getStartingXI(awayAvailable);
      const homeTac = hs ? (hs.tactic || "Balanced") : getClubTactic(fix.home_club);
      const awayTac = as_ ? (as_.tactic || "Balanced") : getClubTactic(fix.away_club);
      const result = simulateMatch(homeXI, awayXI, homeTac, awayTac, hs ? (captainByClub.get(fix.home_club) ?? null) : null, as_ ? (captainByClub.get(fix.away_club) ?? null) : null);
      homeGoals = result.homeGoals; awayGoals = result.awayGoals;
    } else {
      const hr = getRating(fix.home_club);
      const ar = getRating(fix.away_club);
      const ht = getClubTactic(fix.home_club);
      const at = getClubTactic(fix.away_club);
      const r = simulateMatchByRating(hr, ar, ht, at);
      homeGoals = r.homeGoals; awayGoals = r.awayGoals;
    }

    const homeStarters = hs?.lineup?.length
      ? hs.lineup.filter((p: any) => !homeUnavailable.has(keyOf(p)))
      : getStartingXI(homeAvailable);
    const awayStarters = as_?.lineup?.length
      ? as_.lineup.filter((p: any) => !awayUnavailable.has(keyOf(p)))
      : getStartingXI(awayAvailable);

    const homeStartIds = new Set(homeStarters.map((p: any) => keyOf(p)));
    const awayStartIds = new Set(awayStarters.map((p: any) => keyOf(p)));
    const homeBench = homeAvailable.filter((p: any) => !homeStartIds.has(keyOf(p)));
    const awayBench = awayAvailable.filter((p: any) => !awayStartIds.has(keyOf(p)));

    const riskById = isUserMatch ? injuryRiskById([...homeStarters, ...awayStarters].map((p: any) => String(p.id ?? p.name)), fitness) : undefined;
    const events = override ? override.events : generateMatchEvents(homeGoals, awayGoals, homeStarters, awayStarters, homeBench, awayBench, riskById ? { riskById } : {});
    const ratings = generateMatchRatings(homeStarters, awayStarters, homeGoals, awayGoals, events, homeBench, awayBench);
    if (hs) fitnessRows.push(...fitnessRowsAfterMatch(comp.season_id, hs.clubId, seasonMatchday, ratings.home, playersByClub[hs.clubId] ?? [], fitness));
    if (as_) fitnessRows.push(...fitnessRowsAfterMatch(comp.season_id, as_.clubId, seasonMatchday, ratings.away, playersByClub[as_.clubId] ?? [], fitness));
    const layouts: any = {};
    if (hs?.layout) layouts.home = hs.layout;
    if (as_?.layout) layouts.away = as_.layout;
    if (Object.keys(layouts).length) (ratings as any).layout = layouts;

    // Победитель ЭТОГО матча. Для решающих матчей (см. isDecisiveSingleMatch
    // выше) ничья пробивается настоящей серией пенальти с реальными
    // игроками — результат сохраняется в penalties и его можно посмотреть
    // в отчёте о матче. Для отдельной ноги двухногового тура (не финал)
    // "победитель" по-прежнему чисто косметический — по одной ноге пенальти
    // не бьют, решает сумма двух матчей (см. advanceNewFormatEuro ниже).
    let winner: string;
    let penalties: PenaltyShootoutResult | null = null;
    if (homeGoals === awayGoals) {
      if (isDecisiveSingleMatch) {
        const shootout = simulatePenaltyShootout(homeStarters, awayStarters);
        penalties = shootout;
        winner = shootout.winner === "home" ? fix.home_club : fix.away_club;
      } else {
        winner = Math.random() > 0.5 ? fix.home_club : fix.away_club;
      }
    } else {
      winner = homeGoals > awayGoals ? fix.home_club : fix.away_club;
    }

    fixtureWrites.push(supabase.from("cup_fixtures").update({
      home_goals: homeGoals, away_goals: awayGoals, played: true, winner_club: winner, events, ratings, penalties,
    }).eq("id", fix.id));

    results.push({
      home: fix.home_club, away: fix.away_club, homeGoals, awayGoals, winner, events, ratings, penalties,
      fixtureId: fix.id, tieId: fix.tie_id ?? null, leg: fix.leg ?? null,
    });

    accumulateCardsAndInjuries(events, "home", fix.home_club, statusRows, statusUpdates, comp.type);
    accumulateCardsAndInjuries(events, "away", fix.away_club, statusRows, statusUpdates, comp.type);
    accumulateSeasonStats(events, "home", fix.home_club, ratings.home, seasonStatsAccum);
    accumulateSeasonStats(events, "away", fix.away_club, ratings.away, seasonStatsAccum);
  }

  await Promise.all([Promise.all(fixtureWrites), persistStatusAndStats(comp.season_id, allClubs, statusUpdates, seasonStatsAccum), saveFitness(fitnessRows)]);

  // Тик-даун травм (глобально) и дисквалификаций именно этого турнира —
  // раньше кубковые туры вообще не декрементили matches_out, из-за чего
  // дисквалификация в кубке никогда сама не заканчивалась естественным
  // путём (только если её попутно погасит лиговый тур — не та причина).
  try {
    const { data: tickRows } = await supabase.from("player_status")
      .select("*").eq("season_id", comp.season_id).in("club_id", allClubs).gt("matches_out", 0);
    const tickWrites = (tickRows ?? [])
      .filter((row: any) => row.competition_type === null || row.competition_type === comp.type)
      .filter((row: any) => {
        const scope = row.competition_type === null ? "injury" : comp.type;
        const key = `${row.club_id}::${rowKeyOf(row)}::${scope}`;
        return !statusUpdates[key]; // не трогаем то, что только что записали свежим значением в этом же туре
      })
      .map((row: any) => {
        const newOut = row.matches_out - 1;
        return newOut <= 0
          ? supabase.from("player_status").delete().eq("id", row.id)
          : supabase.from("player_status").update({ matches_out: newOut }).eq("id", row.id);
      });
    await Promise.all(tickWrites);
  } catch (e) { console.error("Cup suspension tick-down failed", e); }

  // ════════════════════════════════════════════════════════════════════════
  // НОВЫЙ ФОРМАТ: лиг-фаза → плей-офф с двумя ногами
  // ════════════════════════════════════════════════════════════════════════
  if (isNewFormatEuro) {
    return await advanceNewFormatEuro(comp, results, competitionId, humanClubIds);
  }

  // ════════════════════════════════════════════════════════════════════════
  // СТАРЫЙ ФОРМАТ: простой олимпийский плей-офф с баями (кубок страны,
  // суперкубок, и еврокубки, созданные до этой миграции)
  // ════════════════════════════════════════════════════════════════════════
  const winners = [...results.map(r => r.winner), ...byeWinnersThisRound];
  const isFinalRound = winners.length === 1;

  if (isFinalRound) {
    const winner = winners[0];
    const runner = results[0].home === winner ? results[0].away : results[0].home;
    await supabase.from("competitions").update({ status: "finished", winner_club: winner }).eq("id", competitionId);
    await Promise.all([
      applyClubEarning(comp.season_id, winner, comp.prize_winner, `${comp.name}_winner`, competitionId),
      applyClubEarning(comp.season_id, runner, comp.prize_runner, `${comp.name}_runner_up`, competitionId),
    ]);
    return Response.json({ finished: true, winner, results });
  }

  const nextRound = comp.current_round + 1;
  const { pairs, byeTeam } = generateKnockoutRound1(winners, comp.type === "continental" ? getClubLeague : undefined);

  // ВАЖНО (это и есть настоящая причина "турнир останавливается через
  // 2-3 раунда и дальше нет расписания"): раньше этот insert не проверял
  // ошибку вообще, а current_round обновлялся БЕЗУСЛОВНО чуть ниже, даже
  // если вставка строк для следующего раунда молча провалилась (например,
  // из-за отсутствовавшего match_date — здесь он не проставлялся вовсе, в
  // отличие от ВСЕХ остальных мест создания фикстур в игре). В базе
  // оставался раунд без единого матча, current_round уже указывал на него,
  // и /api/competitions/due (который ищет "неигранный матч в текущем
  // раунде") никогда больше не находил повода предложить этот турнир —
  // тот тихо замирал навсегда. Теперь: match_date проставляется как и
  // везде, ошибка insert проверяется, и current_round НЕ продвигается,
  // если вставка реально не удалась — вместо этого возвращается понятная
  // ошибка (её теперь видно в интерфейсе, см. app/dashboard/page.tsx).
  if (pairs.length > 0 || byeTeam) {
    const roundName = getRoundName(pairs.length + (byeTeam ? 1 : 0));
    const matchDate = getDomesticCupRoundDate(nextRound);
    const rows: any[] = pairs.map(p => ({
      competition_id: competitionId, round: nextRound, round_name: roundName,
      home_club: p.home, away_club: p.away, match_date: matchDate,
    }));
    if (byeTeam) {
      rows.push({
        competition_id: competitionId, round: nextRound, round_name: roundName,
        home_club: byeTeam, away_club: byeTeam, match_date: matchDate,
        played: true, winner_club: byeTeam, is_bye: true,
      });
    }
    const { error: insertErr } = await supabase.from("cup_fixtures").insert(withCupDefaults(rows));
    if (insertErr) {
      console.error(`cup_fixtures insert failed for ${comp.name} round ${nextRound}:`, insertErr);
      return Response.json({ error: `Failed to create round ${nextRound} fixtures: ${insertErr.message}` }, { status: 500 });
    }

    const participants = new Set([...results.map(r => r.home), ...results.map(r => r.away)]);
    for (const w of byeWinnersThisRound) participants.add(w);
    if (comp.prize_participation > 0) {
      await Promise.all([...participants].map(clubId =>
        applyClubEarning(comp.season_id, clubId, comp.prize_participation, `${comp.name}_round_${comp.current_round}`, competitionId)
      ));
    }
  }

  await supabase.from("competitions").update({ current_round: nextRound }).eq("id", competitionId);
  const oldDraw: DrawInfo = {
    competitionId, competitionName: comp.name, stage: getRoundName(pairs.length + (byeTeam ? 1 : 0)),
    pairs: pairs.map(p => ({ home: p.home, away: p.away })), byes: byeTeam ? [byeTeam] : [],
  };
  await announceDraw(comp, humanClubIds, oldDraw);
  return Response.json({ finished: false, nextRound, results, draw: oldDraw });
}

// ── Новый формат: продвижение после лиг-фазы и внутри двухногого плей-офф ──
async function advanceNewFormatEuro(comp: any, results: any[], competitionId: string, userClubId?: string | string[]) {
  const calKey = CAL_KEY_BY_NAME[comp.name];
  const leaguePhaseRounds: number = comp.league_phase_rounds ?? 0;

  // ── 1. Мы всё ещё в лиг-фазе? Просто как обычный тур мини-лиги. ──
  if (comp.current_round < leaguePhaseRounds) {
    const nextRound = comp.current_round + 1;
    await supabase.from("competitions").update({ current_round: nextRound }).eq("id", competitionId);
    return Response.json({ finished: false, nextRound, results });
  }

  // ── 2. Это был ПОСЛЕДНИЙ тур лиг-фазы — переходим в плей-офф. ──
  if (comp.current_round === leaguePhaseRounds) {
    return await transitionToKnockout(comp, competitionId, calKey, userClubId);
  }

  // ── 3. Мы в плей-офф: определяем стадию/ногу текущего раунда. ──
  const info = getStageInfo(comp.name, leaguePhaseRounds, comp.current_round);
  if (!info) return Response.json({ error: "Could not resolve knockout stage" }, { status: 500 });

  // ── 3a. Финал — один матч, турнир завершается. ──
  if (info.isFinal) {
    const winner = results[0].winner;
    const runner = results[0].home === winner ? results[0].away : results[0].home;
    await supabase.from("competitions").update({ status: "finished", winner_club: winner }).eq("id", competitionId);
    await Promise.all([
      applyClubEarning(comp.season_id, winner, comp.prize_winner, `${comp.name}_winner`, competitionId),
      applyClubEarning(comp.season_id, runner, comp.prize_runner, `${comp.name}_runner_up`, competitionId),
    ]);
    return Response.json({ finished: true, winner, results });
  }

  // ── 3b. Leg 1 сыгран — создаём leg 2 (те же пары, но дома/в гостях наоборот). ──
  if (info.leg === 1) {
    const nextRound = comp.current_round + 1;
    const legDate = getKnockoutLegDate(calKey, info.stage, 2);
    const rows = results.map(r => ({
      competition_id: competitionId, round: nextRound, round_name: getStageDisplayName(info.stage),
      tie_id: r.tieId, leg: 2, home_club: r.away, away_club: r.home, match_date: legDate,
    }));
    const { error: insertErr } = await supabase.from("cup_fixtures").insert(withCupDefaults(rows));
    if (insertErr) {
      console.error(`cup_fixtures insert failed (leg 2) for ${comp.name} round ${nextRound}:`, insertErr);
      return Response.json({ error: `Failed to create leg 2 fixtures: ${insertErr.message}` }, { status: 500 });
    }
    await supabase.from("competitions").update({ current_round: nextRound }).eq("id", competitionId);
    return Response.json({ finished: false, nextRound, results });
  }

  // ── 3c. Leg 2 сыгран — считаем сумму двух матчей, определяем победителей тура. ──
  const tieIds = [...new Set(results.map(r => r.tieId).filter(Boolean))];
  const { data: leg1Fixtures } = await supabase.from("cup_fixtures")
    .select("*").eq("competition_id", competitionId).eq("leg", 1).in("tie_id", tieIds);
  const leg1ByTie = new Map((leg1Fixtures ?? []).map((f: any) => [f.tie_id, f]));

  const tieWinners: string[] = [];
  for (const r of results) {
    const leg1 = leg1ByTie.get(r.tieId);
    if (!leg1) continue; // не должно происходить в норме
    const clubA = leg1.home_club, clubB = leg1.away_club; // r — leg2: home=B, away=A (развёрнуто)
    const aggA = (leg1.home_goals ?? 0) + r.awayGoals;
    const aggB = (leg1.away_goals ?? 0) + r.homeGoals;
    let winner: string;
    if (aggA > aggB) winner = clubA;
    else if (aggB > aggA) winner = clubB;
    else {
      // Равный агрегат по сумме двух матчей — самая настоящая серия
      // пенальти, пробитая прямо на поле второго матча (r.home = clubB
      // принимает). Раньше здесь была монетка без единого удара.
      const [homeSquad, awaySquad] = await Promise.all([
        getPlayersByClub(r.home, comp.season_id),
        getPlayersByClub(r.away, comp.season_id),
      ]);
      const shootout = simulatePenaltyShootout(getStartingXI(homeSquad), getStartingXI(awaySquad));
      winner = shootout.winner === "home" ? r.home : r.away; // r.home=clubB, r.away=clubA
      r.penalties = shootout;
      await supabase.from("cup_fixtures").update({ penalties: shootout, winner_club: winner }).eq("id", r.fixtureId);
    }
    tieWinners.push(winner);
  }

  // Прямые квалификанты (бай) этой стадии сидели в раунде leg1 (current_round - 1)
  const { data: byeRows } = await supabase.from("cup_fixtures")
    .select("winner_club").eq("competition_id", competitionId).eq("round", comp.current_round - 1).eq("is_bye", true);
  const byeWinners = (byeRows ?? []).map((r: any) => r.winner_club).filter(Boolean);

  const allWinners = [...tieWinners, ...byeWinners];

  // Призовые за прохождение стадии — всем, кто в ней участвовал (не байнутым напрямую)
  if (comp.prize_participation > 0 && tieWinners.length) {
    const participants = new Set([...results.map(r => r.home), ...results.map(r => r.away)]);
    await Promise.all([...participants].map(clubId =>
      applyClubEarning(comp.season_id, clubId, comp.prize_participation, `${comp.name}_${info.stage}`, competitionId)
    ));
  }

  const nextRound = comp.current_round + 1;
  const nextInfo = getStageInfo(comp.name, leaguePhaseRounds, nextRound);

  if (!nextInfo || nextInfo.isFinal) {
    // Следующий шаг — финал: один матч между двумя оставшимися финалистами.
    const [a, b] = allWinners;
    const { error: insertErr } = await supabase.from("cup_fixtures").insert(withCupDefaultsOne({
      competition_id: competitionId, round: nextRound, round_name: "Final",
      home_club: a, away_club: b, match_date: getKnockoutLegDate(calKey, "final", 1),
    }));
    if (insertErr) {
      console.error(`cup_fixtures insert failed (final) for ${comp.name} round ${nextRound}:`, insertErr);
      return Response.json({ error: `Failed to create final fixture: ${insertErr.message}` }, { status: 500 });
    }
    await supabase.from("competitions").update({ current_round: nextRound }).eq("id", competitionId);
    const finalDraw: DrawInfo = {
      competitionId, competitionName: comp.name, stage: getStageDisplayName("final"), pairs: [{ home: a, away: b }], byes: [],
    };
    await announceDraw(comp, userClubId, finalDraw);
    return Response.json({ finished: false, nextRound, results, draw: finalDraw });
  }

  // Следующая стадия — снова двухногий тур. Жеребьёвка среди прошедших
  // (по возможности не сводим два клуба одной лиги).
  const { pairs } = generateKnockoutRound1(allWinners, getClubLeague);
  const legDate = getKnockoutLegDate(calKey, nextInfo.stage, 1);
  const rows = pairs.map(p => ({
    competition_id: competitionId, round: nextRound, round_name: getStageDisplayName(nextInfo.stage),
    tie_id: crypto.randomUUID(), leg: 1, home_club: p.home, away_club: p.away, match_date: legDate,
  }));
  const { error: insertErr2 } = await supabase.from("cup_fixtures").insert(withCupDefaults(rows));
  if (insertErr2) {
    console.error(`cup_fixtures insert failed (${nextInfo.stage}) for ${comp.name} round ${nextRound}:`, insertErr2);
    return Response.json({ error: `Failed to create ${nextInfo.stage} fixtures: ${insertErr2.message}` }, { status: 500 });
  }
  await supabase.from("competitions").update({ current_round: nextRound }).eq("id", competitionId);
  const stageDraw: DrawInfo = {
    competitionId, competitionName: comp.name, stage: getStageDisplayName(nextInfo.stage),
    pairs: pairs.map(p => ({ home: p.home, away: p.away })), byes: [],
  };
  await announceDraw(comp, userClubId, stageDraw);
  return Response.json({ finished: false, nextRound, results, draw: stageDraw });
}

// ── Переход из лиг-фазы в плей-офф: таблица очков → прямые квалификанты +
// посев стыковых матчей (двухногих) для оставшегося пула. ──
async function transitionToKnockout(comp: any, competitionId: string, calKey: "champions_league" | "europa_league" | "conference_league", userClubId?: string | string[]) {
  const phaseConfig = LEAGUE_PHASE_CONFIG[comp.name];
  if (!phaseConfig) return Response.json({ error: "No league-phase config for this competition" }, { status: 500 });

  const { data: allFixtures } = await supabase.from("cup_fixtures")
    .select("*").eq("competition_id", competitionId).lte("round", comp.league_phase_rounds).eq("played", true);

  const table = new Map<string, { points: number; gf: number; ga: number }>();
  const ensure = (c: string) => { if (!table.has(c)) table.set(c, { points: 0, gf: 0, ga: 0 }); return table.get(c)!; };
  for (const f of allFixtures ?? []) {
    const h = ensure(f.home_club), a = ensure(f.away_club);
    h.gf += f.home_goals ?? 0; h.ga += f.away_goals ?? 0;
    a.gf += f.away_goals ?? 0; a.ga += f.home_goals ?? 0;
    if ((f.home_goals ?? 0) > (f.away_goals ?? 0)) h.points += 3;
    else if ((f.home_goals ?? 0) < (f.away_goals ?? 0)) a.points += 3;
    else { h.points += 1; a.points += 1; }
  }

  const standings = [...table.entries()]
    .map(([club, s]) => ({ club, ...s, gd: s.gf - s.ga }))
    .sort((x, y) => y.points - x.points || y.gd - x.gd || y.gf - x.gf);

  const direct = standings.slice(0, phaseConfig.directQualify).map(s => s.club);
  const playoffPoolSize = 2 * (phaseConfig.koEntrySize - phaseConfig.directQualify);
  const playoffPool = standings.slice(phaseConfig.directQualify, phaseConfig.directQualify + playoffPoolSize).map(s => s.club);
  // Остальные (за пределами playoffPool) — выбывают из турнира, дальше не участвуют.

  const half = Math.floor(playoffPool.length / 2);
  const seededPairs = Array.from({ length: half }, (_, i) => ({
    home: playoffPool[i], away: playoffPool[playoffPool.length - 1 - i],
  }));

  const playoffRound = comp.league_phase_rounds + 1;
  const legDate = getKnockoutLegDate(calKey, "playoff", 1);

  const rows: any[] = seededPairs.map(p => ({
    competition_id: competitionId, round: playoffRound, round_name: "Playoff Round",
    tie_id: crypto.randomUUID(), leg: 1, home_club: p.home, away_club: p.away, match_date: legDate,
  }));
  for (const club of direct) {
    rows.push({
      competition_id: competitionId, round: playoffRound, round_name: "Playoff Round",
      home_club: club, away_club: club, played: true, winner_club: club, is_bye: true,
      match_date: legDate,
    });
  }

  const { error: insErr } = await supabase.from("cup_fixtures").insert(withCupDefaults(rows));
  if (insErr) {
    console.error("transitionToKnockout insert failed", insErr);
    return Response.json({ error: `Failed to create knockout round: ${insErr.message}` }, { status: 500 });
  }
  await supabase.from("competitions").update({ phase: "knockout", current_round: playoffRound }).eq("id", competitionId);

  const draw: DrawInfo = {
    competitionId, competitionName: comp.name, stage: getStageDisplayName("playoff"),
    pairs: seededPairs, byes: direct,
    standings: standings.map(s => ({ club: s.club, points: s.points, gd: s.gd })),
  };
  await announceDraw(comp, userClubId, draw);

  return Response.json({ finished: false, nextRound: playoffRound, results: [], transitionedToKnockout: true, standings, draw });
}
