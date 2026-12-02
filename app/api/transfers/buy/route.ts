// app/api/transfers/buy/route.ts
// Покупка игрока — сумма трансфера теперь торгуема (см. TransferSigningModal),
// клуб-продавец не отдаст игрока дешевле 85% от запрошенной цены.
import { supabase } from "@/lib/supabase";
import { loadAllPlayers, invalidateOverridesCache } from "@/lib/players";
import { chargeClub, applyClubEarning, refundClub } from "@/lib/finance";
import { checkTransferWindow } from "@/lib/transferWindow";
import { calculateWageDemand, getCareerId } from "@/lib/contracts";

import { guardClub, humanClubsOf } from "@/lib/actor";
import { movePlayer } from "@/lib/ownership";
import { createHumanOffer } from "@/lib/humanOffers";
export async function POST(req: Request) {
  const { seasonId, buyerClubId, playerId, terms } = await req.json();
  const roomDenied = await guardClub(req, seasonId, buyerClubId);
  if (roomDenied) return roomDenied;
  if (!seasonId || !buyerClubId || !playerId) {
    return Response.json({ error: "seasonId, buyerClubId and playerId required" }, { status: 400 });
  }

  const window = await checkTransferWindow(seasonId);
  if (!window.open) return Response.json({ error: "Transfer window is closed" }, { status: 403 });

  const all = await loadAllPlayers();
  const player = all.find(p => p.id === playerId);
  if (!player) return Response.json({ error: "Player not found" }, { status: 404 });

  const { data: overrideRow } = await supabase.from("squad_overrides")
    .select("club_id").eq("season_id", seasonId).eq("player_id", playerId).maybeSingle();
  const currentClub = overrideRow?.club_id ?? player.team;

  if (currentClub.toLowerCase() === buyerClubId.toLowerCase()) {
    return Response.json({ error: "Player already belongs to this club" }, { status: 400 });
  }

  const marketFee = player.market_value;
  // Торг по сумме трансфера — раньше платили строго market_value без
  // вариантов. Теперь можно предложить меньше, но клуб-продавец не отдаст
  // игрока дешевле 85% от запрошенной цены — проверяем на сервере тоже, а
  // не только в модалке на клиенте (иначе можно было бы обойти отказ
  // прямым запросом к API).
  const offeredFee = Math.max(0, Number(terms?.offeredFee) || marketFee);
  if (offeredFee < marketFee * 0.85) {
    return Response.json({ error: `${currentClub} rejects this offer — too far below the asking price of ${marketFee}` }, { status: 400 });
  }
  const fee = offeredFee;
  // Полный контракт (см. TransferSigningModal) добавляет подписной бонус и
  // комиссию агента поверх суммы трансфера — раньше списывалась только fee.
  const signingBonus = Math.max(0, Number(terms?.signingBonus) || 0);
  const agentFee = Math.max(0, Number(terms?.agentFee) || 0);
  const totalCost = fee + signingBonus + agentFee;

  // Игрока управляющего-человека нельзя купить «по прайсу»: покупка становится предложением, владелец решает сам
  if ((await humanClubsOf(seasonId)).has(String(currentClub).toLowerCase())) {
    const offer = await createHumanOffer({
      seasonId, playerId, playerName: player.name, fromClub: buyerClubId, toClub: currentClub, fee,
      wage: Math.max(0, Number(terms?.wage) || 0), years: Math.max(1, Number(terms?.years) || 3),
    });
    if (!offer) return Response.json({ error: "This player can't receive an offer right now (on loan?)", code: "offer_unavailable" }, { status: 409 });
    return Response.json({ pendingOffer: true, offerId: offer.offerId, ownerClub: currentClub, fee });
  }

  const charged = await chargeClub(seasonId, buyerClubId, totalCost);
  if (!charged) return Response.json({ error: "Insufficient budget" }, { status: 400 });

  // Атомарный захват игрока: если его за это время уже забрал другой клуб (например, другой игрок комнаты), деньги возвращаются
  if (!(await movePlayer(seasonId, playerId, currentClub, buyerClubId))) {
    await refundClub(seasonId, buyerClubId, totalCost);
    return Response.json({ error: "Player was already signed by another club", code: "player_already_moved" }, { status: 409 });
  }

  // Продающему клубу — только сама сумма трансфера (бонус и комиссия — расходы покупателя, не доход продавца)
  await applyClubEarning(seasonId, currentClub, fee, "transfer_sale");

  await supabase.from("transfers").insert({
    season_id: seasonId, player_id: playerId, player_name: player.name,
    from_club: currentClub, to_club: buyerClubId, fee, type: "transfer",
  });

  // Если игрок в этот момент висел лотом на рынке (продавал его прошлый владелец) — снимаем
  await supabase.from("transfer_listings")
    .update({ status: "cancelled", resolved_at: new Date().toISOString() })
    .eq("season_id", seasonId).eq("player_id", playerId).eq("status", "open");

  invalidateOverridesCache(seasonId);

  // Контракт: старый — у прежнего клуба, его нужно закрыть, у нового
  // владельца создать свежий (иначе привязка club_id в contracts не
  // совпадает с реальным клубом игрока после трансфера).
  try {
    const { data: oldContract } = await supabase.from("contracts")
      .select("*").eq("season_id", seasonId).eq("club_id", currentClub).eq("player_id", playerId).maybeSingle();

    await supabase.from("contracts").delete()
      .eq("season_id", seasonId).eq("club_id", currentClub).eq("player_id", playerId);

    const newWage = terms?.wageWeekly > 0 ? terms.wageWeekly : (oldContract?.wage_weekly ?? 0) > 0 ? oldContract.wage_weekly : calculateWageDemand(
      { overall: player.overall, age: player.age }, { reputationDiscount: 0 }, "rotation"
    );
    const careerId = oldContract?.career_id ?? await getCareerId(seasonId);

    await supabase.from("contracts").insert({
      season_id: seasonId, career_id: careerId,
      club_id: buyerClubId, player_id: playerId, player_name: player.name,
      wage_weekly: newWage, years_left: terms?.yearsLeft ?? 3, squad_role: terms?.squadRole ?? oldContract?.squad_role ?? "rotation",
      release_clause: null, signing_bonus: signingBonus, agent_fee: agentFee,
      goal_bonus: terms?.goalBonus ?? 0, appearance_bonus: terms?.appearanceBonus ?? 0,
      buyback_clause: terms?.buybackClause ?? false, buyback_price: terms?.buybackPrice ?? null, buyback_club: terms?.buybackClause ? currentClub : null,
      initial_payment_pct: terms?.initialPaymentPct ?? 100, additional_terms: terms?.additionalTerms || null,
      happiness: 65, // чуть ниже нейтрали — обвыкается в новом клубе
      wants_renewal: false, transfer_listed: false,
    });
  } catch (e) { console.error("Contract transfer failed", e); }

  return Response.json({ success: true, player: { ...player, team: buyerClubId }, fee, totalCost, fromClub: currentClub });
}
