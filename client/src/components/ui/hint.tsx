import type { ReactNode } from 'react';

// Kurze Erklärung, die beim Überfahren oder beim Ansteuern mit der Tastatur erscheint
export function Hint({ id, text, children }: { id: string; text: string; children: ReactNode }) {
  return (
    <div className="group/hint relative">
      {children}
      <p
        id={id}
        role="tooltip"
        className="pointer-events-none invisible absolute inset-x-0 bottom-full z-10 mb-1.5 rounded-md border bg-popover px-2.5 py-1.5 text-xs leading-snug text-foreground opacity-0 shadow-lg transition-opacity delay-150 group-hover/hint:visible group-hover/hint:opacity-100 group-has-focus-visible/hint:visible group-has-focus-visible/hint:opacity-100"
      >
        {text}
      </p>
    </div>
  );
}
