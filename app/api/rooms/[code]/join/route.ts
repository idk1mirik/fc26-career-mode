// POST /api/rooms/[code]/join — войти в комнату. Тело: { nick }. Повторный вход участника безопасен.
import { getAdmin } from "@/lib/supabaseAdmin";
import { validateNick } from "@/lib/roomRules";
import { ApiError, handle, readJson, requireUser, loadRoom, mapDbError, systemMessage, assignRandomClub } from "@/lib/roomServer";
import { planAfter } from "@/lib/roomPlan";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const userId = await requireUser(req);
    const room = await loadRoom(code);
    const db = getAdmin();

    const { data: existing } = await db.from("room_members").select("id").eq("room_id", room.id).eq("user_id", userId).maybeSingle();
    if (existing) return Response.json({ ok: true, rejoined: true });

    // Войти можно в лобби и в уже идущую игру (в любой момент сезона); не получится только в момент запуска и после перехода на новый сезон
    if (room.status !== "lobby" && room.status !== "playing") throw new ApiError(409, "room_started");
    const body = await readJson(req);
    const v = validateNick(body.nick);
    if (!v.ok) throw new ApiError(400, `nick_${v.reason}`);

    // Вместимость проверяет триггер в БД (атомарно) — здесь только перевод ошибок.
    const { data: created, error } = await db.from("room_members").insert({ room_id: room.id, user_id: userId, nick: v.nick }).select("id").single();
    if (error || !created) {
      const mapped = mapDbError(error);
      if (mapped?.code === "already_member") return Response.json({ ok: true, rejoined: true });
      throw mapped ?? error;
    }
    // Игра уже идёт — клуб назначается сразу и случайно из свободных; в лобби — только если хост включил «случайные клубы»
    if (room.status === "playing" || (room.random_clubs && room.league_id)) {
      const club = await assignRandomClub(room, created.id);
      if (!club && room.status === "playing") {                 // свободных клубов нет — войти нельзя
        await db.from("room_members").delete().eq("id", created.id);
        throw new ApiError(409, "room_full");
      }
    }
    await systemMessage(room.id, { e: "join", n: v.nick });
    if (room.status === "playing" && room.season_id && !room.season_finished) {
      // Новый менеджер появился посреди сезона: пересчитываем, кто играет в ближайшем событии
      try { const { involved } = await planAfter(room); await db.from("rooms").update({ next_involved: involved }).eq("id", room.id); } catch { /* не критично: уточнится после хода */ }
    }
    return Response.json({ ok: true });
  });
}
