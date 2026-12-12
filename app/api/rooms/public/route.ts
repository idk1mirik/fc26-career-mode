// GET /api/rooms/public — список открытых комнат (хост включил «Открытая комната») со свободными местами.
// Заодно лениво чистит брошенные комнаты: лобби старше суток и завершённые/закрытые старше недели.
import { getAdmin } from "@/lib/supabaseAdmin";
import { getLeague } from "@/lib/roomRules";
import { handle } from "@/lib/roomServer";

export async function GET() {
  return handle(async () => {
    const db = getAdmin();
    const day = 24 * 3600_000;
    try {
      await db.from("rooms").delete().eq("status", "lobby").lt("created_at", new Date(Date.now() - day).toISOString());
      await db.from("rooms").delete().in("status", ["rolled", "closed"]).lt("created_at", new Date(Date.now() - 7 * day).toISOString());
    } catch { /* уборка не должна ломать список */ }

    const { data: rooms, error } = await db.from("rooms").select("id, code, status, league_id, max_players, season_finished, host_user_id")
      .eq("is_public", true).in("status", ["lobby", "playing"]).order("created_at", { ascending: false }).limit(30);
    if (error) throw error;
    const ids = (rooms ?? []).map((r: any) => r.id);
    const { data: members } = ids.length ? await db.from("room_members").select("room_id, user_id, nick").in("room_id", ids) : { data: [] as any[] };
    const out = (rooms ?? []).map((r: any) => {
      const ms = (members ?? []).filter((m: any) => m.room_id === r.id);
      return {
        code: r.code, status: r.status, leagueName: getLeague(r.league_id)?.name ?? null, players: ms.length, maxPlayers: r.max_players,
        hostNick: ms.find((m: any) => m.user_id === r.host_user_id)?.nick ?? null, seasonFinished: !!r.season_finished,
      };
    }).filter((r: any) => r.players < r.maxPlayers);
    return Response.json({ rooms: out });
  });
}
