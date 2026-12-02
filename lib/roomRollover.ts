// lib/roomRollover.ts — переход комнаты на новый сезон.
// Правило: каждый игрок продолжает в своей лиге (повышение и понижение действуют). Игроки, оказавшиеся в одной лиге,
// продолжают вместе в новой комнате, хостом становится тот, кто был выше в таблице. Игрок один в своей лиге — комната на одного.
import { getAdmin } from "@/lib/supabaseAdmin";
import { supabase } from "@/lib/supabase";
import leagues from "@/data/leagues.json";
import { computePromotionRelegation, type PromotionRelegationResult } from "@/lib/promotionRelegation";
import { createNextSeason } from "@/lib/seasonRollover";
import { generateRoomCode, encodeEvent } from "@/lib/roomRules";
import { loadMembers, type RoomRow, type MemberRow } from "@/lib/roomServer";

export type RollResult =
  | { ok: true; rooms: { code: string; leagueName: string; clubs: string[]; host: string }[] }
  | { ok: false; reason: "busy" | "not_finished" | "error"; message?: string };

type Outcome = "up" | "down" | "stay";

const sortOrder = (rows: any[]) => [...rows]
  .sort((a, b) => (b.points - a.points) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf))
  .map(r => r.club_id as string);

export async function rollRoomToNextSeason(room: RoomRow): Promise<RollResult> {
  if (!room.season_id) return { ok: false, reason: "error", message: "no_season" };
  const db = getAdmin();

  // Захват: переходить может только завершённая комната, и только один вызов
  const { data: claimed } = await db.from("rooms")
    .update({ tick_state: "running", tick_started_at: new Date().toISOString() })
    .eq("id", room.id).eq("status", "playing").eq("season_finished", true).eq("tick_state", "idle").select("id");
  if (!claimed?.length) return { ok: false, reason: room.season_finished ? "busy" : "not_finished" };

  const release = () => db.from("rooms").update({ tick_state: "idle" }).eq("id", room.id);
  try {
    const members = await loadMembers(room.id);
    const pending = members.filter((m: MemberRow) => m.club_id && !m.next_room_code);   // уже переехавшие при прошлой попытке пропускаются
    const allHumanClubs = members.map(m => m.club_id as string).filter(Boolean);

    const { data: oldSeason } = await supabase.from("seasons").select("*").eq("id", room.season_id).single();
    if (!oldSeason) throw new Error("old_season_missing");
    const { data: standings } = await supabase.from("standings").select("*").eq("season_id", room.season_id);
    const finalOrder = sortOrder(standings ?? []);
    const rank = (club: string) => { const i = finalOrder.findIndex(c => c.toLowerCase() === club.toLowerCase()); return i < 0 ? 999 : i; };

    // ── Кто куда: классификация по реальной итоговой таблице, расчёт нового состава лиги — один раз на исход ──
    const results = new Map<Outcome, PromotionRelegationResult | null>();
    const outcomeOf = new Map<string, Outcome>();
    let first: PromotionRelegationResult | null = null;
    if (pending.length && finalOrder.length) {
      first = await computePromotionRelegation(oldSeason.league_name, pending[0].club_id!, finalOrder);
    }
    for (const m of pending) {
      const club = m.club_id!;
      const o: Outcome = !first ? "stay"
        : first.promotedFromUser.some(c => c.toLowerCase() === club.toLowerCase()) ? "up"
        : first.relegatedFromUser.some(c => c.toLowerCase() === club.toLowerCase()) ? "down" : "stay";
      outcomeOf.set(m.id, o);
    }
    if (first) results.set(outcomeOf.get(pending[0].id)!, first);
    for (const o of new Set(outcomeOf.values())) {
      if (results.has(o)) continue;
      const rep = pending.find(m => outcomeOf.get(m.id) === o)!;
      results.set(o, await computePromotionRelegation(oldSeason.league_name, rep.club_id!, finalOrder));
    }

    // ── Группы: каждый исход — своя новая комната; хост — выше в таблице ──
    const groups = [...new Set(outcomeOf.values())].map(o => {
      const ms = pending.filter(m => outcomeOf.get(m.id) === o).sort((a, b) => rank(a.club_id!) - rank(b.club_id!));
      return { outcome: o, members: ms, promotion: results.get(o) ?? null };
    }).sort((a, b) => rank(a.members[0].club_id!) - rank(b.members[0].club_id!));

    const created: { code: string; leagueName: string; clubs: string[]; host: string }[] = [];
    let progressDone = members.some(m => !!m.next_room_code);       // развитие игроков уже считалось при прошлой попытке
    for (const g of groups) {
      const hostMember = g.members[0];
      const humanClubs = g.members.map(m => m.club_id!);

      // Код новой комнаты резервируем сразу — он записывается в сезон
      let code = "";
      for (let i = 0; i < 6 && !code; i++) {
        const c = generateRoomCode();
        const { data: taken } = await db.from("rooms").select("id").eq("code", c).maybeSingle();
        if (!taken) code = c;
      }
      if (!code) throw new Error("no_room_code");

      const res = await createNextSeason(room.season_id, {
        humanClubs, hostClub: hostMember.club_id!, allHumanClubs, progress: !progressDone, roomCode: code, promotion: g.promotion,
      });
      const out = await res.json();
      if (!res.ok || !out.seasonId) throw new Error(out?.error ?? "next_season_failed");
      progressDone = true;

      const { data: ns } = await supabase.from("seasons").select("league_id, league_name").eq("id", out.seasonId).single();
      const lg = (leagues as any[]).find(l => l.name === ns?.league_name);
      const { data: newRoom, error: rErr } = await db.from("rooms").insert({
        code, host_user_id: hostMember.user_id, league_id: ns?.league_id ?? lg?.id ?? room.league_id,
        max_players: Math.max(lg?.clubs?.length ?? 30, g.members.length), status: "playing", season_id: out.seasonId,
        previous_room_id: room.id, tick_seconds: room.tick_seconds ?? 120,
        tick_deadline: new Date(Date.now() + (room.tick_seconds ?? 120) * 1000).toISOString(),
      }).select("id").single();
      if (rErr || !newRoom) throw rErr ?? new Error("room_insert_failed");

      const { error: mErr } = await db.from("room_members").insert(g.members.map(m => ({
        room_id: newRoom.id, user_id: m.user_id, nick: m.nick, club_id: m.club_id, ready: true,
      })));
      if (mErr) throw mErr;
      await db.from("room_messages").insert({ room_id: newRoom.id, kind: "system", body: encodeEvent({ e: "start" }) });
      await db.from("room_members").update({ next_room_code: code }).in("id", g.members.map(m => m.id));
      created.push({ code, leagueName: ns?.league_name ?? "", clubs: humanClubs, host: hostMember.nick });
    }

    await db.from("rooms").update({ status: "rolled", tick_state: "idle" }).eq("id", room.id);
    return { ok: true, rooms: created };
  } catch (e: any) {
    console.error("[roomRollover]", e);
    await release();      // повторный вызов доделает оставшиеся группы
    return { ok: false, reason: "error", message: e?.message ?? "rollover_failed" };
  }
}
