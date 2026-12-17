import { useEffect, useState, type CSSProperties } from 'react';
import { SEAT_COLORS } from '@/game/colors';
import { BOARD } from '@/game/geometry';

// Kleine Helfer für alle Effekte auf dem Brett

export const CENTER = BOARD / 2;

const NEUTRAL = '#7c8597';

export const colorOf = (seat: number) => SEAT_COLORS[seat]?.main ?? NEUTRAL;

export const css = (vars: Record<string, string>) => vars as CSSProperties;

export function useNow(every = 80) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

// Sekunden wie im Spiel, auch wenn die Testseite schneller läuft
export const gameSeconds = (left: number, total: number, real: number) => Math.ceil((left / total) * (real / 1000));
