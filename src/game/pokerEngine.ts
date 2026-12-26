import {
  compareHandScore,
  createShuffledDeck,
  drawBonus,
  evaluateBestHand,
  preflopStrength,
} from './handEvaluator';
import { AI_RIVALS } from './presets';
import type {
  AvatarConfig,
  Card,
  EvaluatedHand,
  GameSnapshot,
  HandWinner,
  LogEntry,
  PlayerActionType,
  PlayerState,
  SidePot,
  Street,
} from './types';

export const SMALL_BLIND = 25;
export const BIG_BLIND = 50;
export const DEFAULT_BUYIN = 2500;
export const ANTE_INTERVAL_HANDS = 5;

export interface BlindLevel {
  level: number;
  sb: number;
  bb: number;
  ante: number;
}

const BLIND_LEVELS: Array<{ sb: number; bb: number; ante: number }> = [
  { sb: 25, bb: 50, ante: 0 },
  { sb: 50, bb: 100, ante: 10 },
  { sb: 75, bb: 150, ante: 20 },
  { sb: 100, bb: 200, ante: 25 },
  { sb: 150, bb: 300, ante: 50 },
  { sb: 200, bb: 400, ante: 50 },
  { sb: 300, bb: 600, ante: 75 },
  { sb: 400, bb: 800, ante: 100 },
  { sb: 500, bb: 1000, ante: 125 },
  { sb: 750, bb: 1500, ante: 150 },
];

export function computeStakesForHand(handNumber: number): BlindLevel {
  if (handNumber <= 0) return { level: 1, sb: SMALL_BLIND, bb: BIG_BLIND, ante: 0 };
  const tier = Math.floor((handNumber - 1) / ANTE_INTERVAL_HANDS);
  if (tier < BLIND_LEVELS.length) {
    return { level: tier + 1, ...BLIND_LEVELS[tier] };
  }
  const extra = tier - BLIND_LEVELS.length + 1;
  const last = BLIND_LEVELS[BLIND_LEVELS.length - 1];
  return {
    level: tier + 1,
    sb: last.sb + extra * 250,
    bb: last.bb + extra * 500,
    ante: last.ante + extra * 50,
  };
}

export class PokerEngine {
  private deck: Card[] = [];
  private state: GameSnapshot;
  private nextLogId = 1;

  constructor(heroAvatar: AvatarConfig) {
    const players: PlayerState[] = [
      {
        id: 'hero',
        seatIndex: 0,
        name: heroAvatar.displayName || 'You',
        isHuman: true,
        avatar: { ...heroAvatar },
        stack: DEFAULT_BUYIN,
        bet: 0,
        totalBet: 0,
        cards: [],
        folded: false,
        allIn: false,
        busted: false,
        hasActed: false,
        lastActionText: '',
        showCards: true,
        emote: 'idle',
      },
      ...AI_RIVALS.map((r) => ({
        id: r.id,
        seatIndex: r.seatIndex,
        name: r.name,
        isHuman: false,
        personality: r.personality,
        avatar: { ...r.avatar },
        stack: DEFAULT_BUYIN,
        bet: 0,
        totalBet: 0,
        cards: [],
        folded: false,
        allIn: false,
        busted: false,
        hasActed: false,
        lastActionText: '',
        showCards: false,
        emote: 'idle' as const,
      })),
    ];

    this.state = {
      handNumber: 0,
      street: 'idle',
      pot: 0,
      sidePots: [],
      smallBlind: SMALL_BLIND,
      bigBlind: BIG_BLIND,
      ante: 0,
      blindLevel: 1,
      handsUntilAnteUp: ANTE_INTERVAL_HANDS,
      freezeoutStatus: 'active',
      heroFinishRank: null,
      dealerSeat: 0,
      sbSeat: 1,
      bbSeat: 2,
      activeSeat: -1,
      currentBet: 0,
      minRaise: BIG_BLIND,
      communityCards: [],
      players,
      winners: [],
      logs: [],
      actionSeq: 0,
    };
  }

  public getSnapshot(): GameSnapshot {
    return {
      ...this.state,
      communityCards: [...this.state.communityCards],
      sidePots: this.state.sidePots.map((sp) => ({ ...sp, eligibleIds: [...sp.eligibleIds] })),
      winners: this.state.winners.map((w) => ({ ...w, cards: [...w.cards] })),
      logs: [...this.state.logs],
      players: this.state.players.map((p) => ({
        ...p,
        cards: [...p.cards],
        avatar: { ...p.avatar },
      })),
    };
  }

  public updateHeroAvatar(avatar: AvatarConfig): void {
    const hero = this.state.players[0];
    hero.avatar = { ...avatar };
    hero.name = avatar.displayName.trim() || 'You';
  }

  public resetTable(heroAvatar: AvatarConfig): void {
    this.state.dealerSeat = 0;
    this.state.handNumber = 0;
    this.state.smallBlind = SMALL_BLIND;
    this.state.bigBlind = BIG_BLIND;
    this.state.ante = 0;
    this.state.blindLevel = 1;
    this.state.handsUntilAnteUp = ANTE_INTERVAL_HANDS;
    this.state.freezeoutStatus = 'active';
    this.state.heroFinishRank = null;
    this.state.logs = [];
    this.state.players.forEach((p, idx) => {
      if (idx === 0) {
        p.avatar = { ...heroAvatar };
        p.name = heroAvatar.displayName.trim() || 'You';
      }
      p.stack = DEFAULT_BUYIN;
      p.busted = false;
      p.folded = false;
      p.allIn = false;
      p.cards = [];
      p.bet = 0;
      p.totalBet = 0;
      p.lastActionText = '';
      p.lastActionKind = undefined;
      p.emote = 'idle';
      p.showCards = idx === 0;
      p.handEvalLabel = undefined;
    });
    this.startNewHand();
  }

  private addLog(text: string, tone: LogEntry['tone'] = 'neutral'): void {
    this.state.logs.unshift({
      id: this.nextLogId++,
      street: this.state.street,
      text,
      tone,
    });
    if (this.state.logs.length > 40) this.state.logs.length = 40;
  }

  private bumpEvent(
    type: NonNullable<GameSnapshot['lastEvent']>['type'],
    seatIndex?: number,
    amount?: number,
  ): void {
    this.state.actionSeq += 1;
    this.state.lastEvent = {
      type,
      seatIndex,
      amount,
      seq: this.state.actionSeq,
    };
  }

  private findNextEligibleSeat(startAfter: number, requireChips = false): number {
    const n = this.state.players.length;
    for (let i = 1; i <= n; i++) {
      const idx = (startAfter + i) % n;
      const p = this.state.players[idx];
      if (!p.busted && (!requireChips || p.stack > 0)) return idx;
    }
    return -1;
  }

  private findNextToAct(startAfter: number): number {
    const n = this.state.players.length;
    for (let i = 1; i <= n; i++) {
      const idx = (startAfter + i) % n;
      const p = this.state.players[idx];
      if (!p.busted && !p.folded && !p.allIn) return idx;
    }
    return -1;
  }

  public startNewHand(): GameSnapshot {
    if (this.state.freezeoutStatus !== 'active') {
      return this.getSnapshot();
    }

    const prevLevel = this.state.blindLevel;
    const nextHandNum = this.state.handNumber + 1;
    const stakes = computeStakesForHand(nextHandNum);

    // Single buy-in freezeout: any player with 0 chips is permanently eliminated
    for (const p of this.state.players) {
      if (p.stack <= 0) {
        p.busted = true;
      }
    }

    const activePlayers = this.state.players.filter((p) => !p.busted && p.stack > 0);
    if (activePlayers.length < 2) {
      this.finalizeEliminations();
      this.state.street = 'showdown';
      this.state.activeSeat = -1;
      return this.getSnapshot();
    }

    this.deck = createShuffledDeck();
    this.state.handNumber = nextHandNum;
    this.state.smallBlind = stakes.sb;
    this.state.bigBlind = stakes.bb;
    this.state.ante = stakes.ante;
    this.state.blindLevel = stakes.level;
    this.state.handsUntilAnteUp = ANTE_INTERVAL_HANDS - ((this.state.handNumber - 1) % ANTE_INTERVAL_HANDS);
    this.state.street = 'preflop';
    this.state.pot = 0;
    this.state.sidePots = [];
    this.state.communityCards = [];
    this.state.winners = [];
    this.state.currentBet = 0;
    this.state.minRaise = this.state.bigBlind;

    for (const p of this.state.players) {
      p.cards = [];
      p.bet = 0;
      p.totalBet = 0;
      p.folded = p.busted || p.stack <= 0;
      p.allIn = false;
      p.hasActed = false;
      p.lastActionText = '';
      p.lastActionKind = undefined;
      p.showCards = p.isHuman;
      p.emote = 'idle';
      p.handEvalLabel = undefined;
    }

    this.state.dealerSeat = this.findNextEligibleSeat(this.state.dealerSeat, true);
    if (activePlayers.length === 2) {
      // Heads-up rule: dealer posts SB
      this.state.sbSeat = this.state.dealerSeat;
      this.state.bbSeat = this.findNextEligibleSeat(this.state.sbSeat, true);
    } else {
      this.state.sbSeat = this.findNextEligibleSeat(this.state.dealerSeat, true);
      this.state.bbSeat = this.findNextEligibleSeat(this.state.sbSeat, true);
    }

    this.addLog(`— Hand #${this.state.handNumber} dealt —`, 'neutral');
    if (this.state.handNumber > 1 && stakes.level > prevLevel) {
      this.addLog(
        `Level ${stakes.level}: Blinds $${stakes.sb.toLocaleString()}/$${stakes.bb.toLocaleString()} · Ante $${stakes.ante.toLocaleString()}`,
        'bet',
      );
    }

    // Post table antes first (dead money: goes into pot & totalBet, not current street bet)
    if (stakes.ante > 0) {
      let idx = this.state.dealerSeat;
      for (let step = 0; step < this.state.players.length; step++) {
        idx = (idx + 1) % this.state.players.length;
        const p = this.state.players[idx];
        if (!p.folded) {
          this.postAnte(idx, stakes.ante);
        }
      }
      this.addLog(`Table posts $${stakes.ante.toLocaleString()} ante`, 'neutral');
    }

    // Post blinds
    this.postBlind(this.state.sbSeat, this.state.smallBlind, 'SB');
    this.postBlind(this.state.bbSeat, this.state.bigBlind, 'BB');
    this.state.currentBet = Math.max(
      this.state.players[this.state.sbSeat].bet,
      this.state.players[this.state.bbSeat].bet,
    );

    // Deal 2 hole cards to each active seat starting left of dealer
    for (let round = 0; round < 2; round++) {
      let idx = this.state.dealerSeat;
      for (let step = 0; step < this.state.players.length; step++) {
        idx = (idx + 1) % this.state.players.length;
        const p = this.state.players[idx];
        if (!p.folded) {
          p.cards.push(this.deck.pop()!);
        }
      }
    }

    this.updateHeroHandLabel();

    const canActAfterBlinds = activePlayers.filter((p) => !p.allIn);
    if (
      canActAfterBlinds.length === 0 ||
      (canActAfterBlinds.length === 1 && canActAfterBlinds[0].bet >= this.state.currentBet)
    ) {
      for (const p of activePlayers) p.showCards = true;
      this.state.activeSeat = -1;
    } else {
      this.state.activeSeat = this.findNextToAct(this.state.bbSeat);
    }
    this.bumpEvent('deal');
    return this.getSnapshot();
  }

  private postAnte(seatIndex: number, amount: number): void {
    const p = this.state.players[seatIndex];
    const paid = Math.min(amount, p.stack);
    if (paid <= 0) return;
    p.stack -= paid;
    p.totalBet += paid;
    this.state.pot += paid;
    if (p.stack === 0) p.allIn = true;
    p.lastActionText = `Ante $${paid}`;
    p.lastActionKind = 'blind';
  }

  private postBlind(seatIndex: number, amount: number, label: string): void {
    const p = this.state.players[seatIndex];
    const paid = Math.min(amount, p.stack);
    p.stack -= paid;
    p.bet += paid;
    p.totalBet += paid;
    this.state.pot += paid;
    if (p.stack === 0) p.allIn = true;
    p.lastActionText = `${label} $${paid}`;
    p.lastActionKind = 'blind';
    this.addLog(`${p.name} posts ${label} $${paid}`, 'neutral');
  }

  private updateHeroHandLabel(): void {
    const hero = this.state.players[0];
    if (hero.cards.length === 2 && !hero.folded) {
      const evalHand = evaluateBestHand([...hero.cards, ...this.state.communityCards]);
      hero.handEvalLabel = evalHand.name;
    } else {
      hero.handEvalLabel = undefined;
    }
  }

  public getCallAmount(seatIndex: number): number {
    const p = this.state.players[seatIndex];
    return Math.max(0, Math.min(p.stack, this.state.currentBet - p.bet));
  }

  public getMinRaiseTotal(): number {
    return this.state.currentBet + this.state.minRaise;
  }

  public applyAction(
    seatIndex: number,
    action: PlayerActionType,
    targetTotalBet?: number,
    options?: { timedOut?: boolean },
  ): GameSnapshot {
    if (this.state.street === 'idle' || this.state.street === 'showdown') {
      return this.getSnapshot();
    }
    if (seatIndex !== this.state.activeSeat) return this.getSnapshot();

    const p = this.state.players[seatIndex];
    if (p.folded || p.allIn) return this.getSnapshot();

    const toCall = this.state.currentBet - p.bet;
    const timedOut = Boolean(options?.timedOut);

    if (action === 'fold') {
      if (toCall <= 0) {
        // Auto-check instead of folding for free
        return this.applyAction(seatIndex, 'check', undefined, options);
      }
      p.folded = true;
      p.hasActed = true;
      p.lastActionText = timedOut ? 'Timed Out · Fold' : 'Fold';
      p.lastActionKind = 'fold';
      p.emote = 'fold';
      this.addLog(timedOut ? `${p.name} timed out — auto-folds` : `${p.name} folds`, 'fold');
      this.bumpEvent('fold', seatIndex);
    } else if (action === 'check') {
      if (toCall > 0) {
        return this.applyAction(seatIndex, 'call');
      }
      p.hasActed = true;
      p.lastActionText = timedOut ? 'Timed Out · Check' : 'Check';
      p.lastActionKind = 'check';
      p.emote = 'check';
      this.addLog(timedOut ? `${p.name} timed out — auto-checks` : `${p.name} checks`, 'neutral');
      this.bumpEvent('check', seatIndex);
    } else if (action === 'call') {
      const paid = Math.min(p.stack, Math.max(0, toCall));
      p.stack -= paid;
      p.bet += paid;
      p.totalBet += paid;
      this.state.pot += paid;
      p.hasActed = true;
      if (p.stack === 0) {
        p.allIn = true;
        p.lastActionText = `All-In $${p.bet}`;
        p.lastActionKind = 'allin';
        p.emote = 'allin';
        this.addLog(`${p.name} calls all-in for $${paid}`, 'bet');
        this.bumpEvent('allin', seatIndex, paid);
      } else {
        p.lastActionText = `Call $${paid}`;
        p.lastActionKind = 'call';
        p.emote = 'bet';
        this.addLog(`${p.name} calls $${paid}`, 'bet');
        this.bumpEvent('bet', seatIndex, paid);
      }
    } else if (action === 'bet' || action === 'raise' || action === 'allin') {
      const maxTotal = p.bet + p.stack;
      let desired = action === 'allin' ? maxTotal : Math.round(targetTotalBet ?? this.getMinRaiseTotal());
      if (desired < this.state.currentBet + this.state.minRaise && desired < maxTotal) {
        desired = Math.min(maxTotal, this.state.currentBet + this.state.minRaise);
      }
      desired = Math.min(maxTotal, Math.max(this.state.currentBet, desired));

      const added = desired - p.bet;
      const raiseIncrement = desired - this.state.currentBet;
      const isFullRaise = raiseIncrement >= this.state.minRaise;

      p.stack -= added;
      p.bet = desired;
      p.totalBet += added;
      this.state.pot += added;
      p.hasActed = true;

      if (desired > this.state.currentBet) {
        const wasBet = this.state.currentBet === 0;
        this.state.currentBet = desired;
        if (isFullRaise) {
          this.state.minRaise = Math.max(this.state.bigBlind, raiseIncrement);
          // Re-open action for everyone else who isn't folded/all-in
          for (const other of this.state.players) {
            if (other.seatIndex !== seatIndex && !other.folded && !other.allIn) {
              other.hasActed = false;
            }
          }
        }
        if (p.stack === 0) {
          p.allIn = true;
          p.lastActionText = `All-In $${p.bet}`;
          p.lastActionKind = 'allin';
          p.emote = 'allin';
          this.addLog(`${p.name} goes all-in for $${p.bet}`, 'bet');
          this.bumpEvent('allin', seatIndex, added);
        } else if (wasBet) {
          p.lastActionText = `Bet $${p.bet}`;
          p.lastActionKind = 'bet';
          p.emote = 'bet';
          this.addLog(`${p.name} bets $${p.bet}`, 'bet');
          this.bumpEvent('bet', seatIndex, added);
        } else {
          p.lastActionText = `Raise $${p.bet}`;
          p.lastActionKind = 'raise';
          p.emote = 'bet';
          this.addLog(`${p.name} raises to $${p.bet}`, 'bet');
          this.bumpEvent('bet', seatIndex, added);
        }
      } else {
        p.lastActionText = `Call $${added}`;
        p.lastActionKind = 'call';
        p.emote = 'bet';
        this.addLog(`${p.name} calls $${added}`, 'bet');
        this.bumpEvent('bet', seatIndex, added);
      }
    }

    this.advanceTurnOrStreet();
    return this.getSnapshot();
  }

  private remainingInHand(): PlayerState[] {
    return this.state.players.filter((p) => !p.busted && !p.folded);
  }

  private isBettingRoundComplete(): boolean {
    const alive = this.remainingInHand();
    if (alive.length <= 1) return true;
    const canAct = alive.filter((p) => !p.allIn);
    if (canAct.length === 0) return true;
    return canAct.every((p) => p.hasActed && p.bet === this.state.currentBet);
  }

  private advanceTurnOrStreet(): void {
    const alive = this.remainingInHand();
    if (alive.length === 1) {
      // Everyone else folded!
      this.awardUncontested(alive[0]);
      return;
    }

    if (!this.isBettingRoundComplete()) {
      this.state.activeSeat = this.findNextToAct(this.state.activeSeat);
      return;
    }

    // Reset bets for next street
    for (const p of this.state.players) {
      p.bet = 0;
      p.hasActed = false;
      if (!p.folded && !p.busted && !p.allIn) {
        p.lastActionText = '';
        p.lastActionKind = undefined;
      }
    }
    this.state.currentBet = 0;
    this.state.minRaise = this.state.bigBlind;
    this.state.sidePots = this.computeSidePots();

    const canAct = alive.filter((p) => !p.allIn);

    if (this.state.street === 'preflop') {
      this.state.street = 'flop';
      this.deck.pop(); // burn
      this.state.communityCards.push(this.deck.pop()!, this.deck.pop()!, this.deck.pop()!);
      this.bumpEvent('flop');
      this.addLog(`Flop dealt`, 'neutral');
    } else if (this.state.street === 'flop') {
      this.state.street = 'turn';
      this.deck.pop(); // burn
      this.state.communityCards.push(this.deck.pop()!);
      this.bumpEvent('turn');
      this.addLog(`Turn dealt`, 'neutral');
    } else if (this.state.street === 'turn') {
      this.state.street = 'river';
      this.deck.pop(); // burn
      this.state.communityCards.push(this.deck.pop()!);
      this.bumpEvent('river');
      this.addLog(`River dealt`, 'neutral');
    } else if (this.state.street === 'river') {
      this.resolveShowdown();
      return;
    }

    this.updateHeroHandLabel();

    if (canAct.length <= 1) {
      // Everyone is all-in (or only one player has chips left behind). Reveal remaining cards smoothly via caller step!
      this.state.activeSeat = -1;
      return;
    }

    this.state.activeSeat = this.findNextToAct(this.state.dealerSeat);
  }

  /** Used when all players are all-in to step through remaining streets with animated pauses */
  public stepAllInBoard(): GameSnapshot {
    if (this.state.street === 'showdown' || this.state.street === 'idle') return this.getSnapshot();
    const alive = this.remainingInHand();
    if (alive.length <= 1) {
      if (alive[0]) this.awardUncontested(alive[0]);
      return this.getSnapshot();
    }
    for (const p of alive) p.showCards = true;
    this.advanceTurnOrStreet();
    return this.getSnapshot();
  }

  private computeSidePots(): SidePot[] {
    const contributors = this.state.players
      .filter((p) => p.totalBet > 0)
      .map((p) => ({ id: p.id, total: p.totalBet, folded: p.folded }));
    const levels = Array.from(new Set(contributors.map((c) => c.total))).sort((a, b) => a - b);
    const pots: SidePot[] = [];
    let prev = 0;
    for (const level of levels) {
      const diff = level - prev;
      if (diff <= 0) continue;
      let amount = 0;
      const eligibleIds: string[] = [];
      for (const c of contributors) {
        if (c.total >= level) {
          amount += diff;
          if (!c.folded) eligibleIds.push(c.id);
        }
      }
      if (amount > 0 && eligibleIds.length > 0) {
        pots.push({ amount, eligibleIds });
      }
      prev = level;
    }
    return pots;
  }

  private awardUncontested(winner: PlayerState): void {
    const potAmount = this.state.pot;
    winner.stack += potAmount;
    winner.emote = 'win';
    winner.lastActionText = `Wins $${potAmount.toLocaleString()}`;
    winner.lastActionKind = 'winner';
    this.state.street = 'showdown';
    this.state.activeSeat = -1;
    this.state.winners = [
      {
        playerId: winner.id,
        name: winner.name,
        amount: potAmount,
        handName: 'Uncontested',
        cards: [],
      },
    ];
    this.addLog(`${winner.name} wins $${potAmount.toLocaleString()} (uncontested)`, 'win');
    this.finalizeEliminations();
    this.bumpEvent('win', winner.seatIndex, potAmount);
  }

  private resolveShowdown(): void {
    this.state.street = 'showdown';
    this.state.activeSeat = -1;
    const alive = this.remainingInHand();
    const evals = new Map<string, EvaluatedHand>();
    for (const p of alive) {
      p.showCards = true;
      const ev = evaluateBestHand([...p.cards, ...this.state.communityCards]);
      evals.set(p.id, ev);
      p.handEvalLabel = ev.name;
    }

    const pots = this.computeSidePots();
    this.state.sidePots = pots;
    const winnings = new Map<string, { amount: number; handName: string; cards: Card[] }>();

    for (const pot of pots) {
      const contenders = alive.filter((p) => pot.eligibleIds.includes(p.id));
      if (contenders.length === 0) continue;
      let bestEval = evals.get(contenders[0].id)!;
      let potWinners: PlayerState[] = [contenders[0]];
      for (let i = 1; i < contenders.length; i++) {
        const c = contenders[i];
        const ev = evals.get(c.id)!;
        const cmp = compareHandScore(ev, bestEval);
        if (cmp > 0) {
          bestEval = ev;
          potWinners = [c];
        } else if (cmp === 0) {
          potWinners.push(c);
        }
      }
      const share = Math.floor(pot.amount / potWinners.length);
      let remainder = pot.amount - share * potWinners.length;
      for (const w of potWinners) {
        const gain = share + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        w.stack += gain;
        w.emote = 'win';
        const prev = winnings.get(w.id);
        winnings.set(w.id, {
          amount: (prev?.amount ?? 0) + gain,
          handName: bestEval.name,
          cards: bestEval.bestCards,
        });
      }
    }

    const winnerList: HandWinner[] = [];
    for (const [id, info] of winnings.entries()) {
      const p = this.state.players.find((x) => x.id === id)!;
      p.lastActionText = `Wins $${info.amount.toLocaleString()}`;
      p.lastActionKind = 'winner';
      winnerList.push({
        playerId: id,
        name: p.name,
        amount: info.amount,
        handName: info.handName,
        cards: info.cards,
      });
      this.addLog(`${p.name} wins $${info.amount.toLocaleString()} with ${info.handName}`, 'win');
    }
    this.state.winners = winnerList;
    this.finalizeEliminations();
    this.bumpEvent('showdown', winnerList[0] ? this.state.players.find((p) => p.id === winnerList[0].playerId)?.seatIndex : 0, this.state.pot);
  }

  private finalizeEliminations(): void {
    for (const p of this.state.players) {
      if (!p.busted && p.stack <= 0) {
        p.stack = 0;
        p.busted = true;
        p.lastActionText = 'Eliminated';
        p.lastActionKind = 'fold';
        this.addLog(`${p.name} is eliminated (no rebuys)`, 'fold');
      }
    }

    const survivors = this.state.players.filter((p) => !p.busted && p.stack > 0);
    const hero = this.state.players[0];

    if (hero.busted) {
      this.state.freezeoutStatus = 'eliminated';
      this.state.heroFinishRank = Math.max(2, survivors.length + 1);
    } else if (survivors.length <= 1) {
      this.state.freezeoutStatus = 'champion';
      this.state.heroFinishRank = 1;
      this.addLog(`${hero.name} wins the Freezeout (1st Place)!`, 'win');
    } else {
      this.state.freezeoutStatus = 'active';
      this.state.heroFinishRank = null;
    }
  }

  /** Compute smart, personality-driven AI decision */
  public decideAIAction(seatIndex: number): { action: PlayerActionType; targetTotal?: number } {
    const p = this.state.players[seatIndex];
    if (!p || p.isHuman || p.folded || p.allIn) return { action: 'check' };

    const toCall = Math.max(0, this.state.currentBet - p.bet);
    const potAfterCall = Math.max(this.state.bigBlind, this.state.pot + toCall);
    const potOdds = toCall / potAfterCall;
    const street: Street = this.state.street;
    const personality = p.personality ?? 'tag';

    // Personality tuning
    const aggMap = {
      tag: 0.62,
      lag: 0.85,
      calling_station: 0.28,
      pro: 0.72,
      tricky: 0.76,
    };
    const looseMap = {
      tag: 0.34,
      lag: 0.22,
      calling_station: 0.16,
      pro: 0.30,
      tricky: 0.27,
    };
    const bluffMap = {
      tag: 0.12,
      lag: 0.26,
      calling_station: 0.05,
      pro: 0.18,
      tricky: 0.28,
    };

    const agg = aggMap[personality];
    const tightness = looseMap[personality];
    const bluffChance = bluffMap[personality];

    let strength = 0.5;
    if (street === 'preflop') {
      strength = preflopStrength(p.cards[0], p.cards[1]);
    } else {
      const ev = evaluateBestHand([...p.cards, ...this.state.communityCards]);
      const base =
        ev.category === 0 ? 0.18 + (ev.tiebreak[0] / 14) * 0.12 :
        ev.category === 1 ? 0.44 + (ev.tiebreak[0] / 14) * 0.16 :
        ev.category === 2 ? 0.68 + (ev.tiebreak[0] / 14) * 0.10 :
        ev.category === 3 ? 0.80 + (ev.tiebreak[0] / 14) * 0.08 :
        ev.category === 4 ? 0.86 :
        ev.category === 5 ? 0.90 :
        ev.category === 6 ? 0.95 :
        0.99;
      strength = Math.min(1, base + drawBonus(p.cards, this.state.communityCards));
    }

    const noise = (Math.random() - 0.5) * 0.12;
    const effective = Math.max(0, Math.min(1, strength + noise));
    const maxTotal = p.bet + p.stack;
    const minRaiseTotal = Math.min(maxTotal, this.state.currentBet + this.state.minRaise);

    const chooseRaiseSize = (factor: number): number => {
      const raw =
        this.state.currentBet === 0
          ? Math.max(this.state.bigBlind, Math.round((this.state.pot * factor) / 25) * 25)
          : Math.round((this.state.currentBet + this.state.pot * factor) / 25) * 25;
      return Math.min(maxTotal, Math.max(minRaiseTotal, raw));
    };

    // Free check available
    if (toCall === 0) {
      if (effective > 0.68 && Math.random() < agg) {
        return { action: 'bet', targetTotal: chooseRaiseSize(0.55 + Math.random() * 0.35) };
      }
      if (effective > 0.48 && Math.random() < agg * 0.52) {
        return { action: 'bet', targetTotal: chooseRaiseSize(0.45) };
      }
      if (Math.random() < bluffChance) {
        return { action: 'bet', targetTotal: chooseRaiseSize(0.5) };
      }
      return { action: 'check' };
    }

    // Facing a bet / raise
    const foldThreshold = Math.max(tightness, potOdds * (personality === 'calling_station' ? 0.55 : 0.95));

    // Strong hand: raise or slow-play call
    if (effective >= 0.78) {
      if (Math.random() < agg * 0.85 && maxTotal >= minRaiseTotal) {
        if (effective >= 0.93 && p.stack <= this.state.pot * 1.4 && Math.random() < 0.45) {
          return { action: 'allin' };
        }
        return { action: 'raise', targetTotal: chooseRaiseSize(0.65 + Math.random() * 0.35) };
      }
      return { action: 'call' };
    }

    // Medium / playable hand
    if (effective >= foldThreshold) {
      const canBluffRaise = Math.random() < bluffChance * 0.55 && maxTotal >= minRaiseTotal && toCall < this.state.pot * 0.6;
      if (canBluffRaise && personality !== 'calling_station') {
        return { action: 'raise', targetTotal: chooseRaiseSize(0.55) };
      }
      // Don't call huge all-ins with weak pairs
      if (toCall > p.stack * 0.55 && effective < 0.58) {
        return { action: 'fold' };
      }
      return { action: 'call' };
    }

    // Occasional bluff reraise on late street
    if (Math.random() < bluffChance * 0.35 && maxTotal >= minRaiseTotal && toCall <= this.state.bigBlind * 4) {
      return { action: 'raise', targetTotal: chooseRaiseSize(0.6) };
    }

    return { action: 'fold' };
  }
}
