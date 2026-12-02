// app/api/transfers/sell/route.ts
// Quick Sell — мгновенная продажа ИИ-клубу со скидкой от рыночной цены.
// Чем выше рейтинг игрока, тем больше скидка: топ-игрока "по-быстрому" за
// один клик реалистично не продать по полной цене — только через рынок
// (см. /api/transfers/list) или обычный трансфер (/api/transfers/buy со
// стороны другого клуба). Средних и слабых игроков забирают охотнее.
import { supabase } from "@/lib/supabase";
import leagues from "@/data/leagues.json";
import { loadAllPlayers, invalidateOverridesCache } from "@/lib/players";
import { applyClubEarning } from "@/lib/finance";
import { checkTransferWindow } from "@/lib/transferWindow";
import { calculateWageDemand, getCareerId } from "@/lib/contracts";
import { pushNotification } from "@/lib/notifications";

import { guardClub } from "@/lib/actor";
import { movePlayer } from "@/lib/ownership";
function quickSellMultiplier(ovr: number): number {
  const base = 0.65;
  const starPenalty = Math.max(0, ovr - 70) * 0.012;
  return Math.max(0.25, base - starPenalty);
}

export async function POST(req: Request) {
  const { seasonId, sellerClubId, playerId, withBuyback } = await req.json();
  const roomDenied = await guardClub(req, seasonId, sellerClubId);
  if (roomDenied) return roomDenied;
  if (!seasonId || !sellerClubId || !playerId) {
    return Response.json({ error: "seasonId, sellerClubId and playerId required" }, { status: 400 });
  }

  const window = await checkTransferWindow(seasonId);
  if (!window.open) return Response.json({ error: "Transfer window is closed" }, { status: 403 });

  const all = await loadAllPlayers();
  const player = all.find(p => p.id === playerId);
  if (!player) return Response.json({ error: "Player not found" }, { status: 404 });

  const { data: overrideRow } = await supabase.from("squad_overrides")
    .select("club_id").eq("season_id", seasonId).eq("player_id", playerId).maybeSingle();
  const currentClub = overrideRow?.club_id ?? player.team;

  if (currentClub.toLowerCase() !== sellerClubId.toLowerCase()) {
    return Response.json({ error: "This player is not in your squad" }, { status: 400 });
  }

  const multiplier = quickSellMultiplier(player.overall ?? 70);
  const fee = Math.max(10_000, Math.round((player.market_value * multiplier) / 10_000) * 10_000);

  let destinationClub: string;
  if (player.team.toLowerCase() !== sellerClubId.toLowerCase()) {
    // Игрок когда-то был куплен — возвращаем в исходный клуб
    destinationClub = player.team;
  } else {
    // Родной игрок клуба — уходит в случайный другой клуб той же лиги
    const league = (leagues as any[]).find(l => l.name === player.league);
    const candidates: string[] = (league?.clubs ?? [])
      .map((c: any) => c.id)
      .filter((id: string) => id.toLowerCase() !== sellerClubId.toLowerCase());
    destinationClub = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : sellerClubId; // нет других клубов в лиге — не должно случаться
  }

  // Атомарная смена владельца до начисления денег (см. lib/ownership.ts)
  if (!(await movePlayer(seasonId, playerId, sellerClubId, destinationClub))) {
    return Response.json({ error: "Player is no longer at your club", code: "player_already_moved" }, { status: 409 });
  }
  await applyClubEarning(seasonId, sellerClubId, fee, "quick_sell");

  await supabase.from("transfers").insert({
    season_id: seasonId, player_id: playerId, player_name: player.name,
    from_club: sellerClubId, to_club: destinationClub, fee, type: "quick_sell",
  });

  // Если игрок в этот момент ещё и висел лотом на рынке — снимаем, он больше не наш
  await supabase.from("transfer_listings")
    .update({ status: "cancelled", resolved_at: new Date().toISOString() })
    .eq("season_id", seasonId).eq("player_id", playerId).eq("status", "open");

  invalidateOverridesCache(seasonId);

  try {
    const { data: oldContract } = await supabase.from("contracts")
      .select("*").eq("season_id", seasonId).eq("club_id", sellerClubId).eq("player_id", playerId).maybeSingle();

    await supabase.from("contracts").delete()
      .eq("season_id", seasonId).eq("club_id", sellerClubId).eq("player_id", playerId);

    const newWage = (oldContract?.wage_weekly ?? 0) > 0 ? oldContract.wage_weekly : calculateWageDemand(
      { overall: player.overall ?? 70, age: player.age ?? 25 }, { reputationDiscount: 0 }, "rotation"
    );
    const careerId = oldContract?.career_id ?? await getCareerId(seasonId);
    // Опция обратного выкупа для себя — раньше продажа была окончательной
    // без вариантов. Если включена, продавец (сам пользователь) сможет
    // выкупить игрока обратно в любой момент, пока контракт действует, за
    // fee * 1.4 (наценка — иначе это было бы бесплатным способом "спрятать"
    // игрока от зарплаты на время).
    const buybackPrice = withBuyback ? Math.round(fee * 1.4) : null;

    await supabase.from("contracts").insert({
      season_id: seasonId, career_id: careerId,
      club_id: destinationClub, player_id: playerId, player_name: player.name,
      wage_weekly: newWage, years_left: 3, squad_role: oldContract?.squad_role ?? "rotation",
      release_clause: null, signing_bonus: 0, happiness: 65,
      buyback_clause: !!withBuyback, buyback_price: buybackPrice, buyback_club: withBuyback ? sellerClubId : null,
      wants_renewal: false, transfer_listed: false,
    });
  } catch (e) { console.error("Contract transfer (quick sell) failed", e); }

  await pushNotification({
    seasonId, clubId: sellerClubId, type: "sale_quick",
    title: "Быстрая продажа совершена",
    message: `${player.name} продан в ${destinationClub} за ${fee.toLocaleString()}.`,
    meta: { playerId, playerName: player.name, price: fee, toClub: destinationClub },
  });

  return Response.json({ success: true, fee, toClub: destinationClub, discountApplied: Math.round((1 - multiplier) * 100), buybackPrice: withBuyback ? Math.round(fee * 1.4) : null });
}
