import type { ReactNode } from 'react';
import { Bomb, PawPrint } from 'lucide-react';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { BarkCardArt } from './BarkCardArt';
import { barkCardInfo } from './cards';
import type { BarkCardKind } from './types';

type BarkCardProps = {
  kind: BarkCardKind;
  variant?: number;
  className?: string;
  compact?: boolean;
  children?: ReactNode;
};

// Exakt derselbe Aufbau wie Card Ludo (.game-card), skaliert über font-size
export function BarkCardView({ kind, variant = 0, className, compact = false, children }: BarkCardProps) {
  const t = useT();
  const { name, text, color, dark, group } = barkCardInfo(kind, t);
  return (
    <span
      className={cn(
        'game-card bb-card',
        group === 'danger' && 'bb-card-boom',
        group === 'defuse' && 'bb-card-defuse',
        compact && 'bb-card-compact',
        className,
      )}
      style={{ '--card-color': color, '--card-dark': dark } as React.CSSProperties}
    >
      <span className="game-card-face">
        <span className="game-card-art">
          <span className="bb-art-slot" data-kind={kind}>
            <BarkCardArt kind={kind} variant={variant} />
            {/* sitzt ganz in der Kartenecke, damit das Hundegesicht frei bleibt */}
            {group === 'breed' && <span className="bb-art-badge">2× / 3×</span>}
          </span>
        </span>
        <span className="game-card-name">{name}</span>
        {!compact && <span className="game-card-text">{text}</span>}
      </span>
      {children}
    </span>
  );
}

export function BarkCardBack({ className }: { className?: string }) {
  return (
    <span className={cn('game-card game-card-back bb-card-back', className)} aria-hidden>
      <span className="bb-back-emblem">
        <PawPrint className="bb-back-paw" strokeWidth={2.2} />
        <Bomb className="bb-back-bomb" strokeWidth={2.4} />
      </span>
    </span>
  );
}
