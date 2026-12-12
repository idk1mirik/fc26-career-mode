// GET /api/rooms/mine — комнаты, где игрок уже состоит (вернуться в свою игру без кода) и куда переехать после нового сезона.
import { getAdmin } from "@/lib/supabaseAdmin";
import { getLeague } from "@/lib/roomRules";
import { handle, requireUser } from "@/lib/roomServer";

export async function GET(req: Request) {
  return handle(async () => {
    const userId = await requireUser(req);
    const db = getAdmin();
    const { data: mine, error } = await db.from("room_members").select("room_id, nick, club_id, next_room_code, joined_at").eq("user_id", userId).order("joined_at", { ascending: false }).limit(20);
    if (error) throw error;
    const ids = (mine ?? []).map((m: any) => m.room_id);
    const { data: rooms } = ids.length ? await db.from("rooms").select("id, code, status, league_id, season_finished").in("id", ids).in("status", ["lobby", "playing", "rolled"]) : { data: [] as any[] };
    const out = (mine ?? []).flatMap((m: any) => {
      const r = (rooms ?? []).find((x: any) => x.id === m.room_id);
      return r ? [{ code: r.code, status: r.status, leagueName: getLeague(r.league_id)?.name ?? null, nick: m.nick, clubId: m.club_id, seasonFinished: !!r.season_finished, nextRoomCode: m.next_room_code ?? null }] : [];
    });
    return Response.json({ rooms: out });
  });
}
