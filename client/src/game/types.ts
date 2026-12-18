// Wie auf dem Server, siehe game/view.go. Positionen zählen vom Startfeld des
// Besitzers aus: -1 ist zu Hause, 0 bis lap-1 die Rundstrecke, danach das Ziel.
// Zeiten sind Millisekunden nach der Uhr des Servers, 0 heißt "nicht gesetzt".

export type NumberKind = '1' | '2' | '3' | '4' | '5' | '6';
export type AbilityKind = 'stop' | 'shield' | 'trap' | 'lock' | 'joker' | 'thief' | 'echo';
export type CardKind = NumberKind | AbilityKind;
export type EventKind = 'nuke' | 'fog' | 'train' | 'trapRain' | 'tornado' | 'chest' | 'crown' | 'quickdraw' | 'potato';
export type BonusKind = 'goldenJoker' | 'superShield' | 'miniBomb' | 'swap' | 'bigStop';
export type ChaosKind = EventKind | BonusKind;

export type FigureView = { pos: number; to: number; walkAt: number; shieldUntil: number; shieldMs?: number; stopUntil: number; hidden?: boolean }; // hidden: im Nebel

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
  bonus: number; // Anzahl der Bonuskarten
};

export type HandCard = { id: number; kind: CardKind; from: number; lockedUntil: number };

export type GameView = {
  now: number;
  startAt: number;
  stepMs: number;
  refillMs: number;
  shieldMs: number;
  stoppedMs: number;
  lap: number;
  seats: SeatView[];
  you: number; // -1: Zuschauer
  hand: HandCard[];
  draw: number;
  last: CardKind | ''; // eigene zuletzt gespielte Karte, die wiederholt Echo
  traps: { field: number; owner: number }[];
  winner: number; // -1, solange gespielt wird
  ranking: number[];
  bonus: { id: number; kind: BonusKind }[]; // eigene Bonuskarten
  chaos: ChaosView | null; // null, bis der Chaos-Stapel kommt
  freeze?: { at: number; until: number }; // nur solange das Spiel steht, Server-Zeit
};

// Chaos-Stapel, siehe game/chaos.go
type Timed = { until: number; total: number };
type Holder = Timed & { seat: number; figure: number; hop: number };
export type ChaosView = {
  stage: '' | 'arriving' | 'ready';
  arriveAt: number;
  pile: number;
  gapFrom: number;
  nextAt: number;
  shown: EventKind | '';
  showAt: number;
  active: EventKind | '';
  until: number;
  total: number;
  nuke: (Timed & { half: number; boom: boolean }) | null;
  fog: '' | 'on' | 'fading';
  train: { stations: number[]; leg: number; state: 'wait' | 'ride' | 'gone'; since: number; ms: number; riders: { seat: number; figure: number }[]; used: number[] } | null;
  drops: { id: number; field: number; at: number; ms: number }[];
  tornado: { phase: 'warn' | 'spin' | 'place' | 'calm'; since: number; ms: number; targets: { seat: number; figure: number; from: number; to: number }[] } | null;
  chest: (Timed & { field: number; opened: boolean }) | null;
  crown: Holder | null;
  potato: Holder | null;
  quickdraw: boolean;
  bombs: (Timed & { id: number; field: number })[];
  golds: (Timed & { id: number; seat: number; figure: number })[];
  riding: { seat: number; figure: number }[];
  seen?: number[];
};

export type GameEvent = {
  type: 'played' | 'landed' | 'captured' | 'blocked' | 'trapped' | 'trapBroken' | 'unstopped' | 'sentHome' | 'goal' | 'refill' | 'newHand' | 'unshielded' | 'win'
    | 'chaosArrive' | 'chaosDraw' | 'chaosStart' | 'chaosEnd' | 'chaosFizzle' | 'blown' | 'nukeBoom' | 'boom' | 'poof' | 'boarded' | 'trainMoves' | 'tornado'
    | 'chestOpened' | 'bonus' | 'crownStolen' | 'crownLost' | 'potatoPassed' | 'potatoLost' | 'swapped';
  seat: number;
  victim: number;
  figure: number;
  card?: CardKind | ChaosKind | ''; // bei bonus nur für den Empfänger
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
const CARD_KINDS = new Set<string>(['1', '2', '3', '4', '5', '6', 'stop', 'shield', 'trap', 'lock', 'joker', 'thief', 'echo']);
export const isCardKind = (kind: string): kind is CardKind => CARD_KINDS.has(kind);
export const numberOf = (kind: CardKind) => Number(kind) || 0;
