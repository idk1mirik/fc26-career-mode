// Охранники клуба (lib/actor.ts) на настоящих маршрутах: в сезоне комнаты клуб определяет токен игрока.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import * as notifications from "../../app/api/notifications/route.ts";
import * as academy from "../../app/api/academy/route.ts";
import * as sell from "../../app/api/transfers/sell/route.ts";
import * as respond from "../../app/api/transfers/offers/respond/route.ts";
import * as negotiate from "../../app/api/contracts/negotiate/route.ts";
import * as promote from "../../app/api/academy/promote/route.ts";
import * as tick from "../../app/api/contracts/tick/route.ts";
import leagues from "@/data/leagues.json";

const LEAGUE = leagues.find(l => l.name === "Premier League");
const A = "Everton", B = "Arsenal";
const auth = u => (u ? { authorization: `Bearer user:${u}` } : {});
const get = (route, user, query, extra = {}) => route.GET(new Request(`http://x/api?${new URLSearchParams(query)}`, { headers: { ...auth(user), ...extra } }));
const post = (route, user, body) => route.POST(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", ...auth(user) }, body: JSON.stringify(body) }));
const err = async r => (await r.json()).error;

async function roomSeason() {
  await bootRoutes(); resetDb(); clearActorCache();
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: LEAGUE.id, clubId: A, roomCode: "ABC234", isMulti: true }) })).json();
  db.set("rooms", [{ id: "room1", code: "ABC234", host_user_id: "u1", league_id: LEAGUE.id, max_players: 20, status: "playing", season_id: seasonId, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false }]);
  db.set("room_members", [
    { id: "m1", room_id: "room1", user_id: "u1", nick: "Один", club_id: A, ready: true, tick_ready: false },
    { id: "m2", room_id: "room1", user_id: "u2", nick: "Два", club_id: B, ready: true, tick_ready: false },
  ]);
  return seasonId;
}

test("чтение личных данных: только своего клуба, нужен токен участника", { timeout: 120000 }, async () => {
  const seasonId = await roomSeason();
  const q = clubId => ({ seasonId, ...(clubId ? { clubId } : {}) });

  assert.equal((await get(notifications, "u1", q(A))).status, 200);
  const other = await get(notifications, "u1", q(B));
  assert.equal(other.status, 403);
  assert.equal(await err(other), "not_your_club");
  assert.equal((await get(notifications, "u1", q(A.toLowerCase()))).status, 200, "регистр клуба не должен мешать");
  const noToken = await get(notifications, null, q(A));
  assert.equal(noToken.status, 401);
  const stranger = await get(notifications, "u9", q(A));
  assert.equal(stranger.status, 403);
  assert.equal(await err(stranger), "not_member");
  const noClub = await get(notifications, "u1", q(null));
  assert.equal(noClub.status, 403);
  assert.equal(await err(noClub), "club_required");

  assert.equal((await get(academy, "u2", q(A))).status, 403, "чужая академия");
  assert.equal((await get(notifications, "u1", q(B), { "x-room-tick": "test-secret" })).status, 200, "внутренний вызов сервера пропускается");
});

test("действия: продажа, ответ на оферту, переговоры и академия — только от имени своего клуба", { timeout: 120000 }, async () => {
  const seasonId = await roomSeason();

  const s = await post(sell, "u1", { seasonId, sellerClubId: B, playerId: "x" });
  assert.equal(s.status, 403); assert.equal(await err(s), "not_your_club");

  db.set("transfer_offers", [{ id: "o1", season_id: seasonId, to_club: B, from_club: "Chelsea", player_id: "p", status: "pending", fee: 1 }]);
  const r1 = await post(respond, "u1", { seasonId, offerId: "o1", action: "reject" });
  assert.equal(r1.status, 403); assert.equal(await err(r1), "not_your_club");
  const r2 = await post(respond, "u2", { seasonId, offerId: "o1", action: "reject" });
  assert.ok(r2.status !== 401 && r2.status !== 403, `владелец оферты не должен получать отказ охранника: ${r2.status}`);

  const contract = db.get("contracts").find(c => String(c.club_id).toLowerCase() === B.toLowerCase());
  assert.ok(contract, "нет контракта Арсенала для проверки");
  const n = await post(negotiate, "u1", { contractId: contract.id, clubOffer: { wage: 1, years: 1 }, player: { overall: 80, age: 25 } });
  assert.equal(n.status, 403); assert.equal(await err(n), "not_your_club");
  const nOk = await post(negotiate, "u2", { contractId: contract.id, clubOffer: { wage: 1, years: 1 }, player: { overall: 80, age: 25 } });
  assert.ok(nOk.status !== 401 && nOk.status !== 403);

  db.set("youth_prospects", [{ id: "yp1", season_id: seasonId, club_id: B, status: "available", overall: 60, age: 17 }]);
  const pr = await post(promote, "u1", { prospectId: "yp1" });
  assert.equal(pr.status, 403); assert.equal(await err(pr), "not_your_club");
  assert.equal(db.get("youth_prospects")[0].status, "available", "проспект чужого клуба изменился");
});

test("служебные операции над сезоном комнаты закрыты для всех клиентов", { timeout: 120000 }, async () => {
  const seasonId = await roomSeason();
  for (const user of [null, "u1", "u2"]) {
    const r = await post(tick, user, { mode: "wages", seasonId, clubIds: [A, B] });
    assert.equal(r.status, 403);
    assert.equal(await err(r), "room_season");
  }
});

test("одиночный сезон ничего не требует: ни токена, ни членства", { timeout: 120000 }, async () => {
  await bootRoutes(); resetDb(); clearActorCache();
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: LEAGUE.id, clubId: A }) })).json();
  assert.equal((await get(notifications, null, { seasonId, clubId: A })).status, 200);
  assert.equal((await get(notifications, null, { seasonId, clubId: B })).status, 200);
  const s = await post(sell, null, { seasonId, sellerClubId: A, playerId: "x" });
  assert.ok(s.status !== 401 && s.status !== 403);
  const t = await post(tick, null, { mode: "wages", seasonId, clubIds: [A] });
  assert.equal(t.status, 200);
});
