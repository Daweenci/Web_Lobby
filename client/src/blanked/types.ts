export type BlankedPhase = 'pick' | 'judge' | 'reveal' | 'done';

export type BlackCard = {
  id: number;
  text: string;
  pick: number;
};

export type WhiteCard = {
  id: number;
  text: string;
};

export type BlankedEntry = {
  index: number;
  cards: WhiteCard[];
  seat: number; // -1 in judge phase (anonymous), seat index in reveal/done
  winner: boolean;
};

export type BlankedSeat = {
  id: string;
  score: number;
  submitted: boolean;
  redrawVote: boolean;
  auto: boolean;
};

export type WinRecord = {
  round: number;
  black: BlackCard;
  cards: WhiteCard[];
  winner: number;
  judge: number;
};

export type BlankedView = {
  kind: 'blanked';
  now: number;
  until: number;
  round: number;
  phase: BlankedPhase;
  winScore: number;
  judge: number;
  you: number;
  black: BlackCard;
  hand?: WhiteCard[];
  mySubmitted?: WhiteCard[];
  entries?: BlankedEntry[];
  seats: BlankedSeat[];
  redrawUsed: boolean;
  redrawCount: number;
  winner: number;
  highlights?: WinRecord[];
};
