// POST /api/rooms/[code]/settings — настройки комнаты (хост, пока комната в лобби).
// Тело: { live?: boolean, randomClubs?: boolean }
//   live — живые матчи менеджеров (перерыв с заменами). Выкл — ходы считаются сразу.
//   randomClubs — каждому вошедшему игроку достаётся случайный свободный клуб лиги.
//   public — открытая комната: видна в списке на странице мультиплеера (можно менять и в идущей игре).
import { getAdmin } from "@/lib/supabaseAdmin";
import { ApiError, handle, readJson, requireUser, loadRoom, requireHost, requireLobby } from "@/lib/roomServer";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    requireHost(room, userId);
    const body = await readJson(req);
    const patch: Record<string, unknown> = {};
    if (typeof body.public === "boolean") patch.is_public = body.public;                // открытая комната — в любой момент
    if (("live" in body || "liveSeconds" in body || "randomClubs" in body)) requireLobby(room);   // остальное — только в лобби
    // live_seconds остаётся в БД как признак «живые матчи вкл/выкл»: таймеров больше нет, число секунд ни на что не влияет
    if (typeof body.live === "boolean") patch.live_seconds = body.live ? 45 : 0;
    else if (body.liveSeconds !== undefined) patch.live_seconds = Number(body.liveSeconds) > 0 ? 45 : 0;
    if (typeof body.randomClubs === "boolean") patch.random_clubs = body.randomClubs;
    if (!Object.keys(patch).length) throw new ApiError(400, "bad_setting");
    const { error } = await getAdmin().from("rooms").update(patch).eq("id", room.id);
    if (error) throw error;
    return Response.json({ ok: true });
  });
}
