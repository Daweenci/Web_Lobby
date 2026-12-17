import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '../index.css';
import '../game/game.css';
import './lab.css';
import { useGame } from '@/game/gameStore';
import { ChaosLab } from './ChaosLab';
import { useLab } from './lab';

// Zum Nachsehen in der Konsole
Object.assign(window, { useLab, useGame });

// Testseite für den Chaos-Stapel, nur im Dev-Server unter /lab.html
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChaosLab />
  </StrictMode>,
);
