import { useState } from 'react';
import { useT } from '@/i18n';
import { SEAT_COLORS } from './colors';
import { Effects } from './Effects';
import { armOf, backAngle, BOARD, fieldOf, goalFields, pointOf, ringFields, ringIndex, yardFields } from './geometry';
import { Piece } from './Piece';
import { hasTrap, isTaken, threatsOf } from './rules';
import { Springboard } from './Springboard';
import { ThreatMark } from './ThreatMark';
import { HOME, type GameView } from './types';
import { Way } from './Way';

// Was gerade angeklickt werden kann, hängt von der gewählten Karte ab
export type Aim = {
  figures: { seat: number; figure: number; to: number | null }[];
  fields: boolean; // freie Felder der Rundstrecke, für das Sprungbrett
};

type BoardProps = {
  view: GameView;
  aim: Aim;
  onFigure: (seat: number, figure: number) => void;
  onField: (field: number) => void;
};

const FIELD_RADIUS = 41;
const GOAL_RADIUS = 38; // Zielfelder stehen enger

// Was der Chaos-Stapel für Fallen sperrt: Bahnhöfe, die Truhe und im Nebel alles, was man nicht sieht
function trapAllowed(view: GameView, field: number) {
  const c = view.chaos;
  if (!c) return true;
  if (c.train?.stations.includes(field) || (c.chest && !c.chest.opened && c.chest.field === field)) return false;
  return !c.seen || c.seen.includes(field);
}
const NEUTRAL_TRAP = '#7c8597'; // Fallen ohne Besitzer, etwa aus dem Fallenregen

export function Board({ view, aim, onFigure, onField }: BoardProps) {
  const t = useT();
  const [hovered, setHovered] = useState('');
  const key = (seat: number, figure: number) => `${seat}-${figure}`;
  const aimed = (seat: number, figure: number) => aim.figures.find((f) => f.seat === seat && f.figure === figure);

  const ownerOfArm = [0, 1, 2, 3].map((arm) => view.seats.findIndex((_, seat) => armOf(view, seat) === arm));
  // Aus dem Haus geht es für alle aufs selbe Feld, eine davon steht für das ganze Haus
  const leaving = aim.figures.find((f) => f.to !== null && view.seats[f.seat].figures[f.figure].pos === HOME);
  const starts = new Map(view.seats.map((s, seat) => [ringIndex(view, s.start), seat]));
  // Im Nebel schickt der Server fremde Figuren, die man nicht sieht, als versteckt
  const pieces = view.seats.flatMap((s, seat) => s.figures.flatMap((f, figure) => (f.hidden ? [] : [{ seat, figure, walking: f.walkAt > 0 }])));
  pieces.sort((a, b) => Number(a.walking) - Number(b.walking)); // Laufende liegen oben

  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="game-board" role="img" aria-label={t('ludo.boardAria')}>
      <defs>
        <radialGradient id="game-field" cx=".35" cy=".3" r=".9">
          <stop offset="0" stopColor="#fffaf0" /><stop offset="1" stopColor="#d9ccb0" />
        </radialGradient>
        <radialGradient id="game-shield-fill" cx=".35" cy=".3" r=".75">
          <stop offset="0" stopColor="#e6f8ff" stopOpacity=".3" />
          <stop offset=".7" stopColor="#4fc0ff" stopOpacity=".3" />
          <stop offset="1" stopColor="#a6e6ff" stopOpacity=".85" />
        </radialGradient>
      </defs>

      {/* Der Weg unter den Feldern, damit man sieht, wie es weitergeht */}
      <path
        d={`M${ringFields.map((p) => `${p.x} ${p.y}`).join('L')}Z`}
        fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="30" strokeLinejoin="round"
      />
      <path
        d={`M${ringFields.map((p) => `${p.x} ${p.y}`).join('L')}Z`}
        fill="none" stroke="#c9a35a" strokeOpacity=".5" strokeWidth="5" strokeLinejoin="round"
      />

      {ownerOfArm.map((seat, arm) => (
        <g key={arm} style={{ color: seat < 0 ? '#67708a' : SEAT_COLORS[seat].main }} opacity={seat < 0 ? 0.45 : 1}>
          {yardFields(arm).map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r="46" fill="#000" opacity=".3" />
              <circle cx={p.x} cy={p.y} r="42" fill="currentColor" fillOpacity=".3" stroke="currentColor" strokeWidth="5" />
            </g>
          ))}
          {goalFields(arm).map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y + 4} r={GOAL_RADIUS} fill="#000" opacity=".35" />
              <circle cx={p.x} cy={p.y} r={GOAL_RADIUS} fill="currentColor" stroke="#f3dca4" strokeWidth="4" />
              <path d="m0-20 6 13 14 1-11 9 4 14-13-8-13 8 4-14-11-9 14-1z" fill="#fff" opacity=".4" transform={`translate(${p.x} ${p.y})`} />
            </g>
          ))}
        </g>
      ))}

      {ringFields.map((p, i) => {
        const seat = starts.get(i);
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y + 5} r={FIELD_RADIUS} fill="#000" opacity=".4" />
            <circle cx={p.x} cy={p.y} r={FIELD_RADIUS} fill={seat === undefined ? 'url(#game-field)' : SEAT_COLORS[seat].main} stroke={seat === undefined ? '#8c7546' : '#f3dca4'} strokeWidth="4" />
            <circle cx={p.x} cy={p.y} r={FIELD_RADIUS - 10} fill="none" stroke={seat === undefined ? '#8c7546' : '#fff'} strokeOpacity=".3" strokeWidth="3" />
            {seat !== undefined && (
              <path
                d="M-14-12 4 0-14 12M2-12 20 0 2 12" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"
                transform={`translate(${p.x} ${p.y}) rotate(${Math.floor(i / 10) * 90})`}
              />
            )}
          </g>
        );
      })}

      {/* Mitte. Sobald der Chaos-Stapel im Spiel ist, liegt er hier */}
      {!view.chaos?.stage && <g transform={`translate(${BOARD / 2} ${BOARD / 2})`}>
        <circle r="44" fill="#1a1e30" stroke="#c9a35a" strokeWidth="6" />
        <path d="m0-30 8 20 22 2-17 14 6 21L0 15l-19 12 6-21-17-14 22-2z" fill="#f3c65a" />
      </g>}

      {aim.fields && ringFields.map((_, i) => {
        const field = (i + view.seats[view.you].start + 10) % view.lap; // Umkehrung von ringIndex
        const p = ringFields[ringIndex(view, field)];
        if (isTaken(view, field) || hasTrap(view, field) || starts.has(i)) return null; // nicht auf Startfelder
        if (!trapAllowed(view, field)) return null;
        return (
          <circle
            key={i} cx={p.x} cy={p.y} r="46" className="game-pick-field" data-field={field}
            onClick={() => onField(field)}
          />
        );
      })}

      {leaving && (
        <rect
          className="game-pick-base" data-base x={yardFields(armOf(view, leaving.seat))[0].x - 75} y={yardFields(armOf(view, leaving.seat))[0].y - 90}
          width="260" height="275" rx="45" onClick={() => onFigure(leaving.seat, leaving.figure)}
          onPointerEnter={() => setHovered(key(leaving.seat, leaving.figure))} onPointerLeave={() => setHovered('')}
        />
      )}

      {/* Wo die Figuren ankommen würden. Das Ziel lässt sich genauso anklicken */}
      {aim.figures.map(({ seat, figure, to }) => {
        if (to === null || (to === 0 && figure !== leaving?.figure)) return null;
        const p = pointOf(view, seat, figure, to);
        const enemy = to < view.lap && isTaken(view, fieldOf(view, seat, to));
        const active = hovered === key(seat, figure);
        return (
          <g
            key={key(seat, figure)} transform={`translate(${p.x} ${p.y})`}
            className={active ? 'game-goal-mark game-goal-mark-active' : 'game-goal-mark'}
            onClick={() => onFigure(seat, figure)}
            onPointerEnter={() => setHovered(key(seat, figure))}
            onPointerLeave={() => setHovered('')}
          >
            <circle r="47" fill={enemy ? '#ff4b4b' : '#ffd166'} fillOpacity={active ? 0.55 : 0.2} stroke={enemy ? '#ff4b4b' : '#ffb703'} strokeWidth="7" strokeDasharray={active ? undefined : '14 9'} />
          </g>
        );
      })}

      {pieces.filter((p) => p.walking).map(({ seat, figure }) => (
        <Way key={`${key(seat, figure)}-${view.seats[seat].figures[figure].walkAt}`} view={view} seat={seat} figure={figure} />
      ))}

      {view.traps.map(({ field, owner }) => {
        const p = ringFields[ringIndex(view, field)];
        return (
          <g key={field} transform={`translate(${p.x} ${p.y})`} data-trap={field}>
            <Springboard angle={backAngle(view, field)} color={SEAT_COLORS[owner]?.main ?? NEUTRAL_TRAP} />
          </g>
        );
      })}

      {pieces.map(({ seat, figure }) => (
        <Piece
          key={key(seat, figure)}
          view={view} seat={seat} figure={figure}
          color={SEAT_COLORS[seat].main}
          selectable={aimed(seat, figure) !== undefined}
          onSelect={() => onFigure(seat, figure)}
          onHover={(hovering) => setHovered(hovering ? key(seat, figure) : '')}
        />
      ))}
      {threatsOf(view).map((t) => <ThreatMark key={`${key(t.seat, t.figure)}-${t.by}`} view={view} threat={t} />)}
      <Effects />
    </svg>
  );
}
