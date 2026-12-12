// GET /api/head-to-head?seasonId=&clubId=&opponent= — история личных встреч клуба с соперником за всю карьеру.
import { guardClub } from "@/lib/actor";
import { loadH2H } from "@/lib/headToHead";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const seasonId = searchParams.get("seasonId");
  const clubId = searchParams.get("clubId");
  const opponent = searchParams.get("opponent");
  if (!seasonId || !clubId || !opponent) return Response.json({ error: "seasonId, clubId and opponent required" }, { status: 400 });
  const roomDenied = await guardClub(req, seasonId, clubId);
  if (roomDenied) return roomDenied;
  return Response.json(await loadH2H(seasonId, clubId, opponent));
}
