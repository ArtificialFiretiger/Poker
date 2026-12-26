import type {
  Card,
  DrawTag,
  GameSnapshot,
  SeatEquity,
  Suit,
  TableOddsSnapshot,
} from './types';

// 52-card dense integer encoding: idx = suitIdx * 13 + (rank - 2)
// suitIdx: 0=s, 1=h, 2=d, 3=c; rankOffset: 0=2 .. 12=A
const SUIT_INDEX: Record<Suit, number> = { s: 0, h: 1, d: 2, c: 3 };

function encodeCard(c: Card): number {
  return SUIT_INDEX[c.suit] * 13 + (c.rank - 2);
}

// Lookup 5-highest-bit value packed into 20 bits (r0<<16 | r1<<12 | r2<<8 | r3<<4 | r4)
function top5FromMask(mask: number): number {
  let score = 0;
  let count = 0;
  for (let r = 12; r >= 0; r--) {
    if ((mask & (1 << r)) !== 0) {
      score = (score << 4) | (r + 2);
      count++;
      if (count === 5) return score;
    }
  }
  while (count < 5) {
    score <<= 4;
    count++;
  }
  return score;
}

// Returns highest rank (5..14) of a 5-card straight inside a 13-bit mask, or 0
function highestStraight(mask: number): number {
  for (let hi = 12; hi >= 4; hi--) {
    const window = 0b11111 << (hi - 4);
    if ((mask & window) === window) return hi + 2;
  }
  // Wheel straight: A-5-4-3-2 => bits 12, 3, 2, 1, 0
  if ((mask & 0b1000000001111) === 0b1000000001111) return 5;
  return 0;
}

// Reusable scratch buffers (zero heap allocations inside Monte Carlo hot loop)
const _rc = new Int32Array(13);
const _sc = new Int32Array(4);
const _sm = new Int32Array(4);

/**
 * Exact 5..7 card hand evaluator returning a canonical 24-bit integer score:
 * (category << 20) | (r0 << 16) | (r1 << 12) | (r2 << 8) | (r3 << 4) | r4
 * Safe in signed 31-bit SMI (< 9.5M).
 */
export function evaluateCardsFast(cards: Int32Array, len: number): number {
  _rc.fill(0);
  _sc.fill(0);
  _sm.fill(0);
  let allMask = 0;

  for (let i = 0; i < len; i++) {
    const idx = cards[i];
    const r = idx % 13; // 0..12
    const s = (idx / 13) | 0; // 0..3
    const bit = 1 << r;
    _rc[r]++;
    _sc[s]++;
    _sm[s] |= bit;
    allMask |= bit;
  }

  let flushSuit = -1;
  for (let s = 0; s < 4; s++) {
    if (_sc[s] >= 5) {
      flushSuit = s;
      const sf = highestStraight(_sm[s]);
      if (sf > 0) {
        return (8 << 20) | (sf << 16);
      }
    }
  }

  let quad = -1;
  let trip1 = -1;
  let trip2 = -1;
  let pair1 = -1;
  let pair2 = -1;

  for (let r = 12; r >= 0; r--) {
    const cnt = _rc[r];
    if (cnt === 4) {
      quad = r + 2;
    } else if (cnt === 3) {
      if (trip1 === -1) trip1 = r + 2;
      else if (trip2 === -1) trip2 = r + 2;
    } else if (cnt === 2) {
      if (pair1 === -1) pair1 = r + 2;
      else if (pair2 === -1) pair2 = r + 2;
    }
  }

  if (quad !== -1) {
    let kicker = 0;
    for (let r = 12; r >= 0; r--) {
      if (r + 2 !== quad && _rc[r] > 0) {
        kicker = r + 2;
        break;
      }
    }
    return (7 << 20) | (quad << 16) | (kicker << 12);
  }

  // Full House (note: 7 cards can hold two trips; second trip acts as the pair)
  const fhPair = Math.max(pair1, trip2);
  if (trip1 !== -1 && fhPair !== -1) {
    return (6 << 20) | (trip1 << 16) | (fhPair << 12);
  }

  if (flushSuit !== -1) {
    return (5 << 20) | top5FromMask(_sm[flushSuit]);
  }

  const st = highestStraight(allMask);
  if (st > 0) {
    return (4 << 20) | (st << 16);
  }

  if (trip1 !== -1) {
    let k1 = 0;
    let k2 = 0;
    for (let r = 12; r >= 0; r--) {
      const rank = r + 2;
      if (rank !== trip1 && _rc[r] > 0) {
        if (k1 === 0) k1 = rank;
        else {
          k2 = rank;
          break;
        }
      }
    }
    return (3 << 20) | (trip1 << 16) | (k1 << 12) | (k2 << 8);
  }

  if (pair1 !== -1 && pair2 !== -1) {
    let kicker = 0;
    for (let r = 12; r >= 0; r--) {
      const rank = r + 2;
      if (rank !== pair1 && rank !== pair2 && _rc[r] > 0) {
        kicker = rank;
        break;
      }
    }
    return (2 << 20) | (pair1 << 16) | (pair2 << 12) | (kicker << 8);
  }

  if (pair1 !== -1) {
    let k1 = 0;
    let k2 = 0;
    let k3 = 0;
    for (let r = 12; r >= 0; r--) {
      const rank = r + 2;
      if (rank !== pair1 && _rc[r] > 0) {
        if (k1 === 0) k1 = rank;
        else if (k2 === 0) k2 = rank;
        else {
          k3 = rank;
          break;
        }
      }
    }
    return (1 << 20) | (pair1 << 16) | (k1 << 12) | (k2 << 8) | (k3 << 4);
  }

  return top5FromMask(allMask);
}

// Fast seeded PRNG (Mulberry32) so odds don't flicker between betting actions when cards haven't changed
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashViewableState(
  handNumber: number,
  community: Card[],
  knownSeats: Array<{ seatIndex: number; cards: Card[] }>,
  unknownSeatCount: number,
): number {
  let h = (handNumber * 2654435761) >>> 0;
  for (const c of community) {
    h = Math.imul(h ^ (encodeCard(c) + 17), 1597334677) >>> 0;
  }
  for (const s of knownSeats) {
    h = Math.imul(h ^ (s.seatIndex + 31), 2246822519) >>> 0;
    for (const c of s.cards) {
      h = Math.imul(h ^ (encodeCard(c) + 9), 3266489917) >>> 0;
    }
  }
  h = Math.imul(h ^ (unknownSeatCount + 5), 668265263) >>> 0;
  return h || 1337;
}

/**
 * Compute Hero's clean poker outs & hit probabilities on flop/turn using only
 * viewable cards (Hero's hole cards + board + any exposed opponent cards).
 */
function computeOutsFromViewable(
  heroHole: Card[],
  board: Card[],
  unseenPool: number[],
): { outs: number; drawTags: DrawTag[]; nextCardHitPct: number; byRiverHitPct: number } {
  if (heroHole.length !== 2 || (board.length !== 3 && board.length !== 4)) {
    return { outs: 0, drawTags: [], nextCardHitPct: 0, byRiverHitPct: 0 };
  }

  const all = [...heroHole, ...board];
  const curBuf = new Int32Array(7);
  for (let i = 0; i < all.length; i++) curBuf[i] = encodeCard(all[i]);
  const curScore = evaluateCardsFast(curBuf, all.length);
  const curCat = (curScore >>> 20) & 0xf;

  // Track unique unseen card indices per draw type (priority prevents double-counting)
  const flushCards = new Set<number>();
  const straightCards = new Set<number>();
  const upgradeCards = new Set<number>();
  const overcardCards = new Set<number>();

  // Suit counts for flush draws (must use at least one Hero hole card of that suit)
  const suitCount = [0, 0, 0, 0];
  const heroHasSuit = [false, false, false, false];
  for (const c of heroHole) {
    const s = SUIT_INDEX[c.suit];
    suitCount[s]++;
    heroHasSuit[s] = true;
  }
  for (const c of board) {
    suitCount[SUIT_INDEX[c.suit]]++;
  }

  const maxBoardRank = board.reduce((m, c) => Math.max(m, c.rank), 2);
  const heroOverRanks = new Set<number>();
  if (curCat === 0) {
    for (const c of heroHole) {
      if (c.rank > maxBoardRank) heroOverRanks.add(c.rank);
    }
  }

  // Evaluate each unseen card individually
  for (let i = 0; i < unseenPool.length; i++) {
    const cardIdx = unseenPool[i];
    const suit = (cardIdx / 13) | 0;
    const rank = (cardIdx % 13) + 2;

    curBuf[all.length] = cardIdx;
    const nextScore = evaluateCardsFast(curBuf, all.length + 1);
    const nextCat = (nextScore >>> 20) & 0xf;

    // 1. Flush draw (4 to a flush -> hits flush on next card)
    if (suitCount[suit] === 4 && heroHasSuit[suit] && nextCat >= 5 && curCat < 5) {
      flushCards.add(cardIdx);
      continue;
    }

    // 2. Straight draw (next card creates Straight / SF)
    if ((nextCat === 4 || nextCat === 8) && curCat < 4) {
      straightCards.add(cardIdx);
      continue;
    }

    // 3. Made hand upgrades (Pair -> Two Pair/Trips, Two Pair -> Full House, Trips -> FH/Quads)
    if (nextCat > curCat) {
      if (curCat === 0 && nextCat === 1 && heroOverRanks.has(rank)) {
        overcardCards.add(cardIdx);
      } else if (curCat >= 1 || nextCat >= 2) {
        upgradeCards.add(cardIdx);
      }
    }
  }

  const uniqueOuts = new Set<number>([
    ...flushCards,
    ...straightCards,
    ...upgradeCards,
    ...overcardCards,
  ]);

  const drawTags: DrawTag[] = [];
  if (flushCards.size > 0) {
    drawTags.push({ label: 'Flush Draw', outs: flushCards.size });
  }
  if (straightCards.size > 0) {
    const label = straightCards.size >= 8 ? 'Open-Ended' : straightCards.size >= 4 ? 'Gutshot' : 'Straight';
    drawTags.push({ label, outs: straightCards.size });
  }
  if (upgradeCards.size > 0) {
    const label =
      curCat === 1 ? 'Set / Two Pair' :
      curCat === 2 ? 'Full House' :
      curCat === 3 ? 'Quads / Boat' :
      'Hand Upgrade';
    drawTags.push({ label, outs: upgradeCards.size });
  }
  if (overcardCards.size > 0) {
    drawTags.push({ label: 'Overcards', outs: overcardCards.size });
  }

  const outs = uniqueOuts.size;
  const unseen = unseenPool.length;
  const nextCardHitPct = unseen > 0 ? Math.min(100, (outs / unseen) * 100) : 0;
  let byRiverHitPct = nextCardHitPct;
  if (board.length === 3 && unseen > 1) {
    const missBoth = ((unseen - outs) / unseen) * ((unseen - 1 - outs) / (unseen - 1));
    byRiverHitPct = Math.min(100, Math.max(0, (1 - missBoth) * 100));
  }

  return { outs, drawTags, nextCardHitPct, byRiverHitPct };
}

/**
 * Compute professional odds strictly from viewable cards on the table:
 * - Hero's own hole cards (when active or dead cards in deck)
 * - Revealed community cards
 * - Any opponent's hole cards that are currently face-up (`p.showCards === true`)
 * Unknown opponent hands and remaining board cards are sampled from the remaining deck.
 */
export function computeViewableOdds(snapshot: GameSnapshot): TableOddsSnapshot | null {
  if (snapshot.street === 'idle') return null;

  const hero = snapshot.players[0];
  const contenders = snapshot.players.filter((p) => !p.busted && !p.folded && p.cards.length === 2);
  if (contenders.length === 0) return null;

  // Build dead/viewable card set strictly from cards the player can actually see
  const usedMask = new Uint8Array(52);
  let viewableCardCount = snapshot.communityCards.length;
  for (const c of snapshot.communityCards) {
    usedMask[encodeCard(c)] = 1;
  }

  const knownSeats: Array<{ seatIndex: number; cards: Card[] }> = [];
  if (hero.cards.length === 2) {
    // Player always knows their own dealt cards (as active hand or dead cards if folded)
    for (const c of hero.cards) {
      const idx = encodeCard(c);
      if (!usedMask[idx]) {
        usedMask[idx] = 1;
        viewableCardCount++;
      }
    }
    if (!hero.folded) {
      knownSeats.push({ seatIndex: 0, cards: hero.cards });
    }
  }

  const unknownSeats: number[] = [];
  for (const p of contenders) {
    if (p.seatIndex === 0) continue;
    if (p.showCards) {
      knownSeats.push({ seatIndex: p.seatIndex, cards: p.cards });
      for (const c of p.cards) {
        const idx = encodeCard(c);
        if (!usedMask[idx]) {
          usedMask[idx] = 1;
          viewableCardCount++;
        }
      }
    } else {
      unknownSeats.push(p.seatIndex);
    }
  }

  const unseenPool: number[] = [];
  for (let i = 0; i < 52; i++) {
    if (usedMask[i] === 0) unseenPool.push(i);
  }

  const boardNeed = Math.max(0, 5 - snapshot.communityCards.length);
  const boardEncoded = snapshot.communityCards.map(encodeCard);
  const allContenderSeats = [
    ...knownSeats.map((ks) => ks.seatIndex),
    ...unknownSeats,
  ];

  // Edge case: Uncontested (1 player left) or showdown finished
  const seatWins = new Float64Array(6);
  const seatTies = new Float64Array(6);
  let totalTrials = 0;
  let isExact = false;

  const evalBuf = new Int32Array(7);
  const seatScores = new Int32Array(6);

  if (contenders.length === 1) {
    seatWins[contenders[0].seatIndex] = 1;
    totalTrials = 1;
    isExact = true;
  } else if (unknownSeats.length === 0 && boardNeed === 0) {
    // River / Showdown with all active cards viewable: exact comparison!
    for (let i = 0; i < 5; i++) evalBuf[i] = boardEncoded[i];
    let bestScore = -1;
    let bestCount = 0;
    for (const ks of knownSeats) {
      evalBuf[5] = encodeCard(ks.cards[0]);
      evalBuf[6] = encodeCard(ks.cards[1]);
      const sc = evaluateCardsFast(evalBuf, 7);
      seatScores[ks.seatIndex] = sc;
      if (sc > bestScore) {
        bestScore = sc;
        bestCount = 1;
      } else if (sc === bestScore) {
        bestCount++;
      }
    }
    for (const ks of knownSeats) {
      if (seatScores[ks.seatIndex] === bestScore) {
        if (bestCount === 1) seatWins[ks.seatIndex] = 1;
        else seatTies[ks.seatIndex] = 1;
      }
    }
    totalTrials = 1;
    isExact = true;
  } else if (unknownSeats.length === 0 && boardNeed === 1) {
    // Turn all-in with all active cards viewable: enumerate 100% of remaining unseen river cards!
    for (let i = 0; i < 4; i++) evalBuf[i] = boardEncoded[i];
    for (let u = 0; u < unseenPool.length; u++) {
      evalBuf[4] = unseenPool[u];
      let bestScore = -1;
      let bestCount = 0;
      for (const ks of knownSeats) {
        evalBuf[5] = encodeCard(ks.cards[0]);
        evalBuf[6] = encodeCard(ks.cards[1]);
        const sc = evaluateCardsFast(evalBuf, 7);
        seatScores[ks.seatIndex] = sc;
        if (sc > bestScore) {
          bestScore = sc;
          bestCount = 1;
        } else if (sc === bestScore) {
          bestCount++;
        }
      }
      for (const ks of knownSeats) {
        if (seatScores[ks.seatIndex] === bestScore) {
          if (bestCount === 1) seatWins[ks.seatIndex] += 1;
          else seatTies[ks.seatIndex] += 1;
        }
      }
      totalTrials++;
    }
    isExact = true;
  } else {
    // Monte Carlo simulation over unseen cards using deterministic PRNG
    const trials = 650;
    const rng = createSeededRng(
      hashViewableState(snapshot.handNumber, snapshot.communityCards, knownSeats, unknownSeats.length),
    );
    const pool = Int32Array.from(unseenPool);
    const poolLen = pool.length;
    const cardsNeeded = boardNeed + unknownSeats.length * 2;
    const knownEncoded = knownSeats.map((ks) => ({
      seatIndex: ks.seatIndex,
      c0: encodeCard(ks.cards[0]),
      c1: encodeCard(ks.cards[1]),
    }));

    for (let t = 0; t < trials; t++) {
      // Partial Fisher-Yates shuffle for only `cardsNeeded` slots
      for (let i = 0; i < cardsNeeded; i++) {
        const j = i + Math.floor(rng() * (poolLen - i));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }

      for (let b = 0; b < boardEncoded.length; b++) {
        evalBuf[b] = boardEncoded[b];
      }
      for (let b = 0; b < boardNeed; b++) {
        evalBuf[boardEncoded.length + b] = pool[b];
      }

      let bestScore = -1;
      let bestCount = 0;

      for (let k = 0; k < knownEncoded.length; k++) {
        const ke = knownEncoded[k];
        evalBuf[5] = ke.c0;
        evalBuf[6] = ke.c1;
        const sc = evaluateCardsFast(evalBuf, 7);
        seatScores[ke.seatIndex] = sc;
        if (sc > bestScore) {
          bestScore = sc;
          bestCount = 1;
        } else if (sc === bestScore) {
          bestCount++;
        }
      }

      let offset = boardNeed;
      for (let u = 0; u < unknownSeats.length; u++) {
        const sIdx = unknownSeats[u];
        evalBuf[5] = pool[offset++];
        evalBuf[6] = pool[offset++];
        const sc = evaluateCardsFast(evalBuf, 7);
        seatScores[sIdx] = sc;
        if (sc > bestScore) {
          bestScore = sc;
          bestCount = 1;
        } else if (sc === bestScore) {
          bestCount++;
        }
      }

      for (let a = 0; a < allContenderSeats.length; a++) {
        const sIdx = allContenderSeats[a];
        if (seatScores[sIdx] === bestScore) {
          if (bestCount === 1) seatWins[sIdx] += 1;
          else seatTies[sIdx] += 1;
        }
      }
      totalTrials++;
    }
  }

  const seatEquities: Record<number, SeatEquity> = {};
  for (const sIdx of allContenderSeats) {
    seatEquities[sIdx] = {
      winPct: totalTrials > 0 ? (seatWins[sIdx] / totalTrials) * 100 : 0,
      tiePct: totalTrials > 0 ? (seatTies[sIdx] / totalTrials) * 100 : 0,
    };
  }

  const heroEq = seatEquities[0] ?? { winPct: 0, tiePct: 0 };
  const heroWinPct = hero.folded ? 0 : heroEq.winPct;
  const heroTiePct = hero.folded ? 0 : heroEq.tiePct;
  const heroLosePct = hero.folded ? 100 : Math.max(0, 100 - heroWinPct - heroTiePct);

  const outsInfo = hero.folded
    ? { outs: 0, drawTags: [], nextCardHitPct: 0, byRiverHitPct: 0 }
    : computeOutsFromViewable(hero.cards, snapshot.communityCards, unseenPool);

  // Pot odds & Call EV relative to Hero's live equity (win + half tie)
  const toCall = Math.max(0, Math.min(hero.stack, snapshot.currentBet - hero.bet));
  let potOddsRatio = 'Free';
  let potOddsPct = 0;
  let callVerdict: TableOddsSnapshot['callVerdict'] = 'free';

  if (toCall > 0 && snapshot.street !== 'showdown') {
    const finalPot = snapshot.pot + toCall;
    const ratio = (snapshot.pot / toCall);
    potOddsRatio = ratio >= 10 ? `${ratio.toFixed(0)}:1` : `${ratio.toFixed(1)}:1`;
    potOddsPct = (toCall / finalPot) * 100;
    const effectiveEquity = heroWinPct + heroTiePct * 0.5;
    if (effectiveEquity >= potOddsPct + 3.5) callVerdict = 'plus_ev';
    else if (effectiveEquity >= potOddsPct - 3.0) callVerdict = 'marginal';
    else callVerdict = 'minus_ev';
  }

  const spr = snapshot.pot > 0 ? +(hero.stack / snapshot.pot).toFixed(1) : 0;

  return {
    heroWinPct,
    heroTiePct,
    heroLosePct,
    activeContenders: contenders.length,
    unknownOpponents: unknownSeats.length,
    viewableCardCount,
    outs: outsInfo.outs,
    drawTags: outsInfo.drawTags,
    nextCardHitPct: outsInfo.nextCardHitPct,
    byRiverHitPct: outsInfo.byRiverHitPct,
    potOddsRatio,
    potOddsPct,
    callVerdict,
    spr,
    seatEquities,
    isExact,
  };
}
