import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { gameDate } from '@/game/gameStore';

// Was an einer Figur hängt, und der Zeitring

// Hängt sich an eine Figur: liest jedes Bild die Position, die Piece gerade zeigt.
// body: auch den Hüpfer beim Laufen mitmachen, für Dinge, die an der Figur hängen.
export function Follow({ seat, figure, body, children }: { seat: number; figure: number; body?: boolean; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null);
  const hop = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const piece = document.querySelector<SVGGElement>(`.chaos-board .game-board [data-piece="${seat}-${figure}"]`);
      const place = piece?.getAttribute('transform');
      if (place) ref.current?.setAttribute('transform', place);
      // Ist die Figur versteckt (Nebel, Zug, Sturm), ist es auch, was an ihr hängt
      if (ref.current && piece) ref.current.style.opacity = getComputedStyle(piece).opacity;
      if (body) {
        const jump = piece?.querySelector(':scope > g')?.getAttribute('transform');
        hop.current?.setAttribute('transform', jump ? jump.replace(/rotate\([^)]*\)/, '') : '');
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [seat, figure, body]);
  return <g ref={ref}><g ref={hop}>{children}</g></g>;
}

// Ring, der von voll nach leer läuft
export function TimerRing({ r, total, until, color, width = 6 }: { r: number; total: number; until: number; color: string; width?: number }) {
  const ref = useRef<SVGCircleElement>(null);
  const length = 2 * Math.PI * r;
  useLayoutEffect(() => {
    const drain = ref.current?.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: length }], { duration: total, easing: 'linear', fill: 'forwards' });
    if (drain) drain.currentTime = Math.max(0, total - (until - gameDate()));
    return () => drain?.cancel();
  }, [total, until, length]);
  return (
    <g transform="rotate(-90)">
      <circle r={r} fill="none" stroke="rgb(0 0 0 / .45)" strokeWidth={width + 4} />
      <circle ref={ref} r={r} fill="none" stroke={color} strokeWidth={width} strokeDasharray={length} strokeLinecap="round" />
    </g>
  );
}
