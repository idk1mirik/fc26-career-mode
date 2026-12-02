// POST /api/rooms/[code]/settings — настройки комнаты (хост, пока комната в лобби). Тело: { liveSeconds }.
// liveSeconds — длительность перерыва в живых матчах; 0 — живые матчи выключены, ходы считаются сразу.
import { getAdmin } from "@/lib/supabaseAdmin";
import { ApiError, handle, readJson, requireUser, loadRoom, requireHost, requireLobby } from "@/lib/roomServer";

const ALLOWED = [0, 30, 45, 60, 90, 120];

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    requireHost(room, userId);
    requireLobby(room);
    const liveSeconds = Number((await readJson(req)).liveSeconds);
    if (!ALLOWED.includes(liveSeconds)) throw new ApiError(400, "bad_setting");
    const { error } = await getAdmin().from("rooms").update({ live_seconds: liveSeconds }).eq("id", room.id);
    if (error) throw error;
    return Response.json({ ok: true });
  });
}
