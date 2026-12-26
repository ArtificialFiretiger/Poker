export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface Card {
  rank: Rank;
  suit: Suit;
  id: string;
}

export type Street = 'idle' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export type PlayerActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin';

export type HairStyle =
  | 'slick'
  | 'crop'
  | 'pompadour'
  | 'long'
  | 'bob'
  | 'curly'
  | 'buzz'
  | 'bald';

export type OutfitStyle =
  | 'suit'
  | 'tuxedo'
  | 'jacket'
  | 'hoodie'
  | 'waistcoat'
  | 'polo';

export type FacialHairStyle = 'none' | 'stubble' | 'beard' | 'mustache' | 'goatee';

export type EyewearStyle = 'none' | 'aviator' | 'classic' | 'round' | 'visor';

export type HeadwearStyle = 'none' | 'fedora' | 'cap' | 'cowboy' | 'beanie' | 'bandana';

export type ProtectorStyle = 'gold_coin' | 'lucky_die' | 'trophy' | 'emerald_chip' | 'horseshoe';

export type AvatarEmote =
  | 'idle'
  | 'think'
  | 'bet'
  | 'fold'
  | 'win'
  | 'check'
  | 'allin';

export interface AvatarConfig {
  displayName: string;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  accentColor: string;
  facialHair: FacialHairStyle;
  eyewear: EyewearStyle;
  eyewearColor: string;
  headwear: HeadwearStyle;
  headwearColor: string;
  protector: ProtectorStyle;
  headScale: number; // 0.92 - 1.08 subtle proportion tweak
  shoulderWidth: number; // 0.90 - 1.12
}

export type TableThemeId = 'emerald' | 'midnight' | 'crimson' | 'obsidian';

export interface TableTheme {
  id: TableThemeId;
  name: string;
  feltPrimary: string;
  feltEdge: string;
  feltAccent: string;
  railWood: string;
  leatherColor: string;
  trimMetal: string;
  carpetColor: string;
  lightTint: string;
  swatch: string;
}

export type DeckStyleId = 'classic_red' | 'royal_blue' | 'noir_gold' | 'emerald_crest';

export interface DeckStyle {
  id: DeckStyleId;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
}

export type MoodLightingId =
  | 'classic_brass'
  | 'candlelight'
  | 'broadcast_arena'
  | 'midnight_noir'
  | 'sunset_penthouse';

export interface MoodLightingPreset {
  id: MoodLightingId;
  name: string;
  description: string;
  swatch: string;
  backgroundHex: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  spotColor: string;
  spotIntensity: number;
  spotAngle: number;
  spotPenumbra: number;
  sconceEmissive: string;
  sconceIntensity: number;
  lampEmissive: string;
  lampIntensity: number;
  faceLightColor: string;
  faceLightIntensity: number;
  exposure: number;
}

export type OddsDisplayMode = 'off' | 'essential' | 'pro' | 'broadcast';

export interface OddsOptionPreset {
  id: OddsDisplayMode;
  name: string;
  description: string;
}

export interface DrawTag {
  label: string;
  outs: number;
}

export interface SeatEquity {
  winPct: number;
  tiePct: number;
}

export interface TableOddsSnapshot {
  heroWinPct: number;
  heroTiePct: number;
  heroLosePct: number;
  activeContenders: number;
  unknownOpponents: number;
  viewableCardCount: number;
  outs: number;
  drawTags: DrawTag[];
  nextCardHitPct: number;
  byRiverHitPct: number;
  potOddsRatio: string;
  potOddsPct: number;
  callVerdict: 'free' | 'plus_ev' | 'marginal' | 'minus_ev';
  spr: number;
  seatEquities: Record<number, SeatEquity>;
  isExact: boolean;
}

export type CameraPresetId = 'seat' | 'broadcast' | 'overhead' | 'rail' | 'avatar_studio';

export type AIPersonality = 'tag' | 'lag' | 'calling_station' | 'pro' | 'tricky';

export interface PlayerState {
  id: string;
  seatIndex: number; // 0 = Hero (bottom center), 1..5 clockwise
  name: string;
  isHuman: boolean;
  personality?: AIPersonality;
  avatar: AvatarConfig;
  stack: number;
  bet: number; // Current betting round contribution
  totalBet: number; // Total contribution in the hand
  cards: Card[];
  folded: boolean;
  allIn: boolean;
  busted: boolean;
  hasActed: boolean;
  lastActionText: string;
  lastActionKind?: PlayerActionType | 'blind' | 'winner';
  showCards: boolean;
  emote: AvatarEmote;
  handEvalLabel?: string;
}

export interface EvaluatedHand {
  category: number; // 0 High Card ... 9 Royal Flush
  name: string;
  tiebreak: number[]; // Descending ranks for exact comparison
  bestCards: Card[];
}

export interface SidePot {
  amount: number;
  eligibleIds: string[];
}

export interface HandWinner {
  playerId: string;
  name: string;
  amount: number;
  handName: string;
  cards: Card[];
}

export interface LogEntry {
  id: number;
  street: Street;
  text: string;
  tone: 'neutral' | 'bet' | 'win' | 'fold';
}

export interface PlayerStats {
  handsPlayed: number;
  handsWon: number;
  biggestPot: number;
  netProfit: number;
  bankroll: number;
  showdownsWon: number;
}

export interface GameSnapshot {
  handNumber: number;
  street: Street;
  pot: number;
  sidePots: SidePot[];
  smallBlind: number;
  bigBlind: number;
  ante: number;
  blindLevel: number;
  handsUntilAnteUp: number;
  freezeoutStatus: 'active' | 'champion' | 'eliminated';
  heroFinishRank: number | null;
  dealerSeat: number;
  sbSeat: number;
  bbSeat: number;
  activeSeat: number; // -1 if none
  currentBet: number;
  minRaise: number;
  communityCards: Card[];
  players: PlayerState[];
  winners: HandWinner[];
  logs: LogEntry[];
  actionSeq: number;
  lastEvent?: {
    type: 'deal' | 'flop' | 'turn' | 'river' | 'bet' | 'check' | 'fold' | 'allin' | 'win' | 'showdown';
    seatIndex?: number;
    amount?: number;
    seq: number;
  };
}
