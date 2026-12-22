export type BarkCardKind =
  | 'boom'
  | 'defuse'
  | 'nope'
  | 'attack'
  | 'skip'
  | 'favor'
  | 'shuffle'
  | 'future'
  | 'pug'
  | 'corgi'
  | 'shiba'
  | 'dachshund'
  | 'poodle';

export type BarkCard = {
  id: number;
  kind: BarkCardKind;
};

export type BarkPhase = 'turn' | 'nope' | 'favor' | 'insert' | 'boom' | 'done';
export type BarkNopeMode = 'off' | 'auto' | 'on';

export type BarkPending = {
  actor: number;
  action: 'attack' | 'skip' | 'favor' | 'shuffle' | 'future' | 'pair' | 'triple' | 'five';
  cards: BarkCard[];
  target: number;
  wanted?: BarkCardKind;
  nopes: number;
  lastActor: number;
  nopeActors?: number[];
  passedSeats?: number[];
};

export type BarkFeedEntry = {
  id: number;
  type:
    | 'play'
    | 'combo2'
    | 'combo3'
    | 'combo5'
    | 'nope'
    | 'yup'
    | 'cancelled'
    | 'draw'
    | 'future'
    | 'shuffle'
    | 'favor'
    | 'steal'
    | 'salvage'
    | 'demandHit'
    | 'demandMiss'
    | 'defuse'
    | 'insert'
    | 'insertShuffle'
    | 'boom'
    | 'win';
  actor: number;
  target?: number;
  card?: BarkCardKind;
  wanted?: BarkCardKind;
  count?: number;
  hit?: boolean;
};

export type BarkSeatView = {
  id: string;
  alive: boolean;
  auto: boolean;
  cards: number;
  elimOrder: number;
  defusesUsed: number;
  cardsPlayed: number;
  nopesPlayed: number;
  turnsDrawn: number;
};

export type BarkView = {
  kind: 'bark-boom';
  now: number;
  phase: BarkPhase;
  until: number;
  you: number;
  turn: number;
  turnsLeft: number;
  deckCount: number;
  bombsLeft: number;
  discardTop?: BarkCard;
  discardLen: number;
  discard?: BarkCard[];
  seats: BarkSeatView[];
  nopeMode: BarkNopeMode;
  canNope: boolean;
  hand?: BarkCard[];
  pending?: BarkPending;
  favorFrom: number;
  favorTo: number;
  insertSeat: number;
  boomSeat: number;
  peek?: BarkCard[];
  feed: BarkFeedEntry[];
  winner: number;
};
