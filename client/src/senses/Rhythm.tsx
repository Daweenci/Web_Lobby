import { useEffect, useRef, useState } from 'react';
import { Hand, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { serverNow } from '@/game/gameStore';
import type { GamePlayer } from '@/game/types';
import { audio, useAudioBlocked } from './tone';
import { playSequence, playSound, soundName } from './sounds';
import { LockButton, TimeBar } from './SensesScreen';
import type { Answer, SensesView } from './types';

// Rhythmus: Eine Folge von Klängen spielt, danach klopft man sie nach. Der erste
// Klopfer ist der Nullpunkt, jeder Abstand zählt für sich.

const LEAD_IN = 800; // ms Stille vor dem ersten Klang, wie leadIn in senses/rhythm.go

// Abweichung eines Klopfers: grün nah dran, gelb etwas daneben, rot deutlich
const near = (ms: number) => (ms < 45 ? 'good' : ms < 110 ? 'okay' : 'off');

function Dots({ total, done, pulse }: { total: number; done: number; pulse?: number }) {
  const t = useT();
  return (
    <ol className="senses-beats" aria-label={t('senses.tapsOf', { done, total })}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={cn(i < done && 'senses-beat-done', i === pulse && 'senses-beat-pulse')} />
      ))}
    </ol>
  );
}

// Die Folge spielt einmal, im Takt der Server-Zeit, damit alle sie gleichzeitig hören.
// Jeder Klang lässt einen Punkt aufleuchten.
export function RhythmShow({ view, target }: { view: SensesView; target: Answer }) {
  const t = useT();
  const blocked = useAudioBlocked();
  const [played, setPlayed] = useState(0);
  const taps = target.taps ?? [];
  useEffect(() => {
    const startIn = view.until - view.showMs + LEAD_IN - serverNow();
    const start = performance.now() + startIn;
    const stop = playSequence(target.sound, taps, start);
    const timers = taps.map((tap, i) => setTimeout(() => setPlayed(i + 1), Math.max(0, startIn + tap)));
    return () => { stop(); timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.round]);
  return (
    <div className="senses-center">
      <div className="senses-listen" role="img" aria-label={t('senses.rhythmAria')}>
        <Volume2 className="size-16" />
        {played > 0 && <i key={played} className="senses-listen-hit" />}
      </div>
      <Dots total={taps.length} done={played} />
      {blocked && (
        <button type="button" className="senses-sound senses-sound-blocked" onClick={() => audio()}>
          <Volume2 className="size-4" /> {t('senses.clickToHear')}
        </button>
      )}
      <div className="w-full max-w-[34rem]"><TimeBar until={view.until} total={view.showMs} /></div>
    </div>
  );
}

// Klopfen: auf die Fläche klicken oder Leertaste. Jeder Klopfer spielt den Klang.
export function Tapper({ view, sendGuess }: { view: SensesView; sendGuess: (answer: Answer, lock: boolean) => void }) {
  const t = useT();
  const total = view.beats ?? 0;
  const locked = view.seats[view.you]?.locked ?? false;
  const [taps, setTaps] = useState<number[]>([]);
  const first = useRef<number | null>(null);
  const [hit, setHit] = useState(0);
  const full = taps.length >= total;

  const answer = (list: number[]): Answer => ({ h: 0, s: 0, v: 0, hz: 0, taps: list });

  const tap = () => {
    if (locked || full) return;
    const now = performance.now();
    playSound(view.sound);
    first.current ??= now;
    const next = [...taps, Math.round(now - first.current)];
    setTaps(next);
    setHit((n) => n + 1);
    sendGuess(answer(next), false);
  };
  const tapRef = useRef(tap);
  useEffect(() => { tapRef.current = tap; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, [contenteditable]')) return;
      e.preventDefault();
      tapRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const again = () => {
    first.current = null;
    setTaps([]);
    sendGuess(answer([]), false);
  };

  return (
    <div className="senses-mixer">
      <button
        type="button"
        className={cn('senses-preview senses-tap', full && 'senses-tap-full')}
        disabled={locked || full}
        onPointerDown={(e) => { e.preventDefault(); audio(); tap(); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        aria-label={t('senses.tapAria')}
      >
        {hit > 0 && <i key={hit} className="senses-tap-hit" />}
        {locked
          ? <span className="senses-locked">{t('senses.lockedIn')}</span>
          : full
            ? <span>{t('senses.allTapsDone', { total })}</span>
            : <><Hand className="size-14" /><span>{taps.length === 0 ? t('senses.tapToStart') : t('senses.tap')}</span></>}
      </button>
      <div className="senses-controls">
        <TimeBar until={view.until} total={view.guessMs} urgent={5000} />
        <div className="senses-tap-count">
          <Dots total={total} done={taps.length} />
          <span>{t('senses.tapsOf', { done: taps.length, total })}</span>
        </div>
        <p className="senses-tuner-hint">
          {t('senses.tapHint')}
        </p>
        <div className="senses-tap-buttons">
          <Button size="lg" variant="ghost" className="senses-again" disabled={locked || taps.length === 0} onClick={again}>
            <RotateCcw /> {t('senses.clear')}
          </Button>
          <LockButton locked={locked} lock={() => sendGuess(answer(taps), true)} />
        </div>
      </div>
    </div>
  );
}

// Zeitleiste: oben die Vorlage, unten die Klopfer. Gewertet wird jeder Abstand für
// sich, deshalb steht jeder Klopfer dort, wo er vom vorigen Klang aus gelandet wäre:
// Ein verpatzter Schlag verschiebt die folgenden nicht. Je grüner, desto genauer.
const gapError = (target: number[], guess: number[], i: number) =>
  Math.abs(guess[i] - guess[i - 1] - (target[i] - target[i - 1]));

function Timeline({ target, guess: raw, mine, small = false }: { target: number[]; guess: number[]; mine: string; small?: boolean }) {
  const t = useT();
  const guess = raw.slice(0, target.length).map((ms, i) => (i === 0 ? 0 : target[i - 1] + ms - raw[i - 1]));
  const end = Math.max(target[target.length - 1] ?? 0, guess[guess.length - 1] ?? 0, 1);
  const at = (ms: number) => `${4 + (ms / end) * 92}%`;
  return (
    <div className={cn('senses-timeline', small && 'senses-timeline-small')}>
      <div className="senses-track">
        <span className="senses-track-label">{t('senses.original')}</span>
        <span className="senses-lane">
          {target.map((ms, i) => <i key={i} className="senses-tick" style={{ left: at(ms) }} />)}
        </span>
      </div>
      <div className="senses-track">
        <span className="senses-track-label">{mine}</span>
        <span className="senses-lane">
          {guess.map((ms, i) => (
            <i key={i} className={cn('senses-tick', `senses-tick-${(i === 0 ? 'good' : near(gapError(target, raw, i)))}`)} style={{ left: at(ms) }} />
          ))}
          {guess.length < target.length && (
            <span className="senses-track-missing">
              {target.length - guess.length === 1 ? t('senses.missingOne') : t('senses.missing', { n: target.length - guess.length })}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

function PlayRhythm({ sound, taps, label }: { sound?: string; taps: number[]; label: string }) {
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const toggle = () => {
    stop.current?.();
    if (playing) { setPlaying(false); return; }
    stop.current = playSequence(sound, taps, performance.now() + 150);
    setPlaying(true);
    setTimeout(() => setPlaying(false), 150 + (taps[taps.length - 1] ?? 0) + 300);
  };
  return (
    <button type="button" className={cn('senses-hz', playing && 'senses-hz-on')} onClick={toggle} disabled={taps.length === 0}>
      {playing ? <Square /> : <Play />}{label}
    </button>
  );
}

const meanError = (target: number[], guess: number[]) => {
  let sum = 0;
  for (let i = 1; i < target.length; i++) sum += i < guess.length ? Math.min(300, gapError(target, guess, i)) : 300;
  return Math.round(sum / Math.max(1, target.length - 1));
};

export function RhythmReveal({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  const round = view.round;
  const target = view.target!;
  const want = target.taps ?? [];
  const rows = view.seats
    .map((s, seat) => ({ seat, taps: s.guesses?.[round]?.taps ?? [], points: s.points[round] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const mine = rows.find((r) => r.seat === view.you);
  const others = rows.filter((r) => r.seat !== view.you);
  return (
    <div className={cn('senses-reveal', others.length === 0 && 'senses-reveal-solo')}>
      <div className="senses-compare senses-rhythm">
        <div className="senses-rhythm-head">
          <span className="senses-chip">{soundName(target.sound, t)}</span>
          <PlayRhythm sound={target.sound} taps={want} label={t('senses.original')} />
          {mine && <PlayRhythm sound={target.sound} taps={mine.taps} label={t('senses.yours')} />}
        </div>
        <Timeline target={want} guess={mine?.taps ?? []} mine={mine ? t('senses.yours') : ''} />
        {mine && (
          <div className="senses-points senses-rhythm-points">
            <b>{mine.points}</b>
            <span>{t('senses.pointsRank', { rank: rows.indexOf(mine) + 1, total: rows.length })}</span>
            <span>{mine.taps.length < 2 ? t('senses.noRhythm') : t('senses.msOffAvg', { ms: meanError(want, mine.taps) })}</span>
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ol className={cn('senses-others', others.length > 4 && 'senses-others-many')}>
          {others.map((r, i) => (
            <li key={r.seat} className="senses-other" style={{ animationDelay: `${250 + i * 80}ms` }}>
              <Timeline target={want} guess={r.taps} mine={t('senses.theirs')} small />
              <span className="senses-other-name">
                <span className="truncate font-semibold">{players[r.seat]?.name}</span>
                <b>{r.points}</b>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
