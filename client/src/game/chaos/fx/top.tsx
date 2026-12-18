import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { TopLayer } from './util';

// Für Countdowns, die über dem Stapel in der Brettmitte liegen müssen (TopLayer)
export function OnTop({ children }: { children: ReactNode }) {
  const top = useContext(TopLayer);
  return top ? createPortal(children, top) : null;
}
