import { useEffect, useRef } from 'react';

// Ruft onOutside bei jedem Klick außerhalb des Elements mit dem zurückgegebenen Ref auf.
export function useClickOutside<T extends HTMLElement>(active: boolean, onOutside: () => void) {
  const ref = useRef<T>(null);
  const callback = useRef(onOutside);
  useEffect(() => { callback.current = onOutside; });

  useEffect(() => {
    if (!active) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) callback.current();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [active]);

  return ref;
}
