// lib/roomTick.ts — общий ход комнаты: сервер играет ОДНО следующее событие календаря
// (тур лиги ИЛИ раунды кубков на одну дату — та же хронология, что в lib/simClient.ts → runTimeline)
// сразу для всех человеческих клубов комнаты, с их сохранёнными составами и тактиками.
import { getAdmin } from "@/lib/supabaseAdmin";
import { simulateMatchday } from "@/lib/simulateMatchday";
import { POST as cupAdvance } from "@/app/api/cup/advance/route";
import { internalTickHeaders } from "@/lib/roomGuard";
import { planNextEvent, planAfter, loadRoomHumans, type NextEvent, type TickResult } from "@/lib/roomPlan";
import { startLiveEvent } from "@/lib/roomLive";
import { encodeEvent } from "@/lib/roomRules";
import type { RoomRow } from "@/lib/roomServer";

export { planNextEvent, loadRoomHumans };
export type { NextEvent, TickResult };

/** Играет следующее событие для всех. Безопасно вызывать одновременно с нескольких клиентов: ход играется один раз. */
export async function runRoomTick(room: RoomRow): Promise<TickResult> {
  if (!room.season_id) return { ok: false, reason: "error", message: "no_season" };
  const db = getAdmin();
  const { data: claimed, error: cErr } = await db.rpc("claim_room_tick", { p_room: room.id });
  if (cErr) return { ok: false, reason: "error", message: cErr.message };
  if (!claimed) return { ok: false, reason: "busy" };

  try {
    const plan = await planNextEvent(room.season_id);
    let kind: "league" | "cup" | "none" = "none";
    if (plan) {
      const humans = await loadRoomHumans(room);
      // Матчи людей идут вживую: первый тайм → перерыв → второй тайм (lib/roomLive.ts). Захват хода остаётся за комнатой до конца перерыва.
      if ((room.live_seconds ?? 0) > 0 && (await startLiveEvent(room, plan, humans))) {
        return { ok: true, kind: "live", finished: false };
      }
      if (plan.kind === "league") {
        kind = "league";
        const r = await simulateMatchday(room.season_id, { humans });
        if (r.error) throw new Error(r.error);
      } else {
        kind = "cup";
        let played = 0; let lastErr = "";
        for (const competitionId of plan.competitionIds) {
          const res = await cupAdvance(new Request("http://internal/api/cup/advance", {
            method: "POST", headers: { "content-type": "application/json", ...internalTickHeaders() },
            body: JSON.stringify({ competitionId, humans }),
          }));
          if (res.ok) played++; else lastErr = (await res.json().catch(() => ({})))?.error ?? "cup_failed";
        }
        if (!played) throw new Error(lastErr || "cup_failed");
      }
    }
    const { finished, involved } = await planAfter(room);
    await db.rpc("finish_room_tick", { p_room: room.id, p_finished: finished, p_seconds: room.tick_seconds ?? 120 });
    await db.from("rooms").update({ next_involved: involved }).eq("id", room.id);
    await db.from("room_messages").insert({ room_id: room.id, kind: "system", body: encodeEvent({ e: "round", n: (room.tick_no ?? 0) + 1 }) });   // «Ход N сыгран» в чат комнаты
    return { ok: true, kind, finished };
  } catch (e: any) {
    await db.rpc("release_room_tick", { p_room: room.id });
    console.error("[roomTick]", e);
    return { ok: false, reason: "error", message: e?.message ?? "tick_failed" };
  }
}
