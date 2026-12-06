// POST /api/rooms/[code]/club/random — «случайный клуб»: игрок получает случайный свободный клуб лиги (только в лобби).
import { ApiError, handle, requireUser, loadRoom, requireMember, requireLobby, assignRandomClub } from "@/lib/roomServer";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    const me = await requireMember(room.id, userId);
    requireLobby(room);
    if (!room.league_id) throw new ApiError(409, "no_league");
    const club = await assignRandomClub(room, me.id);
    if (!club) throw new ApiError(409, "no_free_club");
    return Response.json({ ok: true, club });
  });
}
