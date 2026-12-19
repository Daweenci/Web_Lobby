import { useSyncExternalStore } from 'react';

// Lautstärken der App, 0 bis 1, im Browser gemerkt: Musik (Lobby, später) und
// Effekte (alle Klänge in den Spielen). Die Regler wirken quadratisch, so fühlt sich
// die Mitte auch wie halb laut an: gain() gibt den Faktor fürs Audio.

export type Channel = 'music' | 'sfx';

const KEYS: Record<Channel, string> = { music: 'volume-music', sfx: 'volume-sfx' };
const DEFAULT = 0.6;

const read = (channel: Channel) => {
  // Früher hatte nur Sense Check einen Regler, der gilt jetzt für die Effekte
  const stored = localStorage.getItem(KEYS[channel]) ?? (channel === 'sfx' ? localStorage.getItem('senses-volume') : null);
  const v = Number(stored ?? DEFAULT);
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT;
};

const volumes: Record<Channel, number> = { music: read('music'), sfx: read('sfx') };
// Lautstärke vor dem Stummschalten, damit der Knopf sie zurückholt
const beforeMute: Record<Channel, number> = { music: volumes.music || DEFAULT, sfx: volumes.sfx || DEFAULT };
const listeners = new Set<() => void>();

export const getVolume = (channel: Channel) => volumes[channel];
export const gain = (channel: Channel) => volumes[channel] ** 2;

export function setVolume(channel: Channel, v: number) {
  volumes[channel] = Math.min(1, Math.max(0, v));
  if (volumes[channel] > 0) beforeMute[channel] = volumes[channel];
  localStorage.setItem(KEYS[channel], String(volumes[channel]));
  listeners.forEach((l) => l());
}

export function toggleMute(channel: Channel) {
  setVolume(channel, volumes[channel] === 0 ? beforeMute[channel] : 0);
}

export function onVolume(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useVolume = (channel: Channel) => useSyncExternalStore(onVolume, () => volumes[channel]);
