import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '../index.css';
import { SoloApp } from './SoloApp';

// Nur das Spiel gegen Bots, für die Playtest-exe (cmd/rushhome)
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SoloApp />
  </StrictMode>,
);
