// app/api/season/new/route.ts
// Создаёт новый сезон для той же карьеры (тот же клуб), на основе результатов прошлого.
// Вся логика — в lib/seasonRollover.ts (её же использует переход комнаты на новый сезон).
import { blockRoomSeason } from "@/lib/roomGuard";
import { createNextSeason } from "@/lib/seasonRollover";

// Новый сезон пересчитывает прогресс всех игроков — даём функции больше времени
export const maxDuration = 60;

export async function POST(req: Request) {
  const { oldSeasonId } = await req.json();
  if (!oldSeasonId) return Response.json({ error: "oldSeasonId required" }, { status: 400 });
  const blocked = await blockRoomSeason(oldSeasonId, req); // сезон комнаты переходит на новый сезон только через комнату (/api/rooms/[code]/next-season)
  if (blocked) return blocked;
  return createNextSeason(oldSeasonId);
}
