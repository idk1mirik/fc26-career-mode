// Бюджет через SQL-функцию adjust_club_budget (sql/007): то же поведение, что у условных обновлений.
import test from "node:test";
import assert from "node:assert/strict";
process.env.FAKE_BUDGET_RPC = "1";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { applyClubEarning, chargeClub, refundClub } from "@/lib/finance";
import leagues from "@/data/leagues.json";

test("бюджет через adjust_club_budget: поступления, платежи, граница ноль, возврат", { timeout: 60000 }, async () => {
  await bootRoutes(); resetDb();
  const L = leagues.find(l => l.name === "Premier League");
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: L.id, clubId: "Everton" }) })).json();
  const row = () => db.get("standings").find(r => r.club_id.toLowerCase() === "everton");
  row().budget = 1000;
  await Promise.all([...Array.from({ length: 10 }, () => applyClubEarning(seasonId, "Everton", 100, "t")), ...Array.from({ length: 4 }, () => chargeClub(seasonId, "Everton", 50))]);
  assert.equal(row().budget, 1000 + 1000 - 200);
  row().budget = 100;
  const r = await Promise.all(Array.from({ length: 4 }, () => chargeClub(seasonId, "Everton", 30)));
  assert.equal(r.filter(Boolean).length, 3);
  assert.equal(row().budget, 10);
  await refundClub(seasonId, "Everton", 90);
  assert.equal(row().budget, 100);
  assert.equal(await chargeClub(seasonId, "Нет такого", 1), false);
});
