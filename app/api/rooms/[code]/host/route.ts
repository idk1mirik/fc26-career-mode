// POST /api/rooms/[code]/host — хост передаёт роль другому игроку. Тело: { memberId }. В лобби и в идущей игре.
import { getAdmin } from "@/lib/supabaseAdmin";
import { ApiError, handle, readJson, requireUser, loadRoom, loadMembers, requireHost, systemMessage } from "@/lib/roomServer";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    requireHost(room, userId);
    if (room.status !== "lobby" && room.status !== "playing") throw new ApiError(409, "room_started");
    const memberId = String((await readJson(req)).memberId ?? "");
    const target = (await loadMembers(room.id)).find(m => m.id === memberId);
    if (!target) throw new ApiError(404, "member_not_found");
    if (target.user_id === userId) throw new ApiError(400, "cant_kick_self");
    const { error } = await getAdmin().from("rooms").update({ host_user_id: target.user_id }).eq("id", room.id);
    if (error) throw error;
    await systemMessage(room.id, { e: "host", n: target.nick });
    return Response.json({ ok: true });
  });
}
