import { useEffect, useRef, useState } from 'react';
import { Check, DoorOpen, Lock, MessageCircle, Play, Square, Trophy, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { formatDecimal, useLanguage, useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { EmoteMenu, FullscreenButton, MenuButton, Spectators } from '@/game/GameScreen';
import { serverNow, useGame } from '@/game/gameStore';
import { Sticker } from '@/game/Stickers';
import type { Emote } from '@/game/emotes';
import type { GamePlayer } from '@/game/types';
import { ColorSlider } from './ColorSlider';
import { categoryOf, css, inkOn, total, type Answer, type Category, type SensesView } from './types';
import { audio, describeGap, hzAt, OCTAVES, octaveOf, pitchColor, useAudioBlocked, useTone, useWarmTone } from './tone';
import { setVolume, toggleMute, useVolume } from '@/volume';
import { RhythmReveal, RhythmShow, Tapper } from './Rhythm';
import { shapeName, ShapeEditor, ShapeReveal, ShapeShow } from './Shape';
import { TimeHolder, TimeReveal, TimeShow } from './Time';
import { playSound, soundName } from './sounds';
import '@/game/game.css';
import './senses.css';

type Props = LobbyChatProps & {
  sendGuess: (answer: Answer, lock: boolean) => void;
  sendEmote: (emote: Emote) => void;
  leaveGame: () => void;
};

const SEND_EVERY = 150; // ms, solange jemand schiebt

const CAT_KEYS: Record<Category, TranslationKey> = {
  colors: 'senses.cat.colors',
  tones: 'senses.cat.tones',
  rhythm: 'senses.cat.rhythm',
  shape: 'senses.cat.shape',
  time: 'senses.cat.time',
};

const READY_KEYS: Record<Category, TranslationKey> = {
  colors: 'senses.ready.colors',
  tones: 'senses.ready.tones',
  rhythm: 'senses.ready.rhythm',
  shape: 'senses.ready.shape',
  time: 'senses.ready.time',
};

const WAITING_KEYS: Record<Category, TranslationKey> = {
  colors: 'senses.waiting.colors',
  tones: 'senses.waiting.tones',
  rhythm: 'senses.waiting.rhythm',
  shape: 'senses.waiting.shape',
  time: 'senses.waiting.time',
};

// Wie eine Antwort aussieht: Farben als sie selbst, Töne in einer Farbe nach Tonhöhe.
// Rhythmus, Formen und Zeit haben keine eigene Farbe, dort steht ein ruhiges Grau.
const NEUTRAL_GRAY = { h: 0, s: 0, v: 72 };
const hasSound = (cat: Category) => cat === 'tones' || cat === 'rhythm' || cat === 'time';
const shade = (cat: Category, a: Answer) => (cat === 'tones' ? pitchColor(a.hz) : cat === 'colors' ? a : NEUTRAL_GRAY);
const paint = (cat: Category, a: Answer) => css(shade(cat, a));
const ink = (cat: Category, a: Answer) => inkOn(shade(cat, a));
const hzText = (hz: number) => `${Math.round(hz)} Hz`;

export function SensesScreen({ sendGuess, sendEmote, leaveGame, ...chat }: Props) {
  const t = useT();
  const view = useGame((state) => state.senses)!;
  const players = useGame((state) => state.players);
  const watching = useGame((state) => state.watching !== null);
  const messageCount = useGame((state) => state.chat.length);
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(messageCount);
  const unread = chatOpen ? 0 : Math.max(0, messageCount - seen);
  const toggleChat = () => { setSeen(messageCount); setChatOpen(!chatOpen); };

  return (
    <div className="senses-screen">
      <header className="senses-head">
        <span className="senses-title">{t('senses.title')}</span>
        <span className="senses-chip">{t(CAT_KEYS[view.category])}</span>
        <Rounds view={view} />
        {hasSound(view.category) && <VolumeControl />}
      </header>

      <main className="senses-stage">
        {view.phase === 'ready' && <Ready view={view} />}
        {view.phase === 'show' && view.target && (
          view.category === 'tones' ? <Listen view={view} target={view.target} />
            : view.category === 'rhythm' ? <RhythmShow key={view.round} view={view} target={view.target} />
              : view.category === 'shape' ? <ShapeShow view={view} target={view.target} />
                : view.category === 'time' ? <TimeShow key={view.round} view={view} target={view.target} />
                  : <Show view={view} target={view.target} />
        )}
        {view.phase === 'guess' && (view.you >= 0 && view.start
          ? (view.category === 'tones' ? <Tuner key={view.round} view={view} sendGuess={sendGuess} />
            : view.category === 'rhythm' ? <Tapper key={view.round} view={view} sendGuess={sendGuess} />
              : view.category === 'shape' ? <ShapeEditor key={view.round} view={view} sendGuess={sendGuess} />
                : view.category === 'time' ? <TimeHolder key={view.round} view={view} sendGuess={sendGuess} />
                  : <Mixer key={view.round} view={view} sendGuess={sendGuess} />)
          : <Waiting view={view} />)}
        {view.phase === 'reveal' && view.target && (
          view.category === 'rhythm' ? <RhythmReveal view={view} players={players} />
            : view.category === 'shape' ? <ShapeReveal view={view} players={players} />
              : view.category === 'time' ? <TimeReveal view={view} players={players} />
                : <Reveal view={view} players={players} />
        )}
        {view.phase === 'done' && <Final view={view} players={players} />}
      </main>

      {view.phase !== 'done' && <PlayerStrip view={view} players={players} />}

      <nav className="game-menu">
        {!watching && (
          <MenuButton label={unread ? t('chat.chatUnread', { count: unread }) : t('chat.chat')} onClick={toggleChat}>
            <MessageCircle />
            {unread > 0 && <b className="game-menu-count">{unread}</b>}
          </MenuButton>
        )}
        <Spectators />
        <EmoteMenu onEmote={sendEmote} keys={view.phase !== 'guess'} />
        <FullscreenButton />
        <MenuButton label={watching ? t('ludo.stopWatching') : t('ludo.leaveGame')} onClick={leaveGame}><DoorOpen /></MenuButton>
      </nav>

      {chatOpen && !watching && (
        <aside className="game-chat">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 font-bold">
            {t('chat.gameChat')}
            <Button variant="ghost" size="icon" onClick={toggleChat} aria-label={t('chat.closeChat')}><X /></Button>
          </div>
          <LobbyChat {...chat} compact />
        </aside>
      )}
    </div>
  );
}

// Lautstärke der Töne
function VolumeControl() {
  const t = useT();
  const volume = useVolume('sfx');
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const sfxLabel = t('settings.sfx');
  return (
    <label className="senses-volume" title={sfxLabel}>
      <button
        type="button"
        aria-label={volume === 0 ? t('settings.unmute', { label: sfxLabel }) : t('settings.mute', { label: sfxLabel })}
        onClick={() => toggleMute('sfx')}
      >
        <Icon className="size-4" />
      </button>
      <input
        type="range" min={0} max={1} step={0.01} value={volume} aria-label={t('settings.volumeAria', { label: sfxLabel })}
        style={{ '--fill': `${volume * 100}%` } as React.CSSProperties}
        onChange={(e) => { audio(); setVolume('sfx', Number(e.target.value)); }}
      />
    </label>
  );
}

// Zeichnet regelmäßig neu und liefert die verbleibende Zeit des Abschnitts
function useLeft(until: number) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => redraw((n) => n + 1), 100);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, until - serverNow());
}

function Rounds({ view }: { view: SensesView }) {
  const t = useT();
  return (
    <ol
      className={cn('senses-rounds', view.rounds > 12 && 'senses-rounds-many')}
      aria-label={t('common.roundOf', { n: Math.min(view.round + 1, view.rounds), total: view.rounds })}
    >
      {Array.from({ length: view.rounds }, (_, i) => {
        const done = view.targets[i];
        return (
          <li
            key={i}
            className={cn(
              'senses-round-dot',
              i === view.round && view.phase !== 'done' && 'senses-round-now',
              i > 0 && i % view.perCategory === 0 && 'senses-round-group',
            )}
            style={done ? { background: paint(categoryOf(view, i), done) } : undefined}
          />
        );
      })}
    </ol>
  );
}

// Zeitleiste, die von voll nach leer läuft. Per Animation, damit sie flüssig ist.
export function TimeBar({ until, total: length, urgent = 0 }: { until: number; total: number; urgent?: number }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const left = Math.max(0, until - serverNow());
    const run = bar.current?.animate([{ transform: `scaleX(${left / length})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' });
    return () => run?.cancel();
  }, [until, length]);
  const left = useLeft(until);
  return (
    <div className="senses-time" data-urgent={(urgent && left < urgent) || undefined}>
      <div ref={bar} className="senses-time-fill" />
    </div>
  );
}

function Ready({ view }: { view: SensesView }) {
  const t = useT();
  const left = Math.ceil(useLeft(view.until) / 1000);
  const cat = view.category;
  const sub =
    cat === 'colors' ? t('senses.sub.colors', { sec: view.showMs / 1000 })
      : cat === 'tones' ? t('senses.sub.tones', { sec: view.showMs / 1000 })
        : cat === 'rhythm' ? t('senses.sub.rhythm', { beats: view.beats ?? 0 })
          : cat === 'shape' ? t('senses.sub.shape', { shape: shapeName(view.shape, t) })
            : t('senses.sub.time');
  return (
    <div className="senses-center">
      <p className="senses-kicker">{t('common.roundOf', { n: view.round + 1, total: view.rounds })}</p>
      <h1 className="senses-big">{t(READY_KEYS[cat])}</h1>
      <p className="senses-sub">{sub}</p>
      {hasSound(cat) && <SoundCheck sound={cat === 'rhythm' ? view.sound : undefined} warm={cat === 'time'} />}
      <div key={left} className="senses-count">{left || ''}</div>
    </div>
  );
}

// Hinweis auf den Ton, mit kurzem Probeton. Der Klick gibt den Ton im Browser frei,
// falls er noch gesperrt ist.
function SoundCheck({ sound, warm = false }: { sound?: string; warm?: boolean }) {
  const t = useT();
  const [testing, setTesting] = useState(false);
  const blocked = useAudioBlocked();
  useTone(testing && !sound && !warm ? 440 : null);
  useWarmTone(testing && warm);
  const test = () => {
    audio();
    if (sound) playSound(sound);
    else setTesting(true);
  };
  useEffect(() => {
    if (!testing) return;
    const timer = setTimeout(() => setTesting(false), 600);
    return () => clearTimeout(timer);
  }, [testing]);
  return (
    <button type="button" className={cn('senses-sound', blocked && 'senses-sound-blocked')} onClick={test}>
      <Volume2 className="size-4" />{' '}
      {blocked
        ? t('senses.soundBlocked')
        : sound
          ? t('senses.soundTestNamed', { sound: soundName(sound, t) })
          : t('senses.soundTest')}
    </button>
  );
}

// Der Ton spielt, solange er dran ist. Zu sehen ist nur, dass etwas spielt, nicht wie
// hoch, sonst könnte man es ablesen statt zu hören.
function Listen({ view, target }: { view: SensesView; target: Answer }) {
  const t = useT();
  const blocked = useAudioBlocked();
  useTone(target.hz);
  return (
    <div className="senses-center">
      <div className="senses-listen" role="img" aria-label={t('senses.toneAria')}>
        <Volume2 className="size-16" />
        {[0, 1, 2].map((i) => <i key={i} style={{ animationDelay: `${i * 0.6}s` }} />)}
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

function Show({ view, target }: { view: SensesView; target: Answer }) {
  const t = useT();
  return (
    <div className="senses-center">
      <div className="senses-show" style={{ background: css(target) }} aria-label={t('senses.colorAria')} role="img" />
      <div className="w-full max-w-[34rem]"><TimeBar until={view.until} total={view.showMs} /></div>
    </div>
  );
}

// Die drei Regler. Die Farbe geht laufend an den Server, damit beim Ablauf der Zeit
// zählt, was eingestellt ist, auch ohne Festlegen.
type GuessProps = { view: SensesView; sendGuess: (answer: Answer, lock: boolean) => void };

// Die Antwort auf den Reglern, gedrosselt an den Server
function useAnswer({ view, sendGuess }: GuessProps) {
  const [answer, setAnswer] = useState<Answer>(view.guess ?? view.start!);
  const locked = view.seats[view.you]?.locked ?? false;
  const pending = useRef<Answer | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: Answer) => {
    if (locked) return;
    setAnswer(next);
    pending.current = next;
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (pending.current) sendGuess(pending.current, false);
      pending.current = null;
    }, SEND_EVERY);
  };

  const lock = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    pending.current = null;
    sendGuess(answer, true);
  };
  return { answer, change, lock, locked };
}

export function LockButton({ locked, lock }: { locked: boolean; lock: () => void }) {
  const t = useT();
  return (
    <Button size="lg" className="senses-lock" disabled={locked} onClick={lock}>
      {locked ? <><Check /> {t('senses.waitingOthers')}</> : <><Lock /> {t('senses.lockIn')}</>}
    </Button>
  );
}

function Mixer(props: GuessProps) {
  const t = useT();
  const { view } = props;
  const { answer: color, change, lock, locked } = useAnswer(props);
  const { h, s, v } = color;
  return (
    <div className="senses-mixer">
      <div className="senses-preview" style={{ background: css(color) }}>
        {locked && <span className="senses-locked" style={{ color: inkOn(color) }}><Lock className="size-5" /> {t('senses.lockedIn')}</span>}
      </div>
      <div className="senses-controls">
        <TimeBar until={view.until} total={view.guessMs} urgent={5000} />
        <ColorSlider
          label={t('senses.hue')} value={h} max={360} disabled={locked} thumb={`hsl(${h} 100% 50%)`}
          track="linear-gradient(to right, hsl(0 100% 50%), hsl(60 100% 50%), hsl(120 100% 50%), hsl(180 100% 50%), hsl(240 100% 50%), hsl(300 100% 50%), hsl(360 100% 50%))"
          onChange={(x) => change({ ...color, h: x })}
        />
        <ColorSlider
          label={t('senses.saturation')} value={s} max={100} disabled={locked} thumb={css(color)}
          track={`linear-gradient(to right, ${css({ h, s: 0, v })}, ${css({ h, s: 100, v })})`}
          onChange={(x) => change({ ...color, s: x })}
        />
        <ColorSlider
          label={t('senses.brightness')} value={v} max={100} disabled={locked} thumb={css(color)}
          track={`linear-gradient(to right, #000, ${css({ h, s, v: 100 })})`}
          onChange={(x) => change({ ...color, v: x })}
        />
        <LockButton locked={locked} lock={lock} />
      </div>
    </div>
  );
}

// Ein Regler für die Tonhöhe, gleich weit je Oktave. Beim Schieben spielt der eigene
// Ton, sonst auf Knopfdruck.
function Tuner(props: GuessProps) {
  const t = useT();
  const { view } = props;
  const { answer, change, lock, locked } = useAnswer(props);
  const [listening, setListening] = useState(false);
  const [dragging, setDragging] = useState(false);
  const blocked = useAudioBlocked();
  const on = !locked && (listening || dragging);
  useTone(on ? answer.hz : null);
  const octave = octaveOf(answer.hz);
  return (
    <div className="senses-mixer senses-mixer-tone">
      <button
        type="button"
        className={cn('senses-preview senses-tuner-play', on && 'senses-tuner-on')}
        disabled={locked}
        onClick={() => { audio(); setListening(!listening); }}
        aria-label={listening ? t('senses.stopTone') : t('senses.playTone')}
      >
        {locked
          ? <span className="senses-locked"><Lock className="size-5" /> {t('senses.lockedIn')}</span>
          : <>
              {listening ? <Square className="size-12" /> : <Play className="size-14" />}
              <span>{listening ? t('senses.stop') : t('senses.playTone')}</span>
              {[0, 1, 2].map((i) => <i key={i} style={{ animationDelay: `${i * 0.6}s` }} />)}
            </>}
      </button>
      <div className="senses-controls">
        <TimeBar until={view.until} total={view.guessMs} urgent={5000} />
        <ColorSlider
          label={t('senses.pitch')} value={octave} max={OCTAVES} step={1 / 300} disabled={locked} thumb="#f4f4f5"
          track="linear-gradient(to right, #34343c, #8a8a96 55%, #dcdce4)"
          onChange={(x) => { audio(); setDragging(true); change({ ...answer, hz: hzAt(x) }); }}
          onRelease={() => setDragging(false)}
        />
        <p className="senses-tuner-hint">
          {blocked ? t('senses.tunerBlocked') : t('senses.tunerHint')}
        </p>
        <LockButton locked={locked} lock={lock} />
      </div>
    </div>
  );
}

function Waiting({ view }: { view: SensesView }) {
  const t = useT();
  return (
    <div className="senses-center">
      <h1 className="senses-big">{t(WAITING_KEYS[view.category])}</h1>
      <div className="w-full max-w-[34rem]"><TimeBar until={view.until} total={view.guessMs} /></div>
    </div>
  );
}

// Groß der eigene Vergleich, darunter kleiner die der anderen
function Reveal({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  const lang = useLanguage();
  const round = view.round;
  const target = view.target!;
  const cat = view.category;
  const tones = cat === 'tones';
  const rows = view.seats
    .map((s, seat) => ({ seat, guess: s.guesses?.[round], points: s.points[round] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const mine = rows.find((r) => r.seat === view.you);
  const others = rows.filter((r) => r.seat !== view.you);
  return (
    <div className={cn('senses-reveal', others.length === 0 && 'senses-reveal-solo')}>
      <div className="senses-compare">
        <div className="senses-half" style={{ background: paint(cat, target), color: ink(cat, target) }}>
          {tones && <PlayHz hz={target.hz} />}
          <span className="senses-half-label">{t('senses.original')}</span>
        </div>
        {mine?.guess && (
          <div className="senses-half senses-half-yours" style={{ background: paint(cat, mine.guess), color: ink(cat, mine.guess) }}>
            {tones && <PlayHz hz={mine.guess.hz} />}
            <span className="senses-half-label">{t('senses.yours')}</span>
          </div>
        )}
        {mine && (
          <div className="senses-points">
            <b>{mine.points}</b>
            <span>{t('senses.pointsRank', { rank: rows.indexOf(mine) + 1, total: rows.length })}</span>
            {tones && mine.guess && <span>{describeGap(target.hz, mine.guess.hz, t, lang)}</span>}
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ol className={cn('senses-others', others.length > 4 && 'senses-others-many')}>
          {others.map((r, i) => (
            <li key={r.seat} className="senses-other" style={{ animationDelay: `${250 + i * 80}ms` }}>
              {/* Wie der eigene Vergleich: links das Original, rechts ihre Farbe */}
              <span className="senses-pair">
                <i style={{ background: paint(cat, target), color: ink(cat, target) }}>
                  {tones && <PlayHz hz={target.hz} small />}{t('senses.original')}
                </i>
                <i style={{ background: r.guess ? paint(cat, r.guess) : 'transparent', color: r.guess ? ink(cat, r.guess) : undefined }}>
                  {tones && r.guess && <PlayHz hz={r.guess.hz} small />}{t('senses.theirs')}
                </i>
              </span>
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

// Frequenz mit Knopf zum Anhören
function PlayHz({ hz, small = false }: { hz: number; small?: boolean }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  useTone(playing ? hz : null);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPlaying(false), 1500);
    return () => clearTimeout(timer);
  }, [playing]);
  return (
    <button
      type="button"
      className={cn('senses-hz', small && 'senses-hz-small', playing && 'senses-hz-on')}
      onClick={() => { audio(); setPlaying(!playing); }}
      aria-label={t('senses.playHzAria', { hz: hzText(hz) })}
    >
      {playing ? <Square /> : <Play />}
      {hzText(hz)}
    </button>
  );
}

function Final({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  const lang = useLanguage();
  const reset = useGame((state) => state.reset);
  const rows = view.seats.map((s, seat) => ({ seat, s })).sort((a, b) => total(b.s.points) - total(a.s.points));
  return (
    <div className="senses-final">
      <Trophy className="mx-auto size-12 text-[#f3c65a]" />
      <h1 className="senses-big text-center">
        {view.winner === view.you ? t('common.youWon') : t('common.playerWon', { name: players[view.winner]?.name ?? t('common.someone') })}
      </h1>
      <div className="senses-table-wrap">
        <table className="senses-table">
          <thead>
            <tr>
              <th colSpan={2} className="text-left">{t('common.player')}</th>
              {view.targets.map((target, i) => {
                const cat = categoryOf(view, i);
                return (
                  <th key={i} className={cn(i > 0 && i % view.perCategory === 0 && 'senses-table-group')}>
                    <i
                      className="senses-swatch"
                      style={{ background: paint(cat, target) }}
                      title={
                        cat === 'tones' ? hzText(target.hz)
                          : cat === 'rhythm' ? soundName(target.sound, t)
                            : cat === 'shape' ? shapeName(target.shape, t)
                              : cat === 'time' ? `${formatDecimal((target.ms ?? 0) / 1000, 2, lang)} s`
                                : t('common.round', { n: i + 1 })
                      }
                    />
                  </th>
                );
              })}
              <th>{t('common.total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ seat, s }, place) => (
              <tr key={seat} className={cn(seat === view.you && 'senses-me')}>
                <td className="w-6 text-white/60 tabular-nums">{place + 1}.</td>
                <td className="max-w-[10rem] truncate font-semibold">{players[seat]?.name}</td>
                {s.points.map((p, i) => (
                  <td key={i} className={cn('tabular-nums', i > 0 && i % view.perCategory === 0 && 'senses-table-group')}>
                    <span className="senses-cell"><i style={{ background: s.guesses?.[i] ? paint(categoryOf(view, i), s.guesses[i]) : 'transparent' }} />{p}</span>
                  </td>
                ))}
                <td className="font-bold tabular-nums">{total(s.points)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button className="senses-back mt-6 w-full" onClick={reset}>{t('common.backToLobby')}</Button>
    </div>
  );
}

// Wer mitspielt, mit Punktestand, Häkchen beim Festlegen und dem letzten Emote
function PlayerStrip({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  return (
    <ul className="senses-players">
      {view.seats.map((s, seat) => {
        const p = players[seat];
        return (
          <li key={s.id} className={cn('senses-player', seat === view.you && 'senses-me')}>
            <Avatar avatar={resolveAvatar(s.id, p?.avatar ?? '')} name={p?.name ?? ''} className="size-8" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{p?.name}</span>
              <span className="block text-xs text-white/60 tabular-nums">{total(s.points)} {t('common.pts')}</span>
            </span>
            {view.phase === 'guess' && s.locked && <Check className="senses-player-check" aria-label={t('senses.lockedIn')} />}
            <PlayerEmote seat={seat} />
          </li>
        );
      })}
    </ul>
  );
}

function PlayerEmote({ seat }: { seat: number }) {
  const last = useGame((state) => state.emotes[seat]);
  if (!last) return null;
  return <div key={last.id} className="game-emote senses-emote"><Sticker emote={last.emote} /></div>;
}
