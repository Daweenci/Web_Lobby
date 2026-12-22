import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowRight, Ban, Check, Heart, PawPrint } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { useGame } from '@/game/gameStore';
import { useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { BarkCardBack, BarkCardView } from './BarkCard';
import { BARK_CARDS, barkCardInfo } from './cards';
import {
  bumpPile, bumpSeat, easeIn, easeOut, find, flip, glide, isCalm, linear, shakeTable, springy, travel,
  type Leg, type Point, type Pose, type Spot,
} from './motion';
import {
  addRing, addSplash, addTag, BOOM, CAST, CAST_IN, DEFUSE, endShow, GAIN_COLOR, LAND, landOnPile, NOPE, NOPE_HIT, PAW_TIME, pileTilt, reveal,
  runTable, seatSpot, tagSpot, useTable, type BoomShow, type CastShow, type DefuseShow, type FlyShow, type InsertShow, type PawShow, type ShuffleShow, type SplashShow,
} from './tableEngine';
import type { BarkCardKind } from './types';

// Alles, was über den Spieltisch von Bark & Boom fliegt. Die Ebene liegt fest über dem
// Fenster, alle Orte sind Bildschirmkoordinaten. Wann was fliegt, entscheidet tableEngine.ts.
// Eine Karte ist per CSS unsichtbar, bis ihre Bewegung sie an ihren Startplatz setzt:
// So blitzt sie nie vorher irgendwo auf.

type Props = { canNope: boolean; onNope: () => void; onPass: () => void };

export function TableShow(props: Props) {
  const shows = useTable((s) => s.shows);
  useEffect(runTable, []);

  return (
    <div className="bb-show">
      {shows.map((show) => {
        switch (show.type) {
          case 'cast': return <Cast key={show.id} show={show} {...props} />;
          case 'fly': return <Fly key={show.id} show={show} />;
          case 'defuse': return <Defuse key={show.id} show={show} />;
          case 'boom': return <Boom key={show.id} show={show} />;
          case 'insert': return <Insert key={show.id} show={show} />;
          case 'shuffle': return <Shuffle key={show.id} show={show} />;
          case 'paw': return <Paw key={show.id} show={show} />;
          case 'tag': return (
            <div
              key={show.id} className={cn('bb-tag', show.big && 'bb-tag-big')} aria-hidden
              style={{ left: show.at.x, top: show.at.y, '--tag': show.color } as CSSProperties}
              onAnimationEnd={() => endShow(show.id)}
            >
              <TagText textKey={show.key} card={show.card} />
            </div>
          );
          case 'splash': return <Splash key={show.id} show={show} />;
          case 'ring': return <Ring key={show.id} at={show.at} color={show.color} onEnd={() => endShow(show.id)} />;
        }
      })}
    </div>
  );
}

function TagText({ textKey, card }: { textKey?: string; card?: BarkCardKind }) {
  const t = useT();
  return textKey ? t(textKey as TranslationKey) : card ? `✗ ${barkCardInfo(card, t).name}` : '✗';
}

function Splash({ show }: { show: SplashShow }) {
  const t = useT();
  return (
    <div
      className={cn('bb-splash', `bb-splash-${show.tone}`)}
      aria-hidden
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) endShow(show.id);
      }}
    >
      <div className="bb-splash-veil" />
      <div className="bb-splash-band">
        <span className="bb-splash-word">{t(show.key as TranslationKey)}</span>
      </div>
    </div>
  );
}

const Ring = ({ at, color, onEnd }: { at: Point; color: string; onEnd?: () => void }) => (
  <i className="bb-ring" style={{ left: at.x, top: at.y, '--glow': color } as CSSProperties} onAnimationEnd={onEnd} />
);

const byRef = <T,>(list: RefObject<(T | null)[]>, i: number) => (el: T | null) => { list.current[i] = el; };

// Eine fliegende Karte: außen Ort und Größe, innen das Umdrehen. kind fehlt: Man sieht
// von beiden Seiten nur die Rückseite
function Flyer({ kind, variant = 0, size, flyer, turner, className }: {
  kind?: BarkCardKind; variant?: number; size: number; className?: string;
  flyer: (el: HTMLDivElement | null) => void; turner?: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={flyer} className={cn('bb-fly', className)} style={{ fontSize: size }} aria-hidden>
      <i className="bb-fly-shadow" />
      <div ref={turner} className="bb-fly-turn">
        {kind ? <BarkCardView kind={kind} variant={variant} /> : <BarkCardBack />}
        <BarkCardBack className="bb-fly-back" />
      </div>
    </div>
  );
}

// ---------- Ausgespielte Karte(n) in der Tischmitte ----------

const restPose = (hub: Spot, i: number, count: number): Pose => {
  const side = i - (count - 1) / 2;
  return { x: hub.x + side * 2.6 * hub.size, y: hub.y + side * side * 0.35 * hub.size, s: 1, r: side * 9 };
};
const nopePose = (hub: Spot, i: number): Pose => {
  const yup = i % 2 === 1;
  return { x: hub.x + (yup ? 0.9 : -0.6) * hub.size, y: hub.y + (yup ? 0.35 : -0.25) * hub.size, s: 0.94, r: yup ? 11 : -12 };
};

function Cast({ show, canNope, onNope, onPass }: Props & { show: CastShow }) {
  const t = useT();
  const { hub, pending, victimAt } = show;
  const count = pending.cards.length;
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const turns = useRef<(HTMLDivElement | null)[]>([]);
  const nopes = useRef<(HTMLDivElement | null)[]>([]);
  const stack = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(0);
  const hits = Math.max(landed, show.nopes.filter((n) => n.still).length); // so viele Nopes liegen schon
  const cancelled = hits % 2 === 1;
  const glow = cancelled ? '#ff3b5c' : hits > 0 ? '#34c77b' : BARK_CARDS[pending.cards[0].kind].color;

  // Vom Platz des Spielers in die Mitte: kurz anheben, im Bogen gleiten, federnd ankommen
  useLayoutEffect(() => {
    const runs = cards.current.slice(0, count).flatMap((el, i) => {
      if (!el) return [];
      const rest = restPose(hub, i, count);
      if (show.still) return [travel(el, { ...rest, o: 0 }, [{ to: rest, ms: 200 }])];
      const from = show.from[i];
      const s = from.size / hub.size;
      const start: Pose = { x: from.x, y: from.y, s, r: 0 };
      const up = hub.y < from.y ? -1 : 1;
      const delay = i * CAST.stagger;
      const run = travel(el, start, [
        { to: { ...start, y: from.y + up * 10, s: s * 1.22, r: show.own ? -4 : 6 }, ms: CAST.pick, ease: easeOut },
        { to: { ...rest, s: 1.06, r: rest.r + 2.5 }, ms: CAST.fly, bend: 0.2, lift: 0.05 },
        { to: rest, ms: CAST.settle, ease: easeOut },
      ], delay);
      const turn = turns.current[i];
      return turn && !show.own ? [run, flip(turn, 180, 0, delay + CAST.pick + 110, 400)] : [run];
    });
    return () => runs.forEach((run) => run.cancel());
    // Gemessen und gestartet wird genau einmal, spätere Stände ändern nur die Nopes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hit = (n: number) => {
    setLanded((h) => Math.max(h, n));
    shakeTable(1);
    stack.current?.animate(
      [{ transform: 'none' }, { transform: 'translateY(7px) scale(0.96) rotate(-1.5deg)', offset: 0.25 }, { transform: 'translateY(-3px) scale(1.015) rotate(0.6deg)', offset: 0.6 }, { transform: 'none' }],
      { duration: 340, easing: 'ease-out' },
    );
  };

  // Aufgelöst: Die Karten gleiten auf den Ablagestapel. Gestoppt: Sie zittern rot und
  // trudeln vom Tisch, nur die Nope! landet auf dem Stapel
  const { exit } = show;
  useLayoutEffect(() => {
    if (!exit) return;
    const pile = find('[data-discard-pile]') ?? exit.pile; // der Tisch ist hier schon neu gezeichnet
    const s = pile.size / hub.size;
    const runs: Animation[] = [];
    let open = 0;
    const finish = (run: Animation, landed?: () => void) => {
      runs.push(run);
      open++;
      run.onfinish = () => {
        landed?.();
        if (--open === 0) endShow(show.id);
      };
    };
    const land = (el: HTMLDivElement, from: Pose, card: { id: number; kind: BarkCardKind }, delay: number) => {
      const to: Pose = { x: pile.x, y: pile.y, s, r: pileTilt(card.id) };
      finish(travel(el, from, [{ to, ms: LAND, bend: 0.16, lift: 0.06 }], delay), () => landOnPile(card));
    };
    pending.cards.forEach((card, i) => {
      const el = cards.current[i];
      if (!el) return;
      const rest = restPose(hub, i, count);
      if (!exit.cancelled) return land(el, rest, card, i * 80);
      const away = pile.x > hub.x ? -1 : 1; // weg vom Stapel
      const jolt = (x: number, r: number, ms = 45): Leg => ({ to: { ...rest, x: rest.x + x, r: rest.r + r }, ms, ease: linear });
      finish(travel(el, rest, [
        jolt(-9, -3), jolt(9, 3), jolt(-8, -3), jolt(7, 2), jolt(0, 0),
        { to: { x: hub.x + away * (hub.size * 9 + i * 30), y: hub.y - hub.size * 1.5, s: 0.72, r: away * (150 + i * 40) }, ms: 300, ease: easeOut, bend: 0.1 },
        { to: { x: hub.x + away * (hub.size * 13 + i * 40), y: hub.y + hub.size * 9, s: 0.42, r: away * (330 + i * 60), o: 0 }, ms: 330, ease: easeIn },
      ], i * 40));
    });
    show.nopes.forEach((_, i) => {
      const el = nopes.current[i];
      const last = i === show.nopes.length - 1;
      const top = useGame.getState().bark?.discardTop;
      const id = last && top?.kind === 'nope' ? top.id : -(pending.cards[0].id * 10 + i);
      if (el) land(el, nopePose(hub, i), { id, kind: 'nope' }, (exit.cancelled ? 330 : count * 80) + i * 80);
    });
    if (!open) endShow(show.id);
    return () => runs.forEach((run) => run.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exit]);

  const detail =
    pending.action === 'pair' ? <NamedText k="bark.pendingDetailPair" seat={pending.target} />
      : pending.action === 'favor' ? <NamedText k="bark.pendingDetailFavor" seat={pending.target} />
        : pending.action === 'triple' && pending.wanted
          ? <NamedText k="bark.pendingDetailTriple" seat={pending.target} wanted={pending.wanted} />
          : pending.action === 'five' && pending.wanted
            ? <NamedText k="bark.pendingDetailFive" seat={pending.actor} wanted={pending.wanted} /> : null;
  const half = hub.size * 4.9;
  // Der Funkenbogen fliegt nach der Landung und noch einmal, wenn ein YUP! die Karte rettet
  const beaming = !!victimAt && !show.leaving && !cancelled && !isCalm();

  return (
    <div className={cn('bb-cast', show.leaving && 'bb-cast-leaving', cancelled && 'bb-cast-cancelled')} style={{ '--glow': glow } as CSSProperties}>
      <i className={cn('bb-cast-aura', show.still && 'bb-cast-aura-still')} style={{ left: hub.x, top: hub.y, fontSize: hub.size }} />
      {beaming && (
        <Beam
          key={hits} from={hub} to={victimAt} color={glow} seat={show.victim}
          delay={hits || show.still ? 180 : CAST_IN + (count - 1) * CAST.stagger - 60}
        />
      )}
      <div className="bb-cast-who" style={{ left: hub.x, top: Math.max(44, hub.y - half - 12) }}>
        <Person seat={pending.actor} />
        {show.victim >= 0 && <><ArrowRight className="bb-cast-arrow" /><Person seat={show.victim} /></>}
      </div>
      <div ref={stack} className="bb-cast-stack" style={{ transformOrigin: `${hub.x}px ${hub.y}px` }}>
        {pending.cards.map((card, i) => (
          <Flyer key={card.id} kind={card.kind} variant={card.id} size={hub.size} flyer={byRef(cards, i)} turner={byRef(turns, i)} className="bb-cast-card" />
        ))}
        {show.nopes.map((nope, i) => (
          <NopeCard
            key={i} index={i} hub={hub} nope={nope} gone={!!exit} covered={i < hits - 1}
            flyer={byRef(nopes, i)} onHit={() => hit(i + 1)}
          />
        ))}
      </div>

      <div className="bb-cast-below" style={{ left: hub.x, top: hub.y + half + 14 }}>
        {detail}
        {canNope && !show.leaving && (
          <div className="bb-nope-actions">
            <button type="button" className="bb-nope-btn" onClick={onNope}>
              <Ban className="size-5" />
              {pending.nopes % 2 === 1 ? t('bark.yupBtn') : t('bark.nopeBtn')}
            </button>
            <Button variant="secondary" size="lg" onClick={onPass}><Check className="size-4" /> {t('bark.passBtn')}</Button>
          </div>
        )}
      </div>
    </div>
  );
}

// Eine Nope! (jede zweite ist ein YUP!) fliegt vom Platz ihres Spielers hoch über den
// Tisch und knallt schräg auf den Stapel
function NopeCard({ index, hub, nope, gone, covered, flyer, onHit }: {
  index: number; hub: Spot; nope: CastShow['nopes'][number]; gone: boolean; covered: boolean;
  flyer: (el: HTMLDivElement | null) => void; onHit: () => void;
}) {
  const t = useT();
  const yup = index % 2 === 1;
  const { still } = nope;
  const el = useRef<HTMLDivElement | null>(null);
  const turn = useRef<HTMLDivElement | null>(null);
  const [down, setDown] = useState(still);
  const rest = nopePose(hub, index);

  useLayoutEffect(() => {
    if (!el.current) return;
    if (still) {
      const run = travel(el.current, { ...rest, o: 0 }, [{ to: rest, ms: 200 }]);
      return () => run.cancel();
    }
    const { from } = nope;
    const s = from.size / hub.size;
    const start: Pose = { x: from.x, y: from.y, s, r: 0 };
    const runs = [travel(el.current, start, [
      { to: { ...start, y: from.y + (hub.y < from.y ? -12 : 12), s: s * 1.3, r: -rest.r }, ms: NOPE.pick, ease: easeOut },
      { to: { x: rest.x, y: rest.y - hub.size * 1.4, s: 1.34, r: rest.r * 0.2 }, ms: NOPE.fly, bend: 0.26 },
      { to: { ...rest, s: 0.86 }, ms: NOPE.slam, ease: easeIn },
      { to: rest, ms: NOPE.settle, ease: springy },
    ])];
    if (turn.current && !nope.own) runs.push(flip(turn.current, 180, 0, NOPE.pick + 60, 300));
    const timer = setTimeout(() => { setDown(true); onHit(); }, NOPE_HIT);
    return () => { clearTimeout(timer); runs.forEach((run) => run.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stamped = down && !gone && !covered;
  return (
    <>
      {down && !still && <Ring at={rest} color={yup ? '#34c77b' : '#ff3b5c'} />}
      <Flyer kind="nope" variant={index + nope.seat} size={hub.size} turner={(x) => { turn.current = x; }} flyer={(x) => { el.current = x; flyer(x); }} />
      {stamped && (
        <div className="bb-stamp" data-yup={yup || undefined} style={{ left: rest.x, top: rest.y, fontSize: hub.size }}>
          <span className="bb-stamp-word">{yup ? t('bark.fx.yup') : t('bark.fx.nope')}</span>
          <span className="bb-stamp-by"><Person seat={nope.seat} /></span>
        </div>
      )}
    </>
  );
}

function useName() {
  const t = useT();
  const players = useGame((s) => s.players);
  const you = useGame((s) => s.bark?.you);
  return (seat: number) => (seat === you ? t('common.you') : (players[seat]?.name ?? t('common.someone')));
}

function Person({ seat }: { seat: number }) {
  const player = useGame((s) => s.players[seat]);
  const nameOf = useName();
  return (
    <span className="bb-person">
      {player && <Avatar avatar={player.isBot ? player.avatar : resolveAvatar(player.id, player.avatar)} name={player.name} className="size-6" />}
      <span>{nameOf(seat)}</span>
    </span>
  );
}

function NamedText({ k, seat, wanted }: { k: 'bark.pendingDetailPair' | 'bark.pendingDetailFavor' | 'bark.pendingDetailTriple' | 'bark.pendingDetailFive'; seat: number; wanted?: BarkCardKind }) {
  const t = useT();
  const nameOf = useName();
  return <p className="bb-cast-detail">{t(k, { target: nameOf(seat), wanted: wanted ? barkCardInfo(wanted, t).name : '' })}</p>;
}

// Funkenschweif auf einem Bogen zum Ziel. Kommt er an, zuckt der Platz
const BEAM_TIME = 520;
const BEAM_DOTS = 16;

function Beam({ from, to, color, seat, delay }: { from: Point; to: Point; color: string; seat: number; delay: number }) {
  useEffect(() => {
    const timer = setTimeout(() => { bumpSeat(seat, color); addRing(to, color); }, delay + BEAM_TIME - 40);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const bend = { x: (from.x + to.x) / 2 + (to.y - from.y) * 0.22, y: (from.y + to.y) / 2 - (to.x - from.x) * 0.22 };
  const path = `path("M${from.x} ${from.y} Q${bend.x} ${bend.y} ${to.x} ${to.y}")`;
  return Array.from({ length: BEAM_DOTS }, (_, i) => {
    const size = 22 * (1 - i / (BEAM_DOTS + 3));
    return (
      <i
        key={i} className="bb-beam"
        style={{
          width: size, height: size, offsetPath: path, background: i < 3 ? '#fff' : color,
          animationDuration: `${BEAM_TIME}ms`, animationDelay: `${delay + i * 14}ms`,
        }}
      />
    );
  });
}

// ---------- Einzelne Karte von A nach B: ziehen, klauen, abgeben ----------

const FLY_SIZE = 19; // größte Größe unterwegs, damit die Schrift scharf bleibt

function Fly({ show }: { show: FlyShow }) {
  const { from, toSeat, hand, delay, ms } = show;
  const el = useRef<HTMLDivElement | null>(null);
  const turn = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!el.current || !turn.current) return;
    // Die eigene Hand ist jetzt neu gezeichnet, der Platz der Karte steht fest
    const slot = hand === undefined ? null : document.querySelector(`[data-hand-card="${hand}"]`);
    const spot = (hand === undefined ? null : find(`[data-hand-card="${hand}"]`)) ?? seatSpot(toSeat);
    let tilt = 0;
    if (slot) {
      const m = new DOMMatrix(getComputedStyle(slot).transform);
      tilt = (Math.atan2(m.b, m.a) * 180) / Math.PI;
    }
    const s0 = from.size / FLY_SIZE;
    const s1 = spot.size / FLY_SIZE;
    const lift = Math.max(0, 1 - (s0 + s1) / 2);
    const across = Math.abs(spot.y - from.y) < 60; // zwischen zwei Mitspielern weit über den Tisch
    // Eine eigene Karte liegt bis zum Abflug sichtbar da, eine fremde taucht erst dann auf
    const start: Pose = { x: from.x, y: from.y, s: s0, r: 0, o: delay && !show.faceFrom ? 0 : 1 };
    const pick = 110;
    const settle = slot ? 110 : 0;
    const runs = [travel(el.current, start, [
      { to: { ...start, y: from.y - 12, s: s0 * 1.12, r: -5, o: 1 }, ms: pick, ease: easeOut },
      { to: { x: spot.x, y: spot.y, s: s1 * (slot ? 1.08 : 1), r: slot ? tilt + 3 : 14 }, ms: ms - pick - settle, bend: across ? 0.8 : 0.2, lift },
      ...(slot ? [{ to: { x: spot.x, y: spot.y, s: s1, r: tilt }, ms: settle, ease: easeOut }] : []),
    ], delay)];
    const [a, b] = [show.faceFrom ? 0 : 180, show.faceTo ? 0 : 180];
    runs.push(flip(turn.current, a, b, delay + pick + 80, ms - pick - settle - 160));
    runs[0].onfinish = () => {
      if (hand !== undefined) reveal(hand);
      bumpSeat(toSeat, GAIN_COLOR);
      if (show.tag) addTag({ at: tagSpot(toSeat), key: show.tag, color: '#c457b8' });
      endShow(show.id);
    };
    return () => runs.forEach((run) => run.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Flyer kind={show.kind} variant={show.hand ?? 0} size={FLY_SIZE} flyer={(x) => { el.current = x; }} turner={(x) => { turn.current = x; }} className="bb-fly-gold" />;
}

// ---------- Boom Pup ----------

// Beide Auftritte fangen gleich an: Der Boom Pup kommt vom Nachziehstapel und deckt sich auf
const PUP_IN = 650;
const pupIn = (deck: Spot, hub: Spot): [Pose, Leg[]] => {
  const start: Pose = { x: deck.x, y: deck.y, s: deck.size / hub.size, r: 0 };
  return [start, [
    { to: { ...start, y: deck.y - 14, s: start.s * 1.1, r: -5 }, ms: 110, ease: easeOut },
    { to: { x: hub.x, y: hub.y, s: 1.05, r: 3 }, ms: PUP_IN - 110, bend: 0.18 },
  ]];
};
const rattle = (hub: Spot, ms: number, s: number): Leg[] => {
  const n = Math.round(ms / 45);
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 1) / n;
    return { to: { x: hub.x + (i % 2 ? 5 : -5) * k, y: hub.y, s: 1.05 + (s - 1.05) * k, r: (i % 2 ? 4 : -4) * k }, ms: ms / n, ease: linear };
  });
};

function Boom({ show }: { show: BoomShow }) {
  const t = useT();
  const nameOf = useName();
  const { hub, deck, still } = show;
  const you = useGame((s) => s.bark?.you) === show.seat;
  const el = useRef<HTMLDivElement | null>(null);
  const turn = useRef<HTMLDivElement | null>(null);
  const [bang, setBang] = useState(still);

  useLayoutEffect(() => {
    if (!el.current || !turn.current) return;
    const rest: Pose = { x: hub.x, y: hub.y, s: 1, r: -4 };
    if (still) {
      const run = travel(el.current, { ...rest, o: 0 }, [{ to: rest, ms: 200 }]);
      return () => run.cancel();
    }
    const [start, legs] = pupIn(deck, hub);
    const runs = [
      travel(el.current, start, [
        ...legs,
        ...rattle(hub, BOOM.bang - PUP_IN, 1.2),
        { to: { ...rest, s: 1.4 }, ms: 90, ease: easeOut },
        { to: rest, ms: 260, ease: springy },
        { to: rest, ms: BOOM.leave - BOOM.bang - 350 },
        { to: { x: deck.x, y: deck.y, s: deck.size / hub.size, r: 0 }, ms: BOOM.end - BOOM.leave, bend: 0.16 },
      ]),
      flip(turn.current, 180, 0, 220, 380),
      flip(turn.current, 0, 180, BOOM.leave + 40, BOOM.end - BOOM.leave - 120, 'forwards'),
    ];
    runs[0].onfinish = () => { bumpPile('[data-draw-pile]', 5); endShow(show.id); };
    const timer = setTimeout(() => {
      setBang(true);
      shakeTable(2.2);
      bumpSeat(show.seat, '#ff3b22');
      addRing(seatSpot(show.seat), '#ff3b22');
    }, BOOM.bang);
    return () => { clearTimeout(timer); runs.forEach((run) => run.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="bb-boom" style={{ '--glow': '#ff4b3e' } as CSSProperties}>
      <i className="bb-boom-veil" />
      {bang && !still && (
        <>
          <i className="bb-boom-flash" />
          <Ring at={hub} color="#ffb03a" />
          <Burst at={hub} count={26} reach={hub.size * 15} colors={['#ffd166', '#ff7b2e', '#ff3b22', '#fff']} />
        </>
      )}
      <Flyer kind="boom" size={hub.size} flyer={(x) => { el.current = x; }} turner={(x) => { turn.current = x; }} />
      {bang && (
        <div className={cn('bb-shout bb-shout-boom', !still && 'bb-shout-timed')} style={{ left: hub.x, top: hub.y + hub.size * 3.4, '--stay': `${BOOM.leave - BOOM.bang}ms` } as CSSProperties}>
          <span className="bb-shout-word">{t('bark.fx.boom')}</span>
          <span className="bb-shout-sub">{you ? t('bark.boomSubYou') : t('bark.boomSub', { name: nameOf(show.seat) })}</span>
        </div>
      )}
    </div>
  );
}

function Defuse({ show }: { show: DefuseShow }) {
  const t = useT();
  const nameOf = useName();
  const { hub, deck, from, seat, intoDeck } = show;
  const pup = useRef<HTMLDivElement | null>(null);
  const pupTurn = useRef<HTMLDivElement | null>(null);
  const rub = useRef<HTMLDivElement | null>(null);
  const rubTurn = useRef<HTMLDivElement | null>(null);
  const [calmed, setCalmed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const own = useGame((s) => s.bark?.you) === seat;

  useLayoutEffect(() => {
    if (!pup.current || !pupTurn.current || !rub.current || !rubTurn.current) return;
    const { size } = hub;
    const pile = find('[data-discard-pile]') ?? deck;
    const top = useGame.getState().bark?.discardTop;
    const leave = DEFUSE.end - DEFUSE.leave;

    // Der Boom Pup klappert, bis die Belly Rub ihn beruhigt. Danach geht er zu dem, der
    // ihn verstecken darf, oder gleich zurück in den Stapel
    const [start, legs] = pupIn(deck, hub);
    const aside: Pose = { x: hub.x - size * 2.5, y: hub.y, s: 0.95, r: -7 };
    const home = intoDeck ? deck : seatSpot(seat);
    const away: Pose = own && !intoDeck
      ? { x: hub.x, y: hub.y, s: 0.6, r: 0, o: 0 } // das eigene Fenster geht genau hier auf
      : { x: home.x, y: home.y, s: home.size / size, r: 0 };
    const runs = [
      travel(pup.current, start, [
        ...legs,
        ...rattle(hub, 400, 1.14),
        { to: aside, ms: DEFUSE.hit - PUP_IN - 400 },
        { to: { ...aside, y: aside.y + size * 0.25, s: 0.9 }, ms: 90, ease: easeOut },
        { to: aside, ms: 220, ease: springy },
        { to: aside, ms: DEFUSE.leave - DEFUSE.hit - 310 },
        { to: away, ms: leave, bend: 0.14 },
      ]),
      flip(pupTurn.current, 180, 0, 220, 380),
    ];
    if (!own || intoDeck) runs.push(flip(pupTurn.current, 0, 180, DEFUSE.leave + 60, leave - 200, 'forwards'));

    const s = from.size / size;
    const beside: Pose = { x: hub.x + size * 2.3, y: hub.y, s: 1, r: 8 };
    runs.push(travel(rub.current, { x: from.x, y: from.y, s, r: 0, o: own ? 1 : 0 }, [
      { to: { x: from.x, y: from.y - 10, s: s * 1.2, r: -6, o: 1 }, ms: 90, ease: easeOut },
      { to: { ...beside, y: beside.y - size * 0.8, s: 1.2, r: 2 }, ms: DEFUSE.hit - DEFUSE.rub - 180, bend: 0.22 },
      { to: { ...beside, s: 0.94 }, ms: 90, ease: easeIn },
      { to: beside, ms: 180, ease: springy },
      { to: beside, ms: DEFUSE.leave - DEFUSE.hit - 180 },
      { to: { x: pile.x, y: pile.y, s: pile.size / size, r: pileTilt(top?.id ?? 0) }, ms: leave - 60, bend: 0.16 },
    ], DEFUSE.rub));
    if (!own) runs.push(flip(rubTurn.current, 180, 0, DEFUSE.rub + 120, 300));
    runs[runs.length - (own ? 1 : 2)].onfinish = () => { if (top) landOnPile(top); };
    runs[0].onfinish = () => {
      if (intoDeck) bumpPile('[data-draw-pile]');
      endShow(show.id);
    };
    const timers = [
      setTimeout(() => { setCalmed(true); shakeTable(0.5); bumpSeat(seat, '#34c77b'); }, DEFUSE.hit),
      setTimeout(() => setLeaving(true), DEFUSE.leave),
    ];
    return () => { timers.forEach(clearTimeout); runs.forEach((run) => run.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn('bb-boom', calmed && 'bb-boom-calmed', leaving && 'bb-boom-leaving')}>
      <i className="bb-boom-veil" />
      {calmed && (
        <>
          <Ring at={hub} color="#34c77b" />
          <Burst at={hub} count={16} reach={hub.size * 11} colors={['#82f0b5', '#ff9bb0', '#fff', '#ffd166']} hearts />
        </>
      )}
      <Flyer kind="boom" size={hub.size} flyer={(x) => { pup.current = x; }} turner={(x) => { pupTurn.current = x; }} />
      <Flyer kind="defuse" size={hub.size} flyer={(x) => { rub.current = x; }} turner={(x) => { rubTurn.current = x; }} />
      {calmed && !leaving && (
        <div className="bb-shout bb-shout-defuse" style={{ left: hub.x, top: hub.y + hub.size * 4.2 }}>
          <span className="bb-shout-word">{t('bark.fx.defuse')}</span>
          <span className="bb-shout-sub">{nameOf(seat)}</span>
        </div>
      )}
    </div>
  );
}

// Funken oder Herzen, die auseinanderfliegen
function Burst({ at, count, reach, colors, hearts = false }: { at: Point; count: number; reach: number; colors: string[]; hearts?: boolean }) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
    const far = reach * (0.55 + ((i * 7) % 10) / 20);
    const color = colors[i % colors.length];
    return (
      <i
        key={i} className={hearts ? 'bb-burst bb-burst-heart' : 'bb-burst'}
        style={{
          left: at.x, top: at.y, color, '--bx': `${Math.cos(angle) * far}px`, '--by': `${Math.sin(angle) * far}px`,
          '--turn': `${(i % 2 ? 1 : -1) * (hearts ? 25 : 200)}deg`, animationDelay: `${(i % 4) * 25}ms`,
        } as CSSProperties}
      >
        {hearts && (i % 2 ? <Heart fill="currentColor" /> : <PawPrint fill="currentColor" />)}
      </i>
    );
  });
}

// Der Boom Pup wird zurückgeschoben: erst neben den Stapel, dann seitlich hinein. Was
// schon im Stapel steckt, wird abgeschnitten, sonst läge die Karte obenauf
function Insert({ show }: { show: InsertShow }) {
  const { from, deck } = show;
  const el = useRef<HTMLDivElement | null>(null);
  const cut = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!el.current || !cut.current) return;
    const width = deck.size * 7;
    const side = deck.x > width * 1.8 ? -1 : 1;
    const start: Pose = { x: from.x, y: from.y, s: Math.max(0.5, from.size / deck.size), r: 0 };
    const beside: Pose = { x: deck.x + side * width * 1.08, y: deck.y, s: 1, r: 0 };
    const [there, wait, slide] = [600, 160, 460];
    // Von dem Moment an, in dem sie den Rand des Stapels berührt, wächst der Schnitt genau
    // so schnell wie der Weg. Die Zugabe an den anderen Seiten lässt das Leuchten stehen
    const clip = (em: number) => ({ clipPath: side < 0 ? `inset(-3em ${em}em -3em -3em)` : `inset(-3em -3em -3em ${em}em)` });
    const free = slide * (1 - 1 / 1.08);
    const runs = [
      travel(el.current, start, [
        { to: { ...beside, r: side * 6 }, ms: there, bend: 0.2, lift: 0.3 },
        { to: beside, ms: wait, ease: easeOut },
        { to: { ...beside, x: deck.x }, ms: slide, ease: linear },
      ]),
      cut.current.animate([clip(0), clip(7)], { duration: slide - free, delay: there + wait + free, fill: 'forwards' }),
    ];
    runs[0].onfinish = () => { bumpPile('[data-draw-pile]', 6); addRing(deck, '#34c77b'); endShow(show.id); };
    return () => runs.forEach((run) => run.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={el} className="bb-fly" style={{ fontSize: deck.size }} aria-hidden>
      <div ref={cut} className="bb-insert-card"><BarkCardBack /></div>
    </div>
  );
}

// ---------- Mischen ----------

// Der Stapel teilt sich zweimal in zwei Hälften, die Karte für Karte ineinanderfallen
const HALF = 4;

function Shuffle({ show }: { show: ShuffleShow }) {
  const { deck } = show;
  const cards = useRef<(HTMLDivElement | null)[]>([]);

  useLayoutEffect(() => {
    const { size, x, y } = deck;
    const total = HALF * 2;
    const runs = cards.current.slice(0, total).flatMap((el, i) => {
      if (!el) return [];
      const side = i % 2 ? 1 : -1; // abwechselnd links und rechts: so greifen sie ineinander
      const level = Math.floor(i / 2);
      const base: Pose = { x, y: y - i * 0.6, s: 1, r: 0 };
      const split: Pose = { x: x + side * size * 4.3, y: y - size * 0.5 - level * size * 0.16, s: 1.04, r: side * 9 };
      const fall = 45 * i; // von unten nach oben
      const late = 45 * (total - 1 - i);
      const round: Leg[] = [
        { to: split, ms: 230, ease: easeOut },
        { to: split, ms: 40 + fall },
        { to: { ...base, r: side * -2 }, ms: 150, ease: easeIn },
        { to: base, ms: late + 30, ease: easeOut },
      ];
      return [travel(el, base, [...round, ...round])];
    });
    const last = runs.at(-1);
    if (!last) return endShow(show.id);
    last.onfinish = () => {
      bumpPile('[data-draw-pile]', 7);
      addTag({ at: { x, y: y - size * 6 }, key: 'bark.fx.shuffle', color: '#7c52e8' });
      endShow(show.id);
    };
    return () => runs.forEach((run) => run.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return Array.from({ length: HALF * 2 }, (_, i) => (
    <div key={i} ref={byRef(cards, i)} className="bb-fly" style={{ fontSize: deck.size }} aria-hidden><BarkCardBack /></div>
  ));
}

// ---------- Der Zug wandert weiter ----------

const PAWS = 5;

function Paw({ show }: { show: PawShow }) {
  const { from, to, seat } = show;
  const paws = useRef<(HTMLDivElement | null)[]>([]);
  const own = useGame((s) => s.bark?.you) === seat;

  useLayoutEffect(() => {
    const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 90;
    const runs = paws.current.slice(0, PAWS).flatMap((el, i) => (el ? [travel(el, { ...from, s: 0.4, r: turn, o: 0 }, [
      { to: { ...from, s: 1 - i * 0.13, r: turn, o: 1 - i * 0.2 }, ms: 90, ease: easeOut },
      { to: { ...to, s: 1 - i * 0.13, r: turn, o: 1 - i * 0.2 }, ms: PAW_TIME - 90, bend: 0.24, lift: 0.4, ease: glide },
      { to: { ...to, s: 0.3, r: turn, o: 0 }, ms: 100 },
    ], i * 60)] : []));
    const timer = setTimeout(() => {
      bumpSeat(seat, GAIN_COLOR);
      addRing(to, GAIN_COLOR);
      if (own) addSplash('bark.yourTurnPop', 'turn');
    }, PAW_TIME);
    const last = runs.at(-1);
    if (last) last.onfinish = () => endShow(show.id);
    return () => { clearTimeout(timer); runs.forEach((run) => run.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return Array.from({ length: PAWS }, (_, i) => (
    <div key={i} ref={byRef(paws, i)} className="bb-paw" aria-hidden><PawPrint fill="currentColor" /></div>
  ));
}
