"use client";
// lib/useTurnAlerts.ts — уведомления о ходе комнаты: мигающий заголовок вкладки (если она в фоне) и короткий звук.
import { useCallback, useEffect, useRef, useState } from "react";
import { detectAlerts, type Alert, type AlertSnapshot } from "@/lib/turnAlerts";
import { getRoom } from "@/lib/i18nRoom";
import type { TourState } from "@/lib/useRoomTour";
import type { Locale } from "@/lib/i18n";

const SOUND_KEY = "fc26-mp-sound";

function beep() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = "sine"; osc.frequency.value = 880; gain.gain.value = 0.08;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.18);
    setTimeout(() => ctx.close().catch(() => {}), 400);
  } catch { /* автовоспроизведение может быть запрещено до первого клика */ }
}

export function useTurnAlerts(state: TourState | null, locale: Locale) {
  const [soundOn, setSoundOn] = useState(true);
  const prev = useRef<AlertSnapshot | null>(null);
  const baseTitle = useRef<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => { try { setSoundOn(localStorage.getItem(SOUND_KEY) !== "off"); } catch { /* ok */ } }, []);
  const toggleSound = useCallback(() => setSoundOn(v => { try { localStorage.setItem(SOUND_KEY, v ? "off" : "on"); } catch { /* ok */ } return !v; }), []);

  const stopFlash = useCallback(() => {
    if (flashTimer.current) { clearInterval(flashTimer.current); flashTimer.current = null; }
    if (baseTitle.current !== null) { document.title = baseTitle.current; baseTitle.current = null; }
  }, []);
  useEffect(() => {
    const onVisible = () => { if (!document.hidden) stopFlash(); };
    window.addEventListener("focus", stopFlash); document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("focus", stopFlash); document.removeEventListener("visibilitychange", onVisible); stopFlash(); };
  }, [stopFlash]);

  useEffect(() => {
    if (!state) return;
    const snap: AlertSnapshot = {
      tickNo: state.room.tickNo, tickState: state.room.tickState, seasonFinished: state.room.seasonFinished,
      members: state.members.map(m => ({ id: m.id, nick: m.nick, clubId: m.clubId, tickReady: m.tickReady })), meId: state.me.memberId,
      involved: state.room.nextInvolved, liveInvolved: state.room.live?.involved ?? null,
    };
    const alerts = detectAlerts(prev.current, snap);
    prev.current = snap;
    if (!alerts.length) return;
    const t = getRoom(locale).alerts;
    const text = (a: Alert) => (a.kind === "round_played" ? t.roundPlayed(a.n ?? 0) : a.kind === "halftime" ? t.halftime : a.kind === "waiting_on_you" ? t.waiting : a.kind === "season_finished" ? t.seasonFinished : t.newPlayer(a.nick ?? ""));
    if (soundOn) beep();
    if (document.hidden && !flashTimer.current) {
      baseTitle.current = document.title;
      const msg = `🔔 ${text(alerts[0])}`;
      let on = true;
      document.title = msg;
      flashTimer.current = setInterval(() => { on = !on; document.title = on ? msg : (baseTitle.current ?? ""); }, 1000);
    }
  }, [state, locale, soundOn]);

  return { soundOn, toggleSound };
}
