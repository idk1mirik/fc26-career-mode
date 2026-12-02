import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL!;

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// На сервере (API-маршруты) используем service role, если ключ задан: тогда таблицы игры можно закрыть
// для ключа anon (sql/003_lock_game_tables.sql), и браузер не сможет писать в них мимо серверных проверок.
// В браузер SUPABASE_SERVICE_ROLE_KEY не попадает (нет префикса NEXT_PUBLIC_) — там остаётся anon.
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : createClient(supabaseUrl, supabaseAnonKey);
