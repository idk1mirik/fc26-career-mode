// Рынок в комнате: гонки за одного игрока, атомарность бюджета, сделки между людьми.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import { applyClubEarning, chargeClub } from "@/lib/finance";
import { loadAllPlayers } from "@/lib/players";
import * as buy from "../../app/api/transfers/buy/route.ts";
import * as respond from "../../app/api/transfers/offers/respond/route.ts";
import * as complete from "../../app/api/transfers/offers/complete/route.ts";
import leagues from "@/data/leagues.json";

const LEAGUE = leagues.find(l => l.name === "Premier League");
const A = "Everton", B = "Arsenal", AI = "Chelsea";
const post = (route, user, body) => route.POST(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", ...(user ? { authorization: `Bearer user:${user}` } : {}) }, body: JSON.stringify(body) }));
const budgetOf = club => db.get("standings").find(r => String(r.club_id).toLowerCase() === club.toLowerCase()).budget;
const setBudget = (club, v) => { db.get("standings").find(r => String(r.club_id).toLowerCase() === club.toLowerCase()).budget = v; };
const ownerOf = playerId => db.get("squad_overrides").find(r => String(r.player_id) === String(playerId))?.club_id ?? null;

async function room({ multi = true } = {}) {
  await bootRoutes(); resetDb(); clearActorCache();
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: LEAGUE.id, clubId: A, ...(multi ? { roomCode: "ABC234", isMulti: true } : {}) }) })).json();
  if (multi) {
    db.set("rooms", [{ id: "room1", code: "ABC234", host_user_id: "u1", league_id: LEAGUE.id, max_players: 20, status: "playing", season_id: seasonId, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false }]);
    db.set("room_members", [
      { id: "m1", room_id: "room1", user_id: "u1", nick: "Один", club_id: A, ready: true, tick_ready: false },
      { id: "m2", room_id: "room1", user_id: "u2", nick: "Два", club_id: B, ready: true, tick_ready: false },
    ]);
  }
  setBudget(A, 900_000_000); setBudget(B, 900_000_000);
  return seasonId;
}
const aiPlayer = async () => (await loadAllPlayers()).filter(p => p.team === AI && p.market_value > 1_000_000).sort((a, b) => b.market_value - a.market_value)[0];

test("бюджет: параллельные платежи и поступления не теряются", { timeout: 120000 }, async () => {
  const seasonId = await room({ multi: false });
  setBudget(A, 1_000_000);
  await Promise.all([
    ...Array.from({ length: 25 }, () => applyClubEarning(seasonId, A, 1000, "test")),
    ...Array.from({ length: 10 }, () => chargeClub(seasonId, A, 100)),
  ]);
  assert.equal(budgetOf(A), 1_000_000 + 25_000 - 1_000, "часть платежей потерялась");
  // нельзя уйти в минус, даже при гонке
  setBudget(A, 500);
  const results = await Promise.all(Array.from({ length: 8 }, () => chargeClub(seasonId, A, 100)));
  assert.equal(results.filter(Boolean).length, 5);
  assert.equal(budgetOf(A), 0);
});

test("два человека покупают одного игрока: один получает его, второй — деньги назад", { timeout: 120000 }, async () => {
  const seasonId = await room();
  const p = await aiPlayer();
  const before = { a: budgetOf(A), b: budgetOf(B), ai: budgetOf(AI) };
  const [r1, r2] = await Promise.all([
    post(buy, "u1", { seasonId, buyerClubId: A, playerId: p.id, terms: {} }),
    post(buy, "u2", { seasonId, buyerClubId: B, playerId: p.id, terms: {} }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409], `ожидали один успех и один отказ, получили ${statuses}`);
  const winner = r1.status === 200 ? A : B, loser = winner === A ? B : A;
  assert.equal(String(ownerOf(p.id)).toLowerCase(), winner.toLowerCase());
  const loserRes = r1.status === 200 ? r2 : r1;
  assert.equal((await loserRes.json()).code, "player_already_moved");
  assert.equal(budgetOf(loser), loser === A ? before.a : before.b, "проигравшему не вернули деньги");
  assert.equal(budgetOf(winner), (winner === A ? before.a : before.b) - p.market_value, "победитель заплатил не один раз");
  assert.equal(budgetOf(AI), before.ai + p.market_value, "продавец получил деньги не один раз");
});

test("игрока менеджера-человека нельзя купить по прайсу: покупка становится предложением, деньги и владелец не меняются", { timeout: 120000 }, async () => {
  const seasonId = await room();
  const target = (await loadAllPlayers()).filter(p => p.team === B && p.market_value > 1_000_000)[0];
  const before = { a: budgetOf(A), b: budgetOf(B) };
  const r = await post(buy, "u1", { seasonId, buyerClubId: A, playerId: target.id, terms: { years: 3 } });
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.pendingOffer, true);
  assert.equal(out.ownerClub, B);
  assert.equal(budgetOf(A), before.a); assert.equal(budgetOf(B), before.b);
  assert.equal(ownerOf(target.id), null, "владелец сменился без согласия");

  const offer = db.get("transfer_offers").find(o => o.id === out.offerId);
  assert.deepEqual([offer.from_club, offer.to_club, offer.status, offer.source], [A, B, "pending", "human"]);
  assert.ok(db.get("notifications").some(n => n.club_id === B && n.type === "transfer_offer"), "владелец не получил уведомление");

  // повторная покупка не плодит дубликаты
  const again = await (await post(buy, "u1", { seasonId, buyerClubId: A, playerId: target.id, terms: {} })).json();
  assert.equal(again.offerId, out.offerId);
  assert.equal(db.get("transfer_offers").length, 1);

  // чужой клуб не может ответить на оферту; владелец может
  const stolen = await post(respond, "u1", { seasonId, offerId: out.offerId, action: "agree" });
  assert.equal(stolen.status, 403);
  const ok = await post(respond, "u2", { seasonId, offerId: out.offerId, action: "agree" });
  assert.equal(ok.status, 200, JSON.stringify(await ok.clone().json()));
});

test("сделка между людьми доводится до конца: игрок, деньги, статус оферты", { timeout: 200000 }, async () => {
  // Игрок вправе отказаться от перехода (это решает существующая логика), поэтому пробуем нескольких: хотя бы одна сделка должна завершиться
  const refused = [];
  for (let k = 0; k < 6; k++) {
    const seasonId = await room();
    const target = (await loadAllPlayers()).filter(p => p.team === B && p.market_value > 1_000_000)[k];
    const { offerId } = await (await post(buy, "u1", { seasonId, buyerClubId: A, playerId: target.id, terms: { years: 3 } })).json();
    const agreed = await post(respond, "u2", { seasonId, offerId, action: "agree" });
    assert.equal(agreed.status, 200);
    const before = { a: budgetOf(A), b: budgetOf(B) };
    const res = await (await post(complete, "u2", { seasonId, offerId, wageBoost: 0.3 })).json();
    if (!res.ok) { refused.push(res.reason); assert.equal(ownerOf(target.id), null, "игрок ушёл, хотя сделка сорвалась"); continue; }
    assert.equal(String(ownerOf(target.id)).toLowerCase(), A.toLowerCase());
    assert.equal(budgetOf(A), before.a - res.fee);
    assert.equal(budgetOf(B), before.b + res.fee);
    assert.equal(db.get("transfer_offers").find(o => o.id === offerId).status, "completed");
    return;
  }
  assert.fail(`ни одна из 6 сделок не завершилась: ${refused.join(", ")}`);
});

test("одиночная игра: покупка у любого клуба работает как раньше", { timeout: 120000 }, async () => {
  const seasonId = await room({ multi: false });
  const p = await aiPlayer();
  const r = await post(buy, null, { seasonId, buyerClubId: A, playerId: p.id, terms: {} });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.equal(String(ownerOf(p.id)).toLowerCase(), A.toLowerCase());
});
