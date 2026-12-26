import type { Card, EvaluatedHand, Rank, Suit } from './types';

export const RANK_LABEL: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'T',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export const RANK_NAME: Record<Rank, string> = {
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

export function createShuffledDeck(): Card[] {
  const suits: Suit[] = ['s', 'h', 'd', 'c'];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (let r = 2; r <= 14; r++) {
      const rank = r as Rank;
      deck.push({ rank, suit, id: `${rank}${suit}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function compareHandScore(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreak[i] ?? 0;
    const bv = b.tiebreak[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function findStraightHigh(ranksDescUnique: number[]): number {
  if (ranksDescUnique.length < 5) return 0;
  for (let i = 0; i <= ranksDescUnique.length - 5; i++) {
    const hi = ranksDescUnique[i];
    if (
      ranksDescUnique[i + 1] === hi - 1 &&
      ranksDescUnique[i + 2] === hi - 2 &&
      ranksDescUnique[i + 3] === hi - 3 &&
      ranksDescUnique[i + 4] === hi - 4
    ) {
      return hi;
    }
  }
  // Wheel straight: A-5-4-3-2
  if (
    ranksDescUnique.includes(14) &&
    ranksDescUnique.includes(5) &&
    ranksDescUnique.includes(4) &&
    ranksDescUnique.includes(3) &&
    ranksDescUnique.includes(2)
  ) {
    return 5;
  }
  return 0;
}

function evaluateFive(cards: Card[]): EvaluatedHand {
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const rankCounts = new Map<number, number>();
  const suitCounts = new Map<Suit, number>();
  for (const c of sorted) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
    suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
  }
  const isFlush = suitCounts.size === 1;
  const uniqueRanks = Array.from(rankCounts.keys()).sort((a, b) => b - a);
  const straightHigh = findStraightHigh(uniqueRanks);

  if (isFlush && straightHigh === 14) {
    return {
      category: 9,
      name: 'Royal Flush',
      tiebreak: [14],
      bestCards: sorted,
    };
  }
  if (isFlush && straightHigh > 0) {
    return {
      category: 8,
      name: `Straight Flush (${RANK_NAME[straightHigh as Rank]} High)`,
      tiebreak: [straightHigh],
      bestCards: sorted,
    };
  }

  const groups = Array.from(rankCounts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  if (groups[0][1] === 4) {
    const quad = groups[0][0];
    const kicker = groups[1][0];
    return {
      category: 7,
      name: `Four of a Kind (${RANK_NAME[quad as Rank]}s)`,
      tiebreak: [quad, kicker],
      bestCards: sorted,
    };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    const trips = groups[0][0];
    const pair = groups[1][0];
    return {
      category: 6,
      name: `Full House (${RANK_NAME[trips as Rank]}s over ${RANK_NAME[pair as Rank]}s)`,
      tiebreak: [trips, pair],
      bestCards: sorted,
    };
  }
  if (isFlush) {
    const tb = sorted.map((c) => c.rank);
    return {
      category: 5,
      name: `Flush (${RANK_NAME[tb[0]]} High)`,
      tiebreak: tb,
      bestCards: sorted,
    };
  }
  if (straightHigh > 0) {
    return {
      category: 4,
      name: `Straight (${RANK_NAME[straightHigh as Rank]} High)`,
      tiebreak: [straightHigh],
      bestCards: sorted,
    };
  }
  if (groups[0][1] === 3) {
    const trips = groups[0][0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 3,
      name: `Three of a Kind (${RANK_NAME[trips as Rank]}s)`,
      tiebreak: [trips, ...kickers],
      bestCards: sorted,
    };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const hiPair = groups[0][0];
    const loPair = groups[1][0];
    const kicker = groups[2][0];
    return {
      category: 2,
      name: `Two Pair (${RANK_NAME[hiPair as Rank]}s & ${RANK_NAME[loPair as Rank]}s)`,
      tiebreak: [hiPair, loPair, kicker],
      bestCards: sorted,
    };
  }
  if (groups[0][1] === 2) {
    const pair = groups[0][0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 1,
      name: `Pair of ${RANK_NAME[pair as Rank]}s`,
      tiebreak: [pair, ...kickers],
      bestCards: sorted,
    };
  }
  const tb = sorted.map((c) => c.rank);
  return {
    category: 0,
    name: `High Card (${RANK_NAME[tb[0]]})`,
    tiebreak: tb,
    bestCards: sorted,
  };
}

export function evaluateBestHand(cards: Card[]): EvaluatedHand {
  if (cards.length <= 2) {
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    if (sorted.length === 2 && sorted[0].rank === sorted[1].rank) {
      return {
        category: 1,
        name: `Pocket ${RANK_NAME[sorted[0].rank]}s`,
        tiebreak: [sorted[0].rank],
        bestCards: sorted,
      };
    }
    return {
      category: 0,
      name: sorted.length ? `${RANK_NAME[sorted[0].rank]} High` : 'Waiting',
      tiebreak: sorted.map((c) => c.rank),
      bestCards: sorted,
    };
  }

  if (cards.length <= 5) {
    const padded = [...cards];
    const sorted = [...padded].sort((a, b) => b.rank - a.rank);
    if (padded.length === 5) return evaluateFive(padded);
    // For 3 or 4 cards (fallback display)
    const counts = new Map<number, number>();
    for (const c of sorted) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    if (groups[0][1] === 4) {
      return { category: 7, name: `Four ${RANK_NAME[groups[0][0] as Rank]}s`, tiebreak: [groups[0][0]], bestCards: sorted };
    }
    if (groups[0][1] === 3) {
      return { category: 3, name: `Trips (${RANK_NAME[groups[0][0] as Rank]}s)`, tiebreak: [groups[0][0]], bestCards: sorted };
    }
    if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
      return { category: 2, name: `Two Pair`, tiebreak: [groups[0][0], groups[1][0]], bestCards: sorted };
    }
    if (groups[0][1] === 2) {
      return { category: 1, name: `Pair of ${RANK_NAME[groups[0][0] as Rank]}s`, tiebreak: [groups[0][0]], bestCards: sorted };
    }
    return { category: 0, name: `${RANK_NAME[sorted[0].rank]} High`, tiebreak: sorted.map((c) => c.rank), bestCards: sorted };
  }

  let best: EvaluatedHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareHandScore(candidate, best) > 0) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best!;
}

/** Chen-inspired normalized pre-flop strength in [0..1] */
export function preflopStrength(c1: Card, c2: Card): number {
  const hi = Math.max(c1.rank, c2.rank);
  const lo = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const gap = hi - lo;

  const baseScore = (r: number) => {
    if (r === 14) return 10;
    if (r === 13) return 8;
    if (r === 12) return 7;
    if (r === 11) return 6;
    return r * 0.5;
  };

  let score = baseScore(hi);
  if (hi === lo) {
    score = Math.max(5, score * 2);
    if (hi >= 12) score += 2;
  } else {
    if (suited) score += 2;
    if (gap === 1) score += 0.5;
    else if (gap === 2) score -= 1;
    else if (gap === 3) score -= 2;
    else if (gap === 4) score -= 4;
    else if (gap >= 5) score -= 5;
    if (gap <= 2 && hi < 12) score += 1;
  }
  return Math.max(0.05, Math.min(1, score / 20));
}

/** Detect flush draw / straight draw bonus for post-flop AI evaluation */
export function drawBonus(hole: Card[], board: Card[]): number {
  if (board.length < 3 || board.length >= 5) return 0;
  const all = [...hole, ...board];
  const suitCounts = new Map<Suit, number>();
  for (const c of all) suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
  let bonus = 0;
  for (const cnt of suitCounts.values()) {
    if (cnt === 4) bonus += 0.22; // flush draw
  }
  const uniq: number[] = Array.from(new Set<number>(all.map((c) => c.rank))).sort((a, b) => a - b);
  if (uniq.includes(14)) uniq.unshift(1);
  for (let i = 0; i <= uniq.length - 4; i++) {
    if (uniq[i + 3] - uniq[i] === 3) {
      bonus += 0.16; // open-ended straight draw
      break;
    }
    if (uniq[i + 3] - uniq[i] === 4) {
      bonus += 0.08; // gutshot
    }
  }
  return Math.min(0.32, bonus);
}
