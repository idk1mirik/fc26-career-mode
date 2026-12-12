// lib/turnAlerts.ts — когда игроку стоит дать знать о событии в комнате (ход сыгран, перерыв, ждут тебя…).
// Чистая логика без React и без звука: сравнивает два снимка состояния комнаты.
export type AlertKind = "round_played" | "halftime" | "waiting_on_you" | "season_finished" | "new_player";

export interface AlertSnapshot {
  tickNo: number; tickState: "idle" | "running" | "halftime"; seasonFinished: boolean;
  members: { id: string; nick: string; clubId: string | null; tickReady: boolean }[];
  meId: string;
  /** Клубы, у которых есть матч в ближайшем событии (null — неизвестно, ждём всех). */
  involved: string[] | null;
  /** Клубы в живом перерыве (null — перерыва нет). */
  liveInvolved: string[] | null;
}
export interface Alert { kind: AlertKind; n?: number; nick?: string }

const lc = (s: string | null | undefined) => String(s ?? "").toLowerCase();

/** Все, у кого есть матч в ближайшем событии, кроме меня, уже готовы, а я ещё нет. */
function waitingOnMe(s: AlertSnapshot): boolean {
  if (s.seasonFinished || s.tickState !== "idle") return false;
  const me = s.members.find(m => m.id === s.meId);
  if (!me || me.tickReady) return false;
  const needed = (m: { clubId: string | null }) => !s.involved || s.involved.map(lc).includes(lc(m.clubId));
  if (!needed(me)) return false;
  const others = s.members.filter(m => m.id !== s.meId && needed(m));
  return others.length > 0 && others.every(m => m.tickReady);
}

export function detectAlerts(prev: AlertSnapshot | null, next: AlertSnapshot): Alert[] {
  if (!prev) return [];                                                  // первый снимок — не событие
  const out: Alert[] = [];
  if (next.tickNo > prev.tickNo) out.push({ kind: "round_played", n: next.tickNo });
  const me = next.members.find(m => m.id === next.meId);
  if (next.tickState === "halftime" && prev.tickState !== "halftime" && me?.clubId && (next.liveInvolved ?? []).map(lc).includes(lc(me.clubId))) out.push({ kind: "halftime" });
  if (waitingOnMe(next) && !waitingOnMe(prev)) out.push({ kind: "waiting_on_you" });
  if (next.seasonFinished && !prev.seasonFinished) out.push({ kind: "season_finished" });
  const known = new Set(prev.members.map(m => m.id));
  for (const m of next.members) if (!known.has(m.id)) out.push({ kind: "new_player", nick: m.nick });
  return out;
}
