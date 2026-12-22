import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

type StartCountdownProps = { startsIn: number; onCancel: () => void };

// Alle sind bereit, gleich geht es los. Bricht jemand ab, verschwindet das für alle
export function StartCountdown({ startsIn, onCancel }: StartCountdownProps) {
  const t = useT();
  // Jede Nachricht der Lobby bringt einen neuen Wert mit, gezählt wird ab dem ersten
  const [end] = useState(() => performance.now() + startsIn);
  const [seconds, setSeconds] = useState(Math.ceil(startsIn / 1000));

  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(1, Math.ceil((end - performance.now()) / 1000))), 50);
    return () => clearInterval(timer);
  }, [end]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-black/85 text-white" role="alertdialog" aria-label={t('lobby.countdownAria')}>
      <p className="text-xl font-semibold">{t('lobby.everyoneReady')}</p>
      <span key={seconds} className="animate-in text-[10rem] leading-none font-black text-highlight duration-300 zoom-in-150 fade-in">{seconds}</span>
      <Button variant="secondary" autoFocus onClick={onCancel}><X /> {t('lobby.notYet')}</Button>
    </div>
  );
}
