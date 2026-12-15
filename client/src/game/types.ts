// Wie auf dem Server, siehe game/view.go. Positionen zählen vom Startfeld des
// Besitzers aus: -1 ist zu Hause, 0 bis lap-1 die Rundstrecke, danach das Ziel.
// Zeiten sind Millisekunden nach der Uhr des Servers, 0 heißt "nicht gesetzt".

export type NumberKind = '1' | '2' | '3' | '4' | '5' | '6';
export type AbilityKind = 'stop' | 'shield' | 'trap' | 'lock' | 'joker' | 'thief' | 'echo';
export type CardKind = NumberKind | AbilityKind;

export type FigureView = { pos: number; to: number; walkAt: number; shieldUntil: number };

export type SeatView = {
  id: string;
  start: number;
  auto: boolean;
  figures: FigureView[];
  cards: number;
  lockedUntil: number;
  refillAt: number;
  captures: number;
  played: number;
};

export type HandCard = { id: number; kind: CardKind; from: number; lockedUntil: number };

export type GameView = {
  now: number;
  startAt: number;
  stepMs: number;
  refillMs: number;
  shieldMs: number;
  lap: number;
  seats: SeatView[];
  you: number; // -1: Zuschauer
  hand: HandCard[];
  draw: number;
  last: CardKind | ''; // eigene zuletzt gespielte Karte, die wiederholt Echo
  traps: { field: number; owner: number }[];
  winner: number; // -1, solange gespielt wird
  ranking: number[];
};

export type GameEvent = {
  type: 'played' | 'landed' | 'captured' | 'blocked' | 'trapped' | 'sentHome' | 'goal' | 'refill' | 'newHand' | 'unshielded' | 'win';
  seat: number;
  victim: number;
  figure: number;
  card?: CardKind;
  value?: number;
  as?: CardKind; // bei Echo die wiederholte Karte
  from: number;
  to: number;
};

export type LoggedEvent = GameEvent & { id: number };

export type GamePlayer = { id: string; name: string; avatar: string; isBot: boolean };

// Eine ausgespielte Karte, siehe Move in game/play.go
export type Move = { card: number; seat?: number; figure?: number; field?: number; value?: number };

export const HOME = -1;

// Wie eine Karte wirkt. Echo wirkt wie die zuletzt gespielte, null: noch keine
export const effectOf = (view: GameView, kind: CardKind): CardKind | null =>
  kind === 'echo' ? view.last || null : kind;
export const numberOf = (kind: CardKind) => Number(kind) || 0;
