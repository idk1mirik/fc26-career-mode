// POST /api/rooms/[code]/next-season — сезон закончен: комната переходит на новый сезон.
// Каждый игрок продолжает в своей лиге (повышение/понижение), игроки одной лиги — вместе в новой комнате.
// Может вызвать любой участник; повторный вызов безопасен. В ответе — код новой комнаты этого игрока.
import { rollRoomToNextSeason } from "@/lib/roomRollover";
import { ApiError, handle, requireUser, loadRoom, requireMember, loadMembers } from "@/lib/roomServer";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    const me = await requireMember(room.id, userId);

    if (room.status !== "rolled") {
      if (room.status !== "playing" || !room.season_id) throw new ApiError(409, "room_not_playing");
      if (!room.season_finished) throw new ApiError(409, "season_not_finished");
      const result = await rollRoomToNextSeason(room);
      if (!result.ok) {
        if (result.reason === "busy") throw new ApiError(409, "tick_running");
        if (result.reason === "not_finished") throw new ApiError(409, "season_not_finished");
        throw new ApiError(500, "rollover_failed");
      }
    }
    const mine = (await loadMembers(room.id)).find(m => m.id === me.id);
    return Response.json({ ok: true, nextRoomCode: mine?.next_room_code ?? null });
  });
}
