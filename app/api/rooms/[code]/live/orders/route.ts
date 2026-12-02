// POST /api/rooms/[code]/live/orders — приказы на перерыв: тактика и замены. Тело: { tactic?, subs?: [{outId, inId}], ready: boolean }.
// Приказы видит только сервер: соперник узнаёт о заменах во втором тайме. Последний готовый запускает второй тайм.
import { submitLiveOrders } from "@/lib/roomLive";
import { ApiError, handle, readJson, requireUser, loadRoom, requireMember } from "@/lib/roomServer";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    const me = await requireMember(room.id, userId);
    if (room.status !== "playing") throw new ApiError(409, "room_not_playing");
    const body = await readJson(req);
    const r = await submitLiveOrders(room, me, { tactic: typeof body.tactic === "string" ? body.tactic : undefined, subs: body.subs, ready: !!body.ready });
    if (!r.ok) throw new ApiError(r.status, r.error);
    return Response.json({ ok: true, finished: r.finished });
  });
}
