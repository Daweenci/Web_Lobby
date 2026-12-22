import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

type ModalProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  sidebar?: ReactNode; // Leiste links, auf schmalen Bildschirmen oben
};

export function Modal({ title, onClose, children, className, sidebar }: ModalProps) {
  const t = useT();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 animate-in fade-in duration-150"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-xl bg-card shadow-2xl sm:flex-row animate-in zoom-in-95 duration-150',
          className,
        )}
      >
        {sidebar}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-5 pt-5 pb-2">
            <h2 className="text-lg font-bold">{title}</h2>
            <button
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pt-1 pb-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
