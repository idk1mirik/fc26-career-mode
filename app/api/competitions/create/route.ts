// app/api/competitions/create/route.ts
import { createSeasonCompetitions } from "@/lib/createCompetitions";

import { blockRoomSeason } from "@/lib/roomGuard";
export async function POST(req: Request) {
  const { seasonId, leagueName } = await req.json();
  const roomBlocked = await blockRoomSeason(seasonId, req);   // служебная операция: в сезоне комнаты только сервер
  if (roomBlocked) return roomBlocked;
  if (!seasonId || !leagueName) return Response.json({ error: "seasonId and leagueName required" }, { status: 400 });
  const created = await createSeasonCompetitions(seasonId, leagueName);
  return Response.json({ created });
}
