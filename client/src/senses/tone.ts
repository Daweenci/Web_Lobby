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

// "1 semitone too low" und Ähnliches
export function describeGap(target: number, guess: number) {
  const cents = 1200 * Math.log2(guess / target);
  const semis = Math.abs(cents) / 100;
  if (semis < 0.25) return 'Spot on';
  const amount = semis >= 11.5 ? `${(semis / 12).toFixed(1)} octaves` : `${semis.toFixed(semis < 2 ? 1 : 0)} semitones`;
  return `${amount} too ${cents > 0 ? 'high' : 'low'}`;
}
