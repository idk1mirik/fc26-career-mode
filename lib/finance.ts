// lib/finance.ts — единая точка входа для всего, что связано с деньгами клуба.
// Раньше бюджет считался на лету на странице лиги и нигде не сохранялся;
// теперь это персистентное поле standings.budget, которое действительно
// тратится и пополняется.
import { supabase } from "./supabase";
import { getLeaguePositionPrize } from "./competitions";

// ── Стартовый бюджет клуба (сезон 1) — пропорционально силе состава ──
// Перенесено из app/league/[id]/page.tsx, где раньше пересчитывалось
// заново при каждом рендере вместо того чтобы один раз сохраниться.
//
// ВАЖНО: коэффициенты пересчитаны под подорожавший computeMarketValue()
// (там появился множитель за позицию и возраст, из-за чего squadValue
// вырос в 2-3 раза). Старые коэффициенты (0.22-0.47) с новыми ценами
// давали бюджеты вида 600-800M у топ-клубов — сильно перебор. Проверено
// на реальных клубах из датасета: Real Madrid/Arsenal ~270-340M,
// Man City/Liverpool ~200-260M, крепкий середняк (Everton) ~70M,
// нижние лиги (Cardiff, Degerfors) ~5-10M.
export function computeInitialBudget(squadValue: number, avgOverall: number): number {
  let ratio: number;
  if (avgOverall >= 80) ratio = 0.17;
  else if (avgOverall >= 74) ratio = 0.13;
  else if (avgOverall >= 68) ratio = 0.09;
  else ratio = 0.06;

  const raw = squadValue * ratio;
  return Math.max(Math.round(raw / 500_000) * 500_000, 1_500_000);
}

// ── Атомарное изменение бюджета ──
// Раньше: прочитать бюджет → записать «прочитанное ± сумма». Два одновременных платежа затирали друг друга.
// Теперь: SQL-функция adjust_club_budget (sql/007_atomic_budget.sql) — одна атомарная операция в базе.
// Если функции нет (скрипт не выполнен) — условное обновление «только если бюджет всё ещё равен прочитанному»
// с повторами и случайной паузой.
let budgetRpc: "unknown" | "ok" | "off" = "unknown";

async function adjustBudget(seasonId: string, clubId: string, delta: number, floor?: number): Promise<boolean> {
  if (budgetRpc !== "off") {
    const { data, error } = await supabase.rpc("adjust_club_budget", { p_season: seasonId, p_club: clubId, p_delta: delta, p_floor: floor ?? null });
    if (!error) { budgetRpc = "ok"; return data === true; }
    if (budgetRpc === "unknown") { budgetRpc = "off"; console.warn("adjust_club_budget недоступна (выполни sql/007_atomic_budget.sql): бюджет меняется условными обновлениями"); }
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const { data: row } = await supabase.from("standings")
      .select("budget").eq("season_id", seasonId).eq("club_id", clubId).maybeSingle();
    if (!row) return false;
    const next = (row.budget ?? 0) + delta;
    if (floor !== undefined && next < floor) return false;
    let q = supabase.from("standings").update({ budget: next }).eq("season_id", seasonId).eq("club_id", clubId);
    q = row.budget == null ? q.is("budget", null) : q.eq("budget", row.budget);
    const { data: updated, error } = await q.select("budget");
    if (!error && updated?.length) return true;
    if (attempt >= 1) await new Promise(r => setTimeout(r, Math.random() * Math.min(400, 15 * 2 ** Math.min(attempt, 5))));
  }
  return false;
}

// ── Запись в бухгалтерскую книгу + немедленное применение к балансу ──
export async function applyClubEarning(
  seasonId: string, clubId: string, amount: number, reason: string, competitionId?: string
) {
  if (!amount) return;
  await supabase.from("club_earnings").insert({
    season_id: seasonId, club_id: clubId, amount, reason, competition_id: competitionId ?? null,
  });
  if (!(await adjustBudget(seasonId, clubId, amount))) console.error("applyClubEarning: budget not updated", { seasonId, clubId, amount, reason });
}

// Списание при покупке игрока — не даёт уйти в минус.
export async function chargeClub(seasonId: string, clubId: string, amount: number): Promise<boolean> {
  return adjustBudget(seasonId, clubId, -amount, 0);
}

// Возврат списанного (сделка сорвалась: игрока уже купил другой клуб).
export async function refundClub(seasonId: string, clubId: string, amount: number): Promise<void> {
  if (amount) await adjustBudget(seasonId, clubId, amount);
}

// ── Призовые за итоговое место в лиге — начисляются один раз, когда сезон
// переходит в статус "finished". Раньше getLeaguePositionPrize существовала,
// но не вызывалась вообще нигде.
export async function awardLeaguePositionPrizes(seasonId: string) {
  const { data: standings } = await supabase.from("standings")
    .select("*").eq("season_id", seasonId)
    .order("points", { ascending: false }).order("gf", { ascending: false });

  if (!standings?.length) return;
  const total = standings.length;

  for (let i = 0; i < standings.length; i++) {
    const position = i + 1;
    const prize = getLeaguePositionPrize(position, total);
    if (prize > 0) {
      await applyClubEarning(seasonId, standings[i].club_id, prize, `league_position_${position}`);
    }
  }
}
