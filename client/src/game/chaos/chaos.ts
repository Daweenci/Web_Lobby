// Chaos-Stapel und Bonuskarten, wie mit David am 16.12. besprochen. Die Regeln stehen
// in game/chaos.go, die Testseite spielt sie nur nach.

import type { BonusKind, ChaosKind, EventKind } from '@/game/types';
import { t, type TranslationKey } from '@/i18n';

export type { BonusKind, ChaosKind, EventKind };

// card: kurzer Spruch auf der Karte, text: die ganze Regel für Leiste und Tooltip
type ChaosInfo = { name: string; shout: string; card?: string; text: string; color: string; dark: string; bonus?: boolean };

export function chaosInfo(kind: ChaosKind, tr: (key: TranslationKey) => string = t): ChaosInfo {
  const base = CHAOS[kind];
  const p = `chaos.${kind}`;
  return {
    ...base,
    name: tr(`${p}.name` as TranslationKey),
    shout: tr(`${p}.shout` as TranslationKey),
    card: base.card ? tr(`${p}.card` as TranslationKey) : undefined,
    text: tr(`${p}.text` as TranslationKey),
  };
}

export const CHAOS: Record<ChaosKind, ChaosInfo> = {
  nuke: { name: 'Nuke', shout: 'NUKE!', card: 'Half the board blows up in 10 seconds', text: 'Half the board blows up in 10 seconds', color: '#f2c230', dark: '#3d2a00' },
  fog: { name: 'Fog', shout: 'FOG ROLLS IN!', card: 'You only see what is close to you', text: 'Thick fog. You only see the fields near your own figures', color: '#8fa3bf', dark: '#1d2635' },
  train: { name: 'Train', shout: 'ALL ABOARD!', card: 'Stop on a station and ride the train', text: 'Land exactly on a station to ride to the next one', color: '#e2553a', dark: '#3b0f08' },
  trapRain: { name: 'Trap Rain', shout: 'IT\'S RAINING TRAPS!', card: 'Traps fall from the sky and stay', text: 'Traps rain down all over the board. They stay', color: '#6f7fe8', dark: '#161b4a' },
  tornado: { name: 'Tornado', shout: 'TORNADO!', card: 'The storm picks everyone up and drops them somewhere new', text: 'Everything on the track swaps places', color: '#5bc2b5', dark: '#0d3531' },
  chest: { name: 'Treasure', shout: 'TREASURE!', card: 'Land exactly on the X to find a treasure', text: 'First to land exactly on the X gets a bonus card. It stays until someone does', color: '#d99a2b', dark: '#3e2406' },
  crown: { name: 'Crown', shout: 'LONG LIVE THE KING!', card: 'Someone gets crowned. Knock them off the throne to take it', text: 'The last player gets the crown. Knock it off to steal it', color: '#f5cf4a', dark: '#4a3304' },
  quickdraw: { name: 'Quickdraw', shout: 'QUICKDRAW!', card: 'For every card you play, you draw a new one', text: 'For every card you play, you draw a new one right away', color: '#f2763a', dark: '#43160a' },
  potato: { name: 'Hot Potato', shout: 'HOT POTATO!', card: 'A ticking bomb. Walk past someone to pass it', text: 'A ticking bomb. Walk past someone to pass it on before it blows', color: '#c98a4b', dark: '#3b1f0b' },
  goldenJoker: { name: 'Golden Joker', shout: 'GOLDEN JOKER!', text: 'Be any number from 1 to 12', color: '#ffcf4d', dark: '#5a3a00', bonus: true },
  superShield: { name: 'Super Shield', shout: 'SUPER SHIELD!', text: 'A figure is safe for 15 seconds', color: '#5fd0ff', dark: '#0b2d4d', bonus: true },
  miniBomb: { name: 'Mini Bomb', shout: 'MINI BOMB!', text: 'Blows up 5 fields after 3 seconds, traps too', color: '#ff5a5a', dark: '#3a0a0a', bonus: true },
  swap: { name: 'Swap', shout: 'SWAP!', text: 'Swap places with the next opponent ahead', color: '#b07bff', dark: '#2a1455', bonus: true },
  bigStop: { name: 'Big Stop', shout: 'EVERYBODY FREEZE!', text: 'All opponents on the track stop for 6 seconds', color: '#ff4d6d', dark: '#4a0716', bonus: true },
};

export const EVENTS: EventKind[] = ['nuke', 'fog', 'train', 'trapRain', 'tornado', 'chest', 'crown', 'quickdraw', 'potato'];
export const BONUSES: BonusKind[] = ['goldenJoker', 'superShield', 'miniBomb', 'swap', 'bigStop'];

// Alle Zeiten in ms, an einer Stelle
export const TIMES = {
  arrival: 1400, // die Karten fliegen auf den Stapel, danach liegt er
  arrivalShow: 2800, // so lange steht die Ansage, das Spiel läuft darunter weiter
  firstGap: 3000, // erste Karte kurz nach der Landung
  gap: 10_000, // Pause nach jedem Event
  reveal: 3200, // so lange steht das Spiel: Karte fliegt vom Stapel, wird groß gezeigt, ab in die Leiste
  nuke: 10_000,
  fog: 15_000,
  trainWait: 5000,
  trainRide: 3000,
  rainEvery: 3000,
  rainCount: 5, // Schauer
  rainBatch: 2, // Fallen je Schauer
  rainShadow: 3000, // so lange wächst der Schatten, bevor die Falle einschlägt
  tornadoWarn: 3000,
  chestPlace: 1100, // das X wird gemalt. Danach bleibt die Truhe liegen
  chestOpen: 1600,
  crown: 20_000,
  quickdraw: 15_000,
  potato: 15_000,
  superShield: 15_000,
  miniBomb: 3000,
  bigStop: 6000,
};
