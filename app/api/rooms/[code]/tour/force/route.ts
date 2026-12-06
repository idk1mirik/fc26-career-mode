// POST /api/rooms/[code]/tour/force — хост играет ход (или второй тайм) не дожидаясь неготовых.
// Таймеров в игре нет: ход начинается, когда готовы все. Эта кнопка — запасной выход, если кто-то отошёл.
import { runRoomTick } from "@/lib/roomTick";
import { finishLiveEvent } from "@/lib/roomLive";
import { ApiError, handle, requireUser, loadRoom, requireMember, requireHost } from "@/lib/roomServer";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    await requireMember(room.id, userId);
    requireHost(room, userId);
    if (room.status !== "playing" || !room.season_id) throw new ApiError(409, "room_not_playing");
    if (room.season_finished) throw new ApiError(409, "season_finished");
    if (room.tick_state === "running") throw new ApiError(409, "tick_running");
    const result = room.tick_state === "halftime" ? await finishLiveEvent(room) : await runRoomTick(room);
    if (!result.ok && result.reason === "error") throw new ApiError(500, "tick_failed");
    return Response.json({ ok: true, ticked: result.ok });
  });
}
