// lib/ownership.ts — атомарная смена владельца игрока (комнаты: два человека не могут купить одного игрока).
// Работает без SQL-функций: каждое решение принимает одна условная операция в БД.
//   • строка владельца уже есть → UPDATE ... WHERE club_id = <прочитанное значение>: выигрывает ровно один;
//   • строки нет (игрок у базового клуба) → INSERT: уникальный ключ (season_id, player_id) пропускает ровно одного.
// Проигравший получает false и должен откатить свои деньги.
import { supabase } from "./supabase";

export async function movePlayer(seasonId: string, playerId: string, expectedClub: string, newClub: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { data: row } = await supabase.from("squad_overrides").select("club_id")
    .eq("season_id", seasonId).eq("player_id", playerId).maybeSingle();

  if (row) {
    if (String(row.club_id).toLowerCase() !== String(expectedClub).toLowerCase()) return false;   // уже у другого клуба
    const { data: updated, error } = await supabase.from("squad_overrides")
      .update({ club_id: newClub, updated_at: now })
      .eq("season_id", seasonId).eq("player_id", playerId).eq("club_id", row.club_id).select("player_id");
    if (error) throw error;
    return !!updated?.length;
  }

  const { error } = await supabase.from("squad_overrides").insert({ season_id: seasonId, player_id: playerId, club_id: newClub, updated_at: now });
  if (!error) return true;
  if ((error as any).code === "23505") return false;                                              // кто-то успел раньше
  throw error;
}
