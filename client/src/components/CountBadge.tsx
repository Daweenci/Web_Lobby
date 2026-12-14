import { cn } from '@/lib/utils';

const MAX = 99;

export function CountBadge({ count, label, className }: { count: number; label: string; className?: string }) {
  if (count === 0) return null;
  const shown = Math.min(count, MAX);
  return (
    <span
      aria-label={`${shown} ${label}`}
      className={cn(
        'flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-bold text-primary-foreground tabular-nums',
        className,
      )}
    >
      {shown}
    </span>
  );
}
