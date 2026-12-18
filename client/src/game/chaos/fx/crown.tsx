import { useEffect, useState } from 'react';
import { gameDate } from '@/game/gameStore';
import { ChaosArt } from '../ChaosCard';

// Krone und Gold

// Sitzt klein auf dem Kopf der Figur
export function Crown() {
  return (
    <g transform="translate(0 -62)">
      <g className="chaos-crown">
        <g className="chaos-crown-shine">
          {Array.from({ length: 6 }, (_, i) => <path key={i} d="M0-30 3-24 0-18-3-24z" fill="#fff6c8" transform={`rotate(${i * 60})`} />)}
        </g>
        <g transform="scale(.42) translate(-50 -62)"><ChaosArt kind="crown" size={100} /></g>
      </g>
    </g>
  );
}

// Goldener Glanz um die Figur. Ohne eigenen Ring: beim Super Shield zählt der normale
// Schildring, beim Golden Joker sieht man das Laufen. Er geht selbst weg, auch wenn
// der Server gerade nichts Neues schickt.
export function GoldAura({ until }: { until: number }) {
  const [over, setOver] = useState(() => gameDate() >= until);
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), Math.max(0, until - gameDate()));
    return () => clearTimeout(timer);
  }, [until]);
  if (over) return null;
  return (
    <g transform="translate(0 -10)">
      <g className="chaos-gold">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d="M0-56 5-48 0-40-5-48z" fill="#ffe27a" transform={`rotate(${i * 45})`} />
        ))}
      </g>
    </g>
  );
}
