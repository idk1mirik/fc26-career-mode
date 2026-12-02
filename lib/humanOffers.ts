// lib/humanOffers.ts — сделки между людьми. Купить игрока человека «по цене» нельзя: покупка превращается
// в предложение (transfer_offers), владелец принимает или отклоняет его тем же способом, что предложения ИИ-клубов.
import { supabase } from "./supabase";
import { pushNotification } from "./notifications";
import { OFFER_LIFETIME, buildHumanOfferTerms } from "./transferInterestServer";

export interface HumanOfferInput {
  seasonId: string; playerId: string; playerName: string; fromClub: string; toClub: string;
  fee: number; wage: number; years: number;
}

const money = (n: number) => `€${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;

/** Создаёт предложение от человека человеку. Повторное предложение на того же игрока возвращает уже открытое. null — игрока нельзя предложить (в аренде / не в клубе). */
export async function createHumanOffer(a: HumanOfferInput): Promise<{ offerId: string; existed: boolean } | null> {
  const { data: open } = await supabase.from("transfer_offers").select("id")
    .eq("season_id", a.seasonId).eq("player_id", a.playerId).eq("from_club", a.fromClub).in("status", ["pending", "club_agreed"]).maybeSingle();
  if (open) return { offerId: open.id, existed: true };

  const built = await buildHumanOfferTerms(a.seasonId, a.playerId, a.toClub, a.fromClub, a.wage);
  if (!built) return null;
  const { data: season } = await supabase.from("seasons").select("matchday").eq("id", a.seasonId).maybeSingle();
  const matchday = season?.matchday ?? 1;
  const { data: row, error } = await supabase.from("transfer_offers").insert({
    season_id: a.seasonId, player_id: a.playerId, player_name: a.playerName, from_club: a.fromClub, to_club: a.toClub,
    fee: a.fee, max_fee: a.fee, wage_offer: built.wage, years_offer: a.years, interest_level: "hot", interest_score: 100,
    status: "pending", source: "human", terms: built.terms, created_matchday: matchday, expires_matchday: matchday + OFFER_LIFETIME,
  }).select().single();
  if (error || !row) throw error ?? new Error("offer_failed");

  await pushNotification({
    seasonId: a.seasonId, clubId: a.toClub, type: "transfer_offer", title: "Новое предложение",
    message: `${a.fromClub} (менеджер-игрок) предлагает ${money(a.fee)} за ${a.playerName}. Ответ нужен в течение ${OFFER_LIFETIME} туров.`,
    meta: { offerId: row.id, playerId: a.playerId, fee: a.fee, buyer: a.fromClub },
  });
  return { offerId: row.id, existed: false };
}
