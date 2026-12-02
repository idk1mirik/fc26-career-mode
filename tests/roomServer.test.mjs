import test from "node:test";
import assert from "node:assert/strict";
import { handle, classifyServerError, ApiError } from "@/lib/roomServer";

const run = async err => {
  const origErr = console.error; console.error = () => {};
  try { const r = await handle(async () => { throw err; }); return [r.status, (await r.json()).error]; }
  finally { console.error = origErr; }
};

test("ошибки настройки сервера получают понятные коды", async () => {
  assert.deepEqual(await run(new Error("SUPABASE_SERVICE_ROLE_KEY is not set")), [500, "server_not_configured"]);
  assert.deepEqual(await run({ message: "Invalid API key", hint: "Double check your Supabase `anon` or `service_role` API key." }), [500, "server_bad_key"]);
  assert.deepEqual(await run({ code: "42P01", message: 'relation "public.rooms" does not exist' }), [500, "db_not_ready"]);
  assert.deepEqual(await run({ code: "PGRST205", message: "Could not find the table 'public.rooms' in the schema cache" }), [500, "db_not_ready"]);
  assert.deepEqual(await run({ code: "PGRST204", message: "Could not find the 'tick_state' column of 'rooms' in the schema cache" }), [500, "db_not_ready"]);
  assert.deepEqual(await run(new Error("что-то другое")), [500, "server_error"]);
});

test("ApiError проходит как есть", async () => {
  const r = await handle(async () => { throw new ApiError(409, "room_full"); });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, "room_full");
  assert.equal(classifyServerError({ message: "duplicate key" }), "server_error");
});
