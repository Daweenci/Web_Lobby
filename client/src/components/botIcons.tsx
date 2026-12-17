import type { SVGProps } from 'react';

// Im Stil der lucide-Symbole gezeichnet, damit sie neben Zap und Dices nicht auffallen
const line = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

// Sauer: steile Brauen und ein tiefer Mundwinkel. Wenige Striche, sonst ist es
// in Textgröße nur Brei.
export function Furious(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...line} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m6.5 7.5 4 2.5M17.5 7.5l-4 2.5" />
      <path d="M9 12.5h.01M15 12.5h.01" strokeWidth="3" />
      <path d="M8 17.5q4-3.5 8 0" />
    </svg>
  );
}

// Albern: ein Auge zugekniffen, Zunge raus
export function Goofy(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...line} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m7 8.5 2.5 1.5L7 11.5" />
      <path d="M15 10h.01" strokeWidth="3" />
      <path d="M7 14h10" />
      <path d="M10 14v2a2 2 0 0 0 4 0v-2" />
    </svg>
  );
}
