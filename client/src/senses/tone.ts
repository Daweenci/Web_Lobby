import { useEffect, useRef, useState } from 'react';
import { gain, onVolume } from '@/volume';

// Töne für Sense Check, im Browser erzeugt (Web Audio): ein leiser Sinuston, der weich
// ein- und ausblendet, damit es nicht knackt.

export const LOW_HZ = 110;
export const OCTAVES = 4; // bis 1760 Hz
export const hzAt = (octave: number) => LOW_HZ * 2 ** octave;
export const octaveOf = (hz: number) => Math.log2(hz / LOW_HZ);

const LOUDEST = 0.3; // Verstärkung bei voll aufgedrehtem Regler
const FADE = 0.03; // s

let shared: AudioContext | null = null;
let master: GainNode | null = null;

// Alle Klänge hier sind Effekte und folgen dem Effekte-Regler der App
onVolume(() => {
  if (shared && master) master.gain.setTargetAtTime(LOUDEST * gain('sfx'), shared.currentTime, 0.02);
});

// Der Browser spielt erst nach einem Klick auf der Seite. Der Ready-Klick in der Lobby
// reicht meistens, sonst gibt es einen Knopf.
export function audio() {
  if (!shared) {
    shared = new AudioContext();
    master = shared.createGain();
    master.gain.value = LOUDEST * gain('sfx');
    master.connect(shared.destination);
  }
  if (shared.state === 'suspended') void shared.resume();
  return shared;
}

// Wohin alle Klänge gehen: über den Lautstärkeregler zum Lautsprecher
export function output() {
  audio();
  return master!;
}

export function useAudioBlocked() {
  const [blocked, setBlocked] = useState(() => audio().state !== 'running');
  useEffect(() => {
    const ctx = audio();
    const update = () => setBlocked(ctx.state !== 'running');
    ctx.addEventListener('statechange', update);
    update();
    return () => ctx.removeEventListener('statechange', update);
  }, []);
  return blocked;
}

// Spielt hz, solange es nicht null ist. Ändert sich hz, gleitet der Ton kurz hinüber.
export function useTone(hz: number | null) {
  const voice = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);
  const first = useRef(hz);
  const playing = hz !== null;
  if (!playing) first.current = null;
  else first.current ??= hz;

  useEffect(() => {
    if (!playing) return;
    const ctx = audio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = first.current ?? LOW_HZ;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, FADE);
    osc.connect(gain).connect(master!);
    osc.start();
    voice.current = { osc, gain };
    return () => {
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, FADE);
      osc.stop(t + FADE * 8);
      voice.current = null;
    };
  }, [playing]);

  useEffect(() => {
    const v = voice.current;
    if (!v || hz === null) return;
    v.osc.frequency.setTargetAtTime(hz, audio().currentTime, 0.015);
  }, [hz, playing]);
}

// Farbe zu einer Tonhöhe, nur für die Auflösung: tief violett, hoch orange. So sieht
// man den Abstand auf einen Blick, wie bei den Farben.
export const pitchColor = (hz: number) => {
  const x = Math.min(1, Math.max(0, octaveOf(hz) / OCTAVES));
  return { h: 265 - 240 * x, s: 62, v: 78, hz: 0 };
};

import { formatDecimal, getLanguage, t, type Language, type TranslationKey } from '@/i18n';

// "1 semitone too low" und Ähnliches
export function describeGap(
  target: number,
  guess: number,
  tr: (key: TranslationKey, vars?: Record<string, string | number>) => string = t,
  lang: Language = getLanguage(),
) {
  const cents = 1200 * Math.log2(guess / target);
  const semis = Math.abs(cents) / 100;
  if (semis < 0.25) return tr('senses.spotOn');
  const amount = semis >= 11.5
    ? tr('senses.octaves', { n: formatDecimal(semis / 12, 1, lang) })
    : tr('senses.semitones', { n: formatDecimal(semis, semis < 2 ? 1 : 0, lang) });
  return cents > 0 ? tr('senses.toneTooHigh', { amount }) : tr('senses.toneTooLow', { amount });
}

// Weicher, ruhiger Ton für das Zeitgefühl: eine warme Quinte (G3 + D4), sanft
// gefiltert und ohne hartes Piepen.
const WARM_BASE = 196; // G3
const WARM_FIFTH = 293.66; // D4
const WARM_GAIN = 0.55;
const WARM_ATTACK = 0.025;
const WARM_RELEASE = 0.045;

function createWarmVoice(ctx: AudioContext) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  filter.Q.value = 0.6;
  const env = ctx.createGain();
  env.gain.value = 0;

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.value = WARM_BASE;
  const g1 = ctx.createGain();
  g1.gain.value = 0.72;

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.value = WARM_FIFTH;
  const g2 = ctx.createGain();
  g2.gain.value = 0.28;

  osc1.connect(g1).connect(filter);
  osc2.connect(g2).connect(filter);
  filter.connect(env).connect(master!);
  return { osc1, osc2, env };
}

// Spielt den warmen Ton, solange on true ist (z. B. beim Gedrückthalten)
export function useWarmTone(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const ctx = audio();
    const { osc1, osc2, env } = createWarmVoice(ctx);
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(WARM_GAIN, now + WARM_ATTACK);
    osc1.start(now);
    osc2.start(now);
    return () => {
      const t = ctx.currentTime;
      env.gain.cancelScheduledValues(t);
      env.gain.setValueAtTime(env.gain.value, t);
      env.gain.linearRampToValueAtTime(0, t + WARM_RELEASE);
      const stopAt = t + WARM_RELEASE + 0.05;
      osc1.stop(stopAt);
      osc2.stop(stopAt);
    };
  }, [on]);
}

// Spielt den warmen Ton ab startPerf (performance.now()) für genau durationMs
export function playWarmTone(durationMs: number, startPerf: number) {
  const ctx = audio();
  const { osc1, osc2, env } = createWarmVoice(ctx);
  const start = Math.max(ctx.currentTime + 0.01, ctx.currentTime + (startPerf - performance.now()) / 1000);
  const end = start + Math.max(0.05, durationMs / 1000);
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(WARM_GAIN, start + WARM_ATTACK);
  env.gain.setValueAtTime(WARM_GAIN, Math.max(start + WARM_ATTACK, end - 0.01));
  env.gain.linearRampToValueAtTime(0, end + WARM_RELEASE);
  osc1.start(start);
  osc2.start(start);
  osc1.stop(end + WARM_RELEASE + 0.05);
  osc2.stop(end + WARM_RELEASE + 0.05);
  return () => {
    const t = ctx.currentTime;
    env.gain.cancelScheduledValues(t);
    env.gain.setValueAtTime(env.gain.value, t);
    env.gain.linearRampToValueAtTime(0, t + WARM_RELEASE);
    try {
      osc1.stop(t + WARM_RELEASE + 0.05);
      osc2.stop(t + WARM_RELEASE + 0.05);
    } catch { /* schon gestoppt */ }
  };
}
