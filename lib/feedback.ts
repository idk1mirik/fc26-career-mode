// lib/feedback.ts — короткие звуки и вибрация для приятных моментов (подписание игрока, гол, ошибка).
// Звуки синтезируются Web Audio (без файлов), тихие. Выключатель — кнопка 🔊 рядом с переключателем тем.
const KEY = "fc26-feedback";

export function isFeedbackOn(): boolean {
  try { return typeof localStorage === "undefined" ? true : localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setFeedbackOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* приватный режим — просто не сохраняем */ }
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = ctx ?? new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  const c = audio(); if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator(); const g = c.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function vibrate(pattern: number | number[]) {
  try { if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern); } catch { /* не поддерживается */ }
}

export const feedback = {
  /** Подписание игрока: восходящее трезвучие. */
  sign() { if (!isFeedbackOn()) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, "triangle", 0.09, i * 0.1)); vibrate([40, 40, 80]); },
  /** Гол в живом матче. */
  goal() { if (!isFeedbackOn()) return; tone(392, 0.18, "square", 0.05); tone(587, 0.4, "triangle", 0.09, 0.12); tone(784, 0.5, "triangle", 0.08, 0.26); vibrate([80, 40, 160]); },
  /** Все игроки в комнате готовы. */
  ready() { if (!isFeedbackOn()) return; [440, 554, 659].forEach((f, i) => tone(f, 0.35, "sine", 0.08, i * 0.08)); tone(880, 0.5, "triangle", 0.07, 0.3); vibrate([30, 30, 30, 30, 90]); },
  /** Ошибка / отказ. */
  error() { if (!isFeedbackOn()) return; tone(196, 0.22, "sawtooth", 0.05); tone(147, 0.3, "sawtooth", 0.05, 0.14); vibrate(120); },
  /** Успех (обычный тост). */
  ok() { if (!isFeedbackOn()) return; tone(660, 0.12, "sine", 0.06); tone(880, 0.16, "sine", 0.06, 0.09); vibrate(30); },
};
