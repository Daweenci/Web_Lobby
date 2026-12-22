import { useEffect, useRef, useState } from 'react';
import { Hand, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDecimal, useLanguage, useT, type Language } from '@/i18n';
import { cn } from '@/lib/utils';
import { serverNow } from '@/game/gameStore';
import type { GamePlayer } from '@/game/types';
import { audio, playWarmTone, useAudioBlocked, useWarmTone } from './tone';
import { LockButton, TimeBar } from './SensesScreen';
import type { Answer, SensesView } from './types';

// Zeitgefühl: Ein weicher Ton spielt für eine zufällige Dauer (ohne Sekundenanzeige).
// Danach hält man den Knopf genauso lang gedrückt — mehrere Versuche sind erlaubt,
// erst "Lock in" gibt die Antwort ab.

const LEAD_IN = 800; // ms Stille vor dem Ton, wie timeLeadIn in senses/time.go
const RING_R = 44;
const RING_C = 2 * Math.PI * RING_R;

const secNum = (ms: number, lang: Language) => formatDecimal(ms / 1000, 2, lang);
const sec = (ms: number, lang: Language) => `${secNum(ms, lang)} s`;
const scoreTone = (pts: number) => (pts >= 75 ? 'good' : pts >= 45 ? 'okay' : 'off');

export function TimeShow({ view, target }: { view: SensesView; target: Answer }) {
  const t = useT();
  const blocked = useAudioBlocked();
  const [active, setActive] = useState(false);
  const ringRef = useRef<SVGCircleElement>(null);
  const ms = target.ms ?? 0;

  useEffect(() => {
    const startIn = view.until - view.showMs + LEAD_IN - serverNow();
    const stop = playWarmTone(ms, performance.now() + startIn);
    const delay = Math.max(0, startIn);
    const onTimer = setTimeout(() => {
      setActive(true);
      ringRef.current?.animate(
        [{ strokeDashoffset: RING_C }, { strokeDashoffset: 0 }],
        { duration: ms, easing: 'linear', fill: 'forwards' },
      );
    }, delay);
    const offTimer = setTimeout(() => setActive(false), delay + ms);
    return () => {
      stop();
      clearTimeout(onTimer);
      clearTimeout(offTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.round]);

  return (
    <div className="senses-center">
      <div className={cn('senses-time-disc', active && 'senses-time-disc-on')} role="img" aria-label={t('senses.durationAria')}>
        <svg viewBox="0 0 100 100" className="senses-time-ring">
          <circle cx={50} cy={50} r={RING_R} className="senses-time-ring-bg" />
          <circle
            ref={ringRef}
            cx={50}
            cy={50}
            r={RING_R}
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C}
            className="senses-time-ring-fill"
          />
        </svg>
        <Volume2 className="size-14" />
      </div>
      {blocked && (
        <button type="button" className="senses-sound senses-sound-blocked" onClick={() => audio()}>
          <Volume2 className="size-4" /> {t('senses.clickToHear')}
        </button>
      )}
      <div className="w-full max-w-[34rem]"><TimeBar until={view.until} total={view.showMs} /></div>
    </div>
  );
}

export function TimeHolder({
  view,
  sendGuess,
}: {
  view: SensesView;
  sendGuess: (answer: Answer, lock: boolean) => void;
}) {
  const t = useT();
  const locked = view.seats[view.you]?.locked ?? false;
  const [holding, setHolding] = useState(false);
  const [ms, setMs] = useState(view.guess?.ms ?? 0);
  const [tries, setTries] = useState(view.guess?.ms ? 1 : 0);
  const startedAt = useRef<number | null>(null);
  const blocked = useAudioBlocked();

  useWarmTone(holding && !locked);

  const answer = (value: number): Answer => ({ h: 0, s: 0, v: 0, hz: 0, ms: value });

  const startHold = () => {
    if (locked || startedAt.current !== null) return;
    audio();
    startedAt.current = performance.now();
    setHolding(true);
  };

  const endHold = () => {
    if (startedAt.current === null) return;
    const held = Math.max(50, Math.round(performance.now() - startedAt.current));
    startedAt.current = null;
    setHolding(false);
    if (locked) return;
    setMs(held);
    setTries((n) => n + 1);
    sendGuess(answer(held), false);
  };

  const startRef = useRef(startHold);
  const endRef = useRef(endHold);
  useEffect(() => {
    startRef.current = startHold;
    endRef.current = endHold;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, [contenteditable]')) return;
      e.preventDefault();
      startRef.current();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      endRef.current();
    };
    const onBlur = () => endRef.current();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const reset = () => {
    if (locked || holding) return;
    setMs(0);
    setTries(0);
    sendGuess(answer(0), false);
  };

  const lock = () => {
    if (locked) return;
    let finalMs = ms;
    if (startedAt.current !== null) {
      finalMs = Math.max(50, Math.round(performance.now() - startedAt.current));
      startedAt.current = null;
      setHolding(false);
      setMs(finalMs);
    }
    sendGuess(answer(finalMs), true);
  };

  return (
    <div className="senses-mixer">
      <button
        type="button"
        className={cn('senses-preview senses-tap senses-hold', holding && 'senses-hold-on')}
        disabled={locked}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          startHold();
        }}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        aria-label={t('senses.holdAria')}
      >
        {locked
          ? <span className="senses-locked">{t('senses.lockedIn')}</span>
          : holding
            ? <>
                <Hand className="size-14" />
                <span>{t('senses.holding')}</span>
                {[0, 1, 2].map((i) => <i key={i} className="senses-hold-wave" style={{ animationDelay: `${i * 0.6}s` }} />)}
              </>
            : <>
                <Hand className="size-14" />
                <span>{tries === 0 ? t('senses.pressAndHold') : t('senses.holdAgain')}</span>
              </>}
      </button>

      <div className="senses-controls">
        <TimeBar until={view.until} total={view.guessMs} urgent={5000} />
        <div className="senses-tap-count">
          <span>{holding ? t('senses.releaseWhenUp') : tries === 0 ? t('senses.noAttempt') : t('senses.attemptSaved')}</span>
          <span>{tries > 0 ? t('senses.triesCount', { n: tries, unit: tries === 1 ? t('senses.trySingular') : t('senses.tryPlural') }) : ''}</span>
        </div>
        <p className="senses-tuner-hint">
          {blocked ? t('senses.holdBlocked') : t('senses.holdHint')}
        </p>
        <div className="senses-tap-buttons">
          <Button size="lg" variant="ghost" className="senses-again" disabled={locked || (ms === 0 && !holding)} onClick={reset}>
            <RotateCcw /> {t('senses.clear')}
          </Button>
          <LockButton locked={locked} lock={lock} />
        </div>
      </div>
    </div>
  );
}

function PlayDuration({ ms, label }: { ms: number; label: string }) {
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { stop.current?.(); clearTimeout(timer.current); }, []);
  const toggle = () => {
    stop.current?.();
    clearTimeout(timer.current);
    if (playing) { setPlaying(false); return; }
    stop.current = playWarmTone(ms, performance.now() + 80);
    setPlaying(true);
    timer.current = window.setTimeout(() => setPlaying(false), 80 + ms + 120);
  };
  return (
    <button type="button" className={cn('senses-hz', playing && 'senses-hz-on')} onClick={toggle} disabled={ms <= 0}>
      {playing ? <Square /> : <Play />}{label}
    </button>
  );
}

function DurationBars({
  targetMs,
  guessMs,
  mine,
  points,
  small = false,
}: {
  targetMs: number;
  guessMs: number;
  mine: string;
  points: number;
  small?: boolean;
}) {
  const t = useT();
  const lang = useLanguage();
  const max = Math.max(targetMs, guessMs, 1000);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const tone = scoreTone(points);
  return (
    <div className={cn('senses-timeline', small && 'senses-timeline-small')}>
      <div className="senses-track">
        <span className="senses-track-label">{t('senses.original')}</span>
        <span className="senses-duration-lane">
          <i className="senses-duration-bar" style={{ width: pct(targetMs) }} />
          {!small && <em>{sec(targetMs, lang)}</em>}
        </span>
      </div>
      <div className="senses-track">
        <span className="senses-track-label">{mine}</span>
        <span className="senses-duration-lane">
          {guessMs > 0
            ? <i className={cn('senses-duration-bar', `senses-bar-${tone}`)} style={{ width: pct(guessMs) }} />
            : <span className="senses-track-missing">{t('senses.notHeld')}</span>}
          {!small && guessMs > 0 && <em>{sec(guessMs, lang)}</em>}
        </span>
      </div>
    </div>
  );
}

export function TimeReveal({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  const lang = useLanguage();
  const round = view.round;
  const targetMs = view.target!.ms ?? 0;
  const rows = view.seats
    .map((s, seat) => ({ seat, ms: s.guesses?.[round]?.ms ?? 0, points: s.points[round] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const mine = rows.find((r) => r.seat === view.you);
  const others = rows.filter((r) => r.seat !== view.you);

  const describeGap = (guessMs: number) => {
    if (guessMs <= 0) return t('senses.notHeld');
    const diff = guessMs - targetMs;
    if (Math.abs(diff) < 80) return t('senses.spotOnBang');
    return diff > 0
      ? t('senses.tooLong', { sec: secNum(Math.abs(diff), lang) })
      : t('senses.tooShort', { sec: secNum(Math.abs(diff), lang) });
  };

  return (
    <div className={cn('senses-reveal', others.length === 0 && 'senses-reveal-solo')}>
      <div className="senses-compare senses-rhythm">
        <div className="senses-rhythm-head">
          <PlayDuration ms={targetMs} label={t('senses.originalSec', { sec: secNum(targetMs, lang) })} />
          {mine && mine.ms > 0 && <PlayDuration ms={mine.ms} label={t('senses.yoursSec', { sec: secNum(mine.ms, lang) })} />}
        </div>
        <DurationBars targetMs={targetMs} guessMs={mine?.ms ?? 0} mine={mine ? t('senses.yours') : ''} points={mine?.points ?? 0} />
        {mine && (
          <div className="senses-points senses-rhythm-points">
            <b>{mine.points}</b>
            <span>{t('senses.pointsRank', { rank: rows.indexOf(mine) + 1, total: rows.length })}</span>
            <span>{describeGap(mine.ms)}</span>
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ol className={cn('senses-others', others.length > 4 && 'senses-others-many')}>
          {others.map((r, i) => (
            <li key={r.seat} className="senses-other" style={{ animationDelay: `${250 + i * 80}ms` }}>
              <DurationBars targetMs={targetMs} guessMs={r.ms} mine={t('senses.theirs')} points={r.points} small />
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
