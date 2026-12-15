import { useEffect, useState } from 'react';
import { serverNow } from './gameStore';

// Zeichnet bis zum Zeitpunkt until regelmäßig neu und liefert, wie viele
// Millisekunden noch fehlen. Danach und bei 0 passiert nichts mehr.
export function useTimeLeft(until: number) {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (until <= serverNow()) return;
    const timer = setInterval(() => {
      redraw((n) => n + 1);
      if (until <= serverNow()) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, until - serverNow());
}
