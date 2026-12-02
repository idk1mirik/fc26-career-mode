// lib/actor.ts — «кто делает запрос» для сезонов комнат (фаза 3).
// Одиночный сезон: как раньше, клуб берётся из запроса и не проверяется.
// Сезон комнаты: нужен токен игрока (анонимная сессия), он должен состоять в комнате этого сезона,
// а клуб в запросе обязан совпадать с клубом игрока. Чужой клуб — 403, без токена — 401.
// Внутренние вызовы сервера (общий ход) подписаны секретом и пропускаются.
import { supabase } from "@/lib/supabase";
import { getAdmin } from "@/lib/supabaseAdmin";
import { isInternalTick } from "@/lib/roomGuard";

export interface Actor { userId: string; roomId: string; memberId: string; clubId: string; isHost: boolean }
export type ActorResult = { room: false } | { room: true; actor?: Actor } | { denied: Response };

const deny = (status: number, error: string) => Response.json({ error }, { status });

// is_multi задаётся при создании сезона и не меняется — кэшируем навсегда (ограниченно по размеру)
const roomSeasonCache = new Map<string, boolean>();
export function clearActorCache() { roomSeasonCache.clear(); tokenCache.clear(); }

export async function isRoomSeason(seasonId: string): Promise<boolean> {
  const hit = roomSeasonCache.get(seasonId);
  if (hit !== undefined) return hit;
  const { data } = await supabase.from("seasons").select("is_multi").eq("id", seasonId).maybeSingle();
  const v = !!data?.is_multi;
  if (data) { if (roomSeasonCache.size > 1000) roomSeasonCache.clear(); roomSeasonCache.set(seasonId, v); }
  return v;
}

// Проверка токена — запрос к Supabase Auth; на пару секунд кэшируем
const tokenCache = new Map<string, { userId: string; exp: number }>();
async function userFromRequest(req: Request): Promise<string | null> {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return null;
  const hit = tokenCache.get(token);
  if (hit && hit.exp > Date.now()) return hit.userId;
  const { data, error } = await getAdmin().auth.getUser(token);
  if (error || !data.user) return null;
  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(token, { userId: data.user.id, exp: Date.now() + 30_000 });
  return data.user.id;
}

export async function resolveActor(req: Request, seasonId: string | null | undefined): Promise<ActorResult> {
  if (!seasonId) return { room: false };
  if (!(await isRoomSeason(seasonId))) return { room: false };
  if (isInternalTick(req)) return { room: true };

  const userId = await userFromRequest(req);
  if (!userId) return { denied: deny(401, "unauthorized") };
  const db = getAdmin();
  const { data: room } = await db.from("rooms").select("id, host_user_id").eq("season_id", seasonId).maybeSingle();
  if (!room) return { denied: deny(403, "not_member") };
  const { data: m } = await db.from("room_members").select("id, club_id").eq("room_id", room.id).eq("user_id", userId).maybeSingle();
  if (!m) return { denied: deny(403, "not_member") };
  return { room: true, actor: { userId, roomId: room.id, memberId: m.id, clubId: m.club_id ?? "", isHost: room.host_user_id === userId } };
}

/**
 * Проверка «этот запрос делает владелец клуба». Возвращает Response (отказ) или null (можно продолжать).
 * clubId не передан: в сезоне комнаты это отказ, если не указано optional (публичные списки с необязательным клубом).
 */
export async function guardClub(req: Request, seasonId: string | null | undefined, clubId: string | null | undefined, opts: { optional?: boolean } = {}): Promise<Response | null> {
  const r = await resolveActor(req, seasonId);
  if ("denied" in r) return r.denied;
  if (!r.room || !r.actor) return null;
  if (!clubId) return opts.optional ? null : deny(403, "club_required");
  if (r.actor.clubId.toLowerCase() !== String(clubId).toLowerCase()) return deny(403, "not_your_club");
  return null;
}

/** Достаточно быть участником комнаты (публичные для комнаты, но не для посторонних данные). */
export async function guardMember(req: Request, seasonId: string | null | undefined): Promise<Response | null> {
  const r = await resolveActor(req, seasonId);
  return "denied" in r ? r.denied : null;
}

/** Клубы, которыми управляют люди в сезоне комнаты (в нижнем регистре). В одиночном сезоне — пустое множество. */
export async function humanClubsOf(seasonId: string): Promise<Set<string>> {
  if (!(await isRoomSeason(seasonId))) return new Set();
  const db = getAdmin();
  const { data: room } = await db.from("rooms").select("id").eq("season_id", seasonId).maybeSingle();
  if (!room) return new Set();
  const { data: members } = await db.from("room_members").select("club_id").eq("room_id", room.id);
  return new Set((members ?? []).map((m: any) => String(m.club_id ?? "").toLowerCase()).filter(Boolean));
}
