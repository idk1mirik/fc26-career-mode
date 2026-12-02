// app/api/academy/release/route.ts
// POST /api/academy/release
// body: { prospectId }
import { releaseProspect } from "@/lib/academy";

import { guardClub } from "@/lib/actor";
import { supabase } from "@/lib/supabase";
export async function POST(req: Request) {
  const { prospectId } = await req.json();
  if (!prospectId) return Response.json({ error: "prospectId is required" }, { status: 400 });
  // Сезон комнаты: клуб берём из самой строки проспекта, клиенту не верим
  const { data: prospectRow } = await supabase.from("youth_prospects").select("season_id, club_id").eq("id", prospectId).maybeSingle();
  const roomDenied = await guardClub(req, prospectRow?.season_id, prospectRow?.club_id);
  if (roomDenied) return roomDenied;

  try {
    await releaseProspect(prospectId);
    return Response.json({ ok: true });
  } catch (e: any) {
    return Response.json({ error: e.message ?? "Release failed" }, { status: 500 });
  }
}
