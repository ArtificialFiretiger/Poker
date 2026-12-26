import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  History,
  RotateCcw,
  Sun,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AvatarStudio } from './components/AvatarStudio';
import { MiniCard } from './components/MiniCard';
import { StatsLogPanel } from './components/StatsLogPanel';
import { pokerAudio } from './game/audio';
import { computeViewableOdds } from './game/oddsCalculator';
import {
  ANTE_INTERVAL_HANDS,
  DEFAULT_BUYIN,
  PokerEngine,
} from './game/pokerEngine';
import {
  DECK_STYLES,
  loadSavedAvatar,
  loadSavedDeck,
  loadSavedLighting,
  loadSavedMuted,
  loadSavedOddsMode,
  loadSavedStats,
  loadSavedTheme,
  MOOD_LIGHTING_PRESETS,
  ODDS_MODE_PRESETS,
  saveAvatar,
  saveDeck,
  saveLighting,
  saveMuted,
  saveOddsMode,
  saveStats,
  saveTheme,
  TABLE_THEMES,
} from './game/presets';
import {
  PokerSceneController,
  type ProjectedSeatAnchor,
} from './game/scene/PokerSceneController';
import type {
  AvatarConfig,
  CameraPresetId,
  DeckStyleId,
  GameSnapshot,
  MoodLightingId,
  OddsDisplayMode,
  PlayerActionType,
  PlayerStats,
  TableThemeId,
} from './game/types';

const TURN_TIMER_SECONDS = 20;
const AUTO_DEAL_SECONDS = 5;
const AUTO_DEAL_KEY = 'crown_felt_auto_deal_v1';

const CAMERA_CYCLE: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'seat', label: 'Seat' },
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'rail', label: 'Rail' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PokerSceneController | null>(null);
  const engineRef = useRef<PokerEngine | null>(null);
  const plateRefs = useRef<Array<HTMLDivElement | null>>([]);
  const aiTimerRef = useRef<number | null>(null);
  const handStartStackRef = useRef<number>(DEFAULT_BUYIN);
  const recordedHandRef = useRef<number>(-1);

  const [avatar, setAvatar] = useState<AvatarConfig>(() => loadSavedAvatar());
  const [themeId, setThemeId] = useState<TableThemeId>(() => loadSavedTheme());
  const [deckId, setDeckId] = useState<DeckStyleId>(() => loadSavedDeck());
  const [lightingId, setLightingId] = useState<MoodLightingId>(() => loadSavedLighting());
  const [lightingMenuOpen, setLightingMenuOpen] = useState<boolean>(false);
  const lightingMenuRef = useRef<HTMLDivElement | null>(null);
  const [oddsMode, setOddsMode] = useState<OddsDisplayMode>(() => loadSavedOddsMode());
  const [oddsMenuOpen, setOddsMenuOpen] = useState<boolean>(false);
  const oddsMenuRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState<boolean>(() => loadSavedMuted());
  const [stats, setStats] = useState<PlayerStats>(() => loadSavedStats());

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => {
    const initialAvatar = loadSavedAvatar();
    const eng = new PokerEngine(initialAvatar);
    engineRef.current = eng;
    return eng.startNewHand();
  });

  const [raiseAmount, setRaiseAmount] = useState<number>(150);
  const [studioOpen, setStudioOpen] = useState<boolean>(false);
  const [statsOpen, setStatsOpen] = useState<boolean>(false);
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [cameraIdx, setCameraIdx] = useState<number>(0);
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(TURN_TIMER_SECONDS);
  const [autoDeal, setAutoDeal] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_DEAL_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [nextHandLeft, setNextHandLeft] = useState<number>(AUTO_DEAL_SECONDS);
  const lastTickSecRef = useRef<number>(TURN_TIMER_SECONDS);
  const timeoutHandledSeqRef = useRef<number>(-1);
  const autoDealtHandRef = useRef<number>(-1);
  const turnKeyRef = useRef<string>('');

  // Sync audio mute
  useEffect(() => {
    pokerAudio.setMuted(muted);
  }, [muted]);

  // Trigger audio cues and session stats whenever game state advances
  const applySnapshot = useCallback((next: GameSnapshot, prevHandNum?: number) => {
    setSnapshot(next);
    sceneRef.current?.syncSnapshot(next);

    if (prevHandNum !== undefined && next.handNumber !== prevHandNum) {
      handStartStackRef.current = next.players[0].stack + next.players[0].totalBet;
    }

    const ev = next.lastEvent;
    if (ev) {
      if (ev.type === 'deal') {
        pokerAudio.playCardDeal(0);
        pokerAudio.playCardDeal(0.08);
        pokerAudio.playCardDeal(0.16);
      } else if (ev.type === 'flop') {
        pokerAudio.playCardFlip();
        pokerAudio.playCardDeal(0.08);
        pokerAudio.playCardDeal(0.16);
      } else if (ev.type === 'turn' || ev.type === 'river') {
        pokerAudio.playCardFlip();
      } else if (ev.type === 'bet') {
        pokerAudio.playChipClack(2);
      } else if (ev.type === 'allin') {
        pokerAudio.playAllIn();
      } else if (ev.type === 'check') {
        pokerAudio.playCheckKnock();
      } else if (ev.type === 'fold') {
        pokerAudio.playFold();
      } else if (ev.type === 'win' || ev.type === 'showdown') {
        const heroWon = next.winners.some((w) => w.playerId === 'hero');
        if (heroWon) pokerAudio.playWinChord();
        else pokerAudio.playChipClack(3);
      }
    }

    if (next.activeSeat === 0 && next.street !== 'showdown') {
      const hero = next.players[0];
      const minR = Math.min(hero.bet + hero.stack, next.currentBet + next.minRaise);
      setRaiseAmount(minR);
      pokerAudio.playTurnChime();
    }

    // Update persistent stats once per completed hand
    if (next.street === 'showdown' && recordedHandRef.current !== next.handNumber) {
      recordedHandRef.current = next.handNumber;
      const hero = next.players[0];
      const delta = hero.stack - handStartStackRef.current;
      const heroWinner = next.winners.find((w) => w.playerId === 'hero');
      setStats((prev) => {
        const updated: PlayerStats = {
          handsPlayed: prev.handsPlayed + 1,
          handsWon: prev.handsWon + (heroWinner ? 1 : 0),
          biggestPot: Math.max(prev.biggestPot, heroWinner ? heroWinner.amount : 0),
          netProfit: prev.netProfit + delta,
          bankroll: Math.max(DEFAULT_BUYIN, prev.bankroll + delta),
          showdownsWon: prev.showdownsWon + (heroWinner && heroWinner.handName !== 'Uncontested' ? 1 : 0),
        };
        saveStats(updated);
        return updated;
      });
    }
  }, []);

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container || sceneRef.current) return;

    const controller = new PokerSceneController(
      container,
      TABLE_THEMES[themeId],
      DECK_STYLES[deckId],
      MOOD_LIGHTING_PRESETS[lightingId],
      snapshot,
      {
        onProjectAnchors: (anchors: ProjectedSeatAnchor[]) => {
          anchors.forEach((a) => {
            const el = plateRefs.current[a.seatIndex];
            if (!el) return;
            if (!a.visible || a.seatIndex === 0) {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
              return;
            }
            el.style.opacity = '1';
            el.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) translate(-50%, -100%)`;
          });
        },
      },
    );
    sceneRef.current = controller;

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drive AI turns and all-in board runouts with smooth natural pacing
  useEffect(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    const eng = engineRef.current;
    if (!eng || studioOpen) return;

    if (snapshot.street !== 'idle' && snapshot.street !== 'showdown') {
      if (snapshot.activeSeat > 0) {
        const delay = 650 + Math.random() * 550;
        aiTimerRef.current = window.setTimeout(() => {
          const decision = eng.decideAIAction(snapshot.activeSeat);
          const next = eng.applyAction(snapshot.activeSeat, decision.action, decision.targetTotal);
          applySnapshot(next);
        }, delay);
      } else if (snapshot.activeSeat === -1) {
        // Everyone all-in: step out flop / turn / river / showdown smoothly
        aiTimerRef.current = window.setTimeout(() => {
          const next = eng.stepAllInBoard();
          applySnapshot(next);
        }, 950);
      }
    }

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [snapshot, studioOpen, applySnapshot]);

  // Smooth camera zoom when Avatar Studio opens/closes
  const handleToggleStudio = useCallback(() => {
    pokerAudio.unlock();
    setStudioOpen((prev) => {
      const next = !prev;
      if (next) {
        setStatsOpen(false);
        sceneRef.current?.setCameraPreset('avatar_studio');
      } else {
        sceneRef.current?.setCameraPreset(CAMERA_CYCLE[cameraIdx].id);
      }
      return next;
    });
  }, [cameraIdx]);

  const handleChangeAvatar = useCallback((next: AvatarConfig) => {
    setAvatar(next);
    saveAvatar(next);
    engineRef.current?.updateHeroAvatar(next);
    sceneRef.current?.updateHeroAvatar(next);
    setSnapshot((prev) => {
      const updated = { ...prev, players: [...prev.players] };
      updated.players[0] = {
        ...updated.players[0],
        avatar: { ...next },
        name: next.displayName.trim() || 'You',
      };
      return updated;
    });
  }, []);

  const handleChangeTheme = useCallback((id: TableThemeId) => {
    setThemeId(id);
    saveTheme(id);
    sceneRef.current?.applyTheme(TABLE_THEMES[id]);
  }, []);

  const handleChangeDeck = useCallback((id: DeckStyleId) => {
    setDeckId(id);
    saveDeck(id);
    sceneRef.current?.applyDeckStyle(DECK_STYLES[id]);
  }, []);

  const handleChangeLighting = useCallback((id: MoodLightingId) => {
    setLightingId(id);
    saveLighting(id);
    sceneRef.current?.applyMoodLighting(MOOD_LIGHTING_PRESETS[id]);
    setLightingMenuOpen(false);
  }, []);

  const handleChangeOddsMode = useCallback((mode: OddsDisplayMode) => {
    setOddsMode(mode);
    saveOddsMode(mode);
    setOddsMenuOpen(false);
  }, []);

  useEffect(() => {
    if (!lightingMenuOpen && !oddsMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (lightingMenuOpen && lightingMenuRef.current && !lightingMenuRef.current.contains(target)) {
        setLightingMenuOpen(false);
      }
      if (oddsMenuOpen && oddsMenuRef.current && !oddsMenuRef.current.contains(target)) {
        setOddsMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [lightingMenuOpen, oddsMenuOpen]);

  const handleCycleCamera = useCallback(() => {
    const nextIdx = (cameraIdx + 1) % CAMERA_CYCLE.length;
    setCameraIdx(nextIdx);
    if (!studioOpen) {
      sceneRef.current?.setCameraPreset(CAMERA_CYCLE[nextIdx].id);
    }
  }, [cameraIdx, studioOpen]);

  const handleToggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      saveMuted(next);
      return next;
    });
  }, []);

  const handleHeroAction = useCallback(
    (action: PlayerActionType, amount?: number, timedOut = false) => {
      pokerAudio.unlock();
      const eng = engineRef.current;
      if (!eng) return;
      const next = eng.applyAction(0, action, amount, { timedOut });
      applySnapshot(next);
    },
    [applySnapshot],
  );

  // Reset the 20s countdown whenever it becomes a new Hero decision point
  useEffect(() => {
    const heroTurnNow =
      snapshot.activeSeat === 0 &&
      snapshot.street !== 'showdown' &&
      snapshot.street !== 'idle';
    if (!heroTurnNow) {
      turnKeyRef.current = '';
      setTurnTimeLeft(TURN_TIMER_SECONDS);
      lastTickSecRef.current = TURN_TIMER_SECONDS;
      return;
    }
    const key = `${snapshot.handNumber}_${snapshot.street}_${snapshot.actionSeq}`;
    if (turnKeyRef.current !== key) {
      turnKeyRef.current = key;
      setTurnTimeLeft(TURN_TIMER_SECONDS);
      lastTickSecRef.current = TURN_TIMER_SECONDS;
    }
  }, [snapshot.activeSeat, snapshot.street, snapshot.handNumber, snapshot.actionSeq]);

  // Tick down the 20-second turn timer (paused while Avatar Studio is open)
  useEffect(() => {
    const heroTurnNow =
      snapshot.activeSeat === 0 &&
      snapshot.street !== 'showdown' &&
      snapshot.street !== 'idle';
    if (!heroTurnNow || studioOpen) return;

    const timerId = window.setInterval(() => {
      setTurnTimeLeft((prev) => {
        const next = Math.max(0, +(prev - 0.1).toFixed(1));
        const whole = Math.ceil(next);
        if (whole <= 5 && whole >= 1 && whole < lastTickSecRef.current) {
          lastTickSecRef.current = whole;
          pokerAudio.playTimerTick(whole <= 2);
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(timerId);
  }, [snapshot.activeSeat, snapshot.street, studioOpen]);

  // Auto-check (if free) or auto-fold (if facing a bet) when countdown hits 0
  useEffect(() => {
    const heroTurnNow =
      snapshot.activeSeat === 0 &&
      snapshot.street !== 'showdown' &&
      snapshot.street !== 'idle';
    if (!heroTurnNow || studioOpen || turnTimeLeft > 0) return;
    if (timeoutHandledSeqRef.current === snapshot.actionSeq) return;
    timeoutHandledSeqRef.current = snapshot.actionSeq;

    const heroSeat = snapshot.players[0];
    const callNeeded = Math.max(0, snapshot.currentBet - heroSeat.bet);
    handleHeroAction(callNeeded === 0 ? 'check' : 'fold', undefined, true);
  }, [turnTimeLeft, snapshot, studioOpen, handleHeroAction]);

  const handleResetTable = useCallback(() => {
    pokerAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    autoDealtHandRef.current = -1;
    eng.resetTable(avatar);
    const next = eng.getSnapshot();
    handStartStackRef.current = next.players[0].stack + next.players[0].totalBet;
    applySnapshot(next);
  }, [avatar, applySnapshot]);

  const handleNextHand = useCallback(() => {
    pokerAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (snapshot.freezeoutStatus !== 'active') {
      handleResetTable();
      return;
    }
    autoDealtHandRef.current = snapshot.handNumber;
    const prevHand = snapshot.handNumber;
    const next = eng.startNewHand();
    applySnapshot(next, prevHand);
  }, [snapshot, applySnapshot, handleResetTable]);

  const handleToggleAutoDeal = useCallback(() => {
    setAutoDeal((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_DEAL_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Reset the auto-deal countdown whenever a hand ends
  useEffect(() => {
    if (snapshot.street !== 'showdown') {
      setNextHandLeft(AUTO_DEAL_SECONDS);
      return;
    }
    setNextHandLeft(AUTO_DEAL_SECONDS);
  }, [snapshot.street, snapshot.handNumber]);

  // Tick down the auto-deal countdown after showdown (paused while Studio is open or freezeout ended)
  useEffect(() => {
    if (snapshot.street !== 'showdown' || snapshot.freezeoutStatus !== 'active' || !autoDeal || studioOpen) return;

    const timerId = window.setInterval(() => {
      setNextHandLeft((prev) => Math.max(0, +(prev - 0.1).toFixed(1)));
    }, 100);

    return () => window.clearInterval(timerId);
  }, [snapshot.street, snapshot.handNumber, snapshot.freezeoutStatus, autoDeal, studioOpen]);

  // Trigger next hand automatically when the showdown countdown reaches 0
  useEffect(() => {
    if (
      snapshot.street !== 'showdown' ||
      snapshot.freezeoutStatus !== 'active' ||
      !autoDeal ||
      studioOpen ||
      nextHandLeft > 0
    ) {
      return;
    }
    if (autoDealtHandRef.current === snapshot.handNumber) return;
    handleNextHand();
  }, [nextHandLeft, snapshot.street, snapshot.handNumber, snapshot.freezeoutStatus, autoDeal, studioOpen, handleNextHand]);

  // (handleResetTable moved above handleNextHand)

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setHudHidden((v) => !v);
        return;
      }
      if (studioOpen) return;
      const heroTurn = snapshot.activeSeat === 0 && snapshot.street !== 'showdown' && snapshot.street !== 'idle';
      if (e.key === ' ' && (snapshot.street === 'showdown' || snapshot.street === 'idle')) {
        e.preventDefault();
        handleNextHand();
        return;
      }
      if (!heroTurn) return;
      const toCall = snapshot.currentBet - snapshot.players[0].bet;
      if (e.key === 'f' || e.key === 'F') handleHeroAction('fold');
      else if (e.key === 'c' || e.key === 'C') handleHeroAction(toCall > 0 ? 'call' : 'check');
      else if (e.key === 'r' || e.key === 'R') handleHeroAction(snapshot.currentBet === 0 ? 'bet' : 'raise', raiseAmount);
      else if (e.key === 'a' || e.key === 'A') handleHeroAction('allin');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot, studioOpen, raiseAmount, handleHeroAction, handleNextHand]);

  const hero = snapshot.players[0];
  const isHeroTurn = snapshot.activeSeat === 0 && snapshot.street !== 'showdown' && snapshot.street !== 'idle';
  const toCall = Math.max(0, Math.min(hero.stack, snapshot.currentBet - hero.bet));
  const minRaiseTotal = Math.min(hero.bet + hero.stack, snapshot.currentBet + snapshot.minRaise);
  const maxRaiseTotal = hero.bet + hero.stack;
  const clampedRaise = Math.min(maxRaiseTotal, Math.max(minRaiseTotal, raiseAmount));

  const oddsSnapshot = useMemo(() => {
    if (oddsMode === 'off') return null;
    return computeViewableOdds(snapshot);
  }, [oddsMode, snapshot]);

  const setPotFraction = (fraction: number) => {
    const potBase = snapshot.pot + toCall;
    const raw =
      snapshot.currentBet === 0
        ? Math.round((snapshot.pot * fraction) / 25) * 25
        : Math.round((snapshot.currentBet + potBase * fraction) / 25) * 25;
    setRaiseAmount(Math.min(maxRaiseTotal, Math.max(minRaiseTotal, raw)));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0f14]">
      {/* Dedicated WebGL 3D Canvas Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Projected 3D Seat Nameplates for AI Opponents (updated directly via refs for zero frame overhead) */}
      <div className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${hudHidden || studioOpen ? 'opacity-0' : 'opacity-100'}`}>
        {snapshot.players.map((p, idx) => {
          if (idx === 0) return null;
          const isActive = snapshot.activeSeat === idx;
          const isDealer = snapshot.dealerSeat === idx;
          const isWinner = snapshot.winners.some((w) => w.playerId === p.id);
          return (
            <div
              key={p.id}
              ref={(el) => {
                plateRefs.current[idx] = el;
              }}
              className="fixed top-0 left-0 will-change-transform transition-opacity duration-150"
              style={{ opacity: 0 }}
            >
              <div
                className={`min-w-[126px] rounded-lg px-2.5 py-1.5 border shadow-lg ${
                  p.busted
                    ? 'border-white/5 bg-[#0d121a]/60 opacity-45'
                    : isWinner
                      ? 'border-[#d4af37] bg-[#1e1b10]/95'
                      : isActive
                        ? 'border-[#d4af37] bg-[#141a24]/95'
                        : p.folded
                          ? 'border-white/10 bg-[#0d121a]/75 opacity-70'
                          : 'border-white/12 bg-[#0d121a]/92'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-white truncate max-w-[92px]">
                    {p.name}
                  </span>
                  {isDealer && (
                    <span className="text-[10px] font-bold text-[#0e1319] bg-[#f4f0e4] rounded-full w-4 h-4 flex items-center justify-center shrink-0">
                      D
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-xs font-mono font-semibold text-[#e6c45c] tabular-nums">
                    ${p.stack.toLocaleString()}
                  </span>
                  {p.lastActionText && (
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        p.lastActionKind === 'winner'
                          ? 'text-[#f2d06b]'
                          : p.lastActionKind === 'fold'
                            ? 'text-[#8ea0b5]'
                            : p.lastActionKind === 'allin'
                              ? 'text-[#f87171]'
                              : 'text-[#cbd5e1]'
                      }`}
                    >
                      {p.lastActionText}
                    </span>
                  )}
                </div>
                {snapshot.street === 'showdown' && p.showCards && !p.folded && p.cards.length === 2 && (
                  <div className="flex items-center gap-1 mt-1.5 justify-center">
                    {p.cards.map((c) => (
                      <MiniCard key={c.id} card={c} size="sm" />
                    ))}
                  </div>
                )}
                {oddsMode === 'broadcast' && p.showCards && !p.folded && oddsSnapshot?.seatEquities[idx] && (
                  <div className="mt-1 pt-1 border-t border-white/10 flex items-center justify-between text-[10px] font-mono tabular-nums">
                    <span className="text-[#9fb0c4]">Win</span>
                    <span className="font-bold text-[#34d399]">
                      {oddsSnapshot.seatEquities[idx].winPct.toFixed(0)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Navigation Bar (clean 3-zone contract) */}
      <header
        className="fixed top-0 left-0 right-0 z-20 h-14 flex items-center justify-between gap-6 px-5 border-b border-white/10"
        style={{ backgroundColor: 'rgba(11, 15, 22, 0.90)' }}
      >
        <div
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Crown Felt
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#b6c4d4]">
          <button
            type="button"
            onClick={handleToggleStudio}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              studioOpen ? 'text-[#d4af37]' : ''
            }`}
          >
            <User className="w-4 h-4" />
            Avatar Studio
          </button>
          <button
            type="button"
            onClick={handleCycleCamera}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4" />
            View: {CAMERA_CYCLE[cameraIdx].label}
          </button>
          <div ref={lightingMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setLightingMenuOpen((v) => !v)}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                lightingMenuOpen ? 'text-[#d4af37]' : ''
              }`}
            >
              <Sun className="w-4 h-4" />
              Lighting
            </button>
            {lightingMenuOpen && (
              <div
                className="absolute top-10 left-1/2 -translate-x-1/2 w-[236px] rounded-xl border border-white/12 shadow-2xl p-1.5 z-40"
                style={{ backgroundColor: 'rgba(13, 18, 26, 0.97)' }}
              >
                {Object.values(MOOD_LIGHTING_PRESETS).map((m) => {
                  const active = m.id === lightingId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleChangeLighting(m.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#d4af37]/15 text-white'
                          : 'text-[#c7d3e0] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: m.swatch }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold truncate">{m.name}</span>
                        <span className="block text-[10px] text-[#8ea0b5] truncate">{m.description}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div ref={oddsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setLightingMenuOpen(false);
                setOddsMenuOpen((v) => !v);
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                oddsMenuOpen || oddsMode !== 'off' ? 'text-[#d4af37]' : ''
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Odds
            </button>
            {oddsMenuOpen && (
              <div
                className="absolute top-10 left-1/2 -translate-x-1/2 w-[240px] rounded-xl border border-white/12 shadow-2xl p-1.5 z-40"
                style={{ backgroundColor: 'rgba(13, 18, 26, 0.97)' }}
              >
                {Object.values(ODDS_MODE_PRESETS).map((o) => {
                  const active = o.id === oddsMode;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => handleChangeOddsMode(o.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#d4af37]/15 text-white'
                          : 'text-[#c7d3e0] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold truncate">{o.name}</span>
                        <span className="block text-[10px] text-[#8ea0b5] truncate">{o.description}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setStatsOpen((v) => !v);
              if (studioOpen) {
                setStudioOpen(false);
                sceneRef.current?.setCameraPreset(CAMERA_CYCLE[cameraIdx].id);
              }
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              statsOpen ? 'text-[#d4af37]' : ''
            }`}
          >
            <History className="w-4 h-4" />
            Stats
          </button>
          <button
            type="button"
            onClick={handleResetTable}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#9fb0c4] whitespace-nowrap tabular-nums">
            <span>Hand #{snapshot.handNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{snapshot.players.filter((p) => !p.busted).length}/6 Left</span>
            <span aria-hidden="true">·</span>
            <span className={snapshot.blindLevel > 1 ? 'text-white font-medium' : ''}>
              Blinds ${snapshot.smallBlind}/${snapshot.bigBlind}
            </span>
            <span aria-hidden="true">·</span>
            <span className={snapshot.ante > 0 ? 'text-[#e6c45c] font-semibold' : ''}>
              Ante ${snapshot.ante}
            </span>
            <span className="hidden lg:inline text-[11px] text-[#7c8fa6]">
              (Lvl {snapshot.blindLevel} · ↑ in {snapshot.handsUntilAnteUp})
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="w-9 h-9 rounded-md flex items-center justify-center text-[#d7e0ea] bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleToggleStudio}
            className="md:hidden px-3 py-1.5 rounded-md text-xs font-semibold bg-[#d4af37] text-[#0e1319] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Avatar
          </button>
        </div>
      </header>

      {/* Subtle Pot & Community Cards Strip (top center below header, zero viewport obstruction) */}
      {!studioOpen && !hudHidden && (
        <div className="pointer-events-none fixed top-[68px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
          <div
            className="flex items-center gap-3 px-4 py-1.5 rounded-lg border border-white/12 shadow-lg"
            style={{ backgroundColor: 'rgba(13, 18, 26, 0.90)' }}
          >
            <span className="text-xs text-[#9fb0c4] uppercase tracking-wider">Pot</span>
            <span className="text-base font-mono font-bold text-[#e6c45c] tabular-nums">
              ${snapshot.pot.toLocaleString()}
            </span>
            {snapshot.ante > 0 && (
              <>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-[#e6c45c] tabular-nums">
                  Ante ${snapshot.ante}
                </span>
              </>
            )}
            {snapshot.street !== 'idle' && (
              <>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-[#d7e0ea] capitalize">{snapshot.street}</span>
              </>
            )}
          </div>
          {snapshot.handNumber > 1 &&
            (snapshot.handNumber - 1) % ANTE_INTERVAL_HANDS === 0 &&
            snapshot.street === 'preflop' && (
              <div
                className="px-3 py-1 rounded-md border border-[#d4af37]/60 text-[11px] font-semibold text-[#f2d06b] shadow-md whitespace-nowrap"
                style={{ backgroundColor: 'rgba(18, 20, 26, 0.94)' }}
              >
                Level {snapshot.blindLevel}: Blinds ${snapshot.smallBlind}/${snapshot.bigBlind} · Ante ${snapshot.ante}
              </div>
            )}

          {snapshot.communityCards.length > 0 && (
            <div className="flex items-center gap-1.5">
              {snapshot.communityCards.map((c) => (
                <MiniCard key={c.id} card={c} size="sm" />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Showdown Winner / Freezeout Result Banner */}
      {!studioOpen && snapshot.street === 'showdown' && (snapshot.winners.length > 0 || snapshot.freezeoutStatus !== 'active') && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 px-5 py-3 rounded-xl border border-[#d4af37]/70 shadow-2xl ${
            oddsMode !== 'off' && !hudHidden ? 'bottom-[158px]' : 'bottom-[122px]'
          }`}
          style={{ backgroundColor: 'rgba(15, 20, 28, 0.95)' }}
        >
          {snapshot.freezeoutStatus === 'champion' && (
            <div className="text-sm font-bold text-[#f2d06b] tracking-tight whitespace-nowrap">
              Table Champion · 1st Place (${(DEFAULT_BUYIN * 6).toLocaleString()})
            </div>
          )}
          {snapshot.freezeoutStatus === 'eliminated' && (
            <div className="text-sm font-semibold text-[#fca5a5] whitespace-nowrap">
              Eliminated · Finished #{snapshot.heroFinishRank} of 6 (1 Buy-In Freezeout)
            </div>
          )}
          {snapshot.winners.map((w) => (
            <div key={w.playerId} className="flex items-center gap-2 text-sm whitespace-nowrap">
              <span className="font-semibold text-white">{w.name}</span>
              <span className="text-[#9fb0c4]">wins</span>
              <span className="font-mono font-bold text-[#e6c45c] tabular-nums">
                ${w.amount.toLocaleString()}
              </span>
              <span className="text-[#9fb0c4]">·</span>
              <span className="text-[#d7e0ea]">{w.handName}</span>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible Bottom Dock — Hero Hand + Betting Controls */}
      {!studioOpen && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(900px,94vw)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setHudHidden((v) => !v)}
            className="mb-1.5 px-3 py-1 rounded-md text-[11px] font-medium text-[#b6c4d4] hover:text-white border border-white/10 flex items-center gap-1 cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(13, 18, 26, 0.88)' }}
          >
            {hudHidden ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
              </>
            )}
          </button>

          {!hudHidden && (
            <div
              className="relative w-full rounded-xl border border-white/12 shadow-2xl overflow-hidden"
              style={{ backgroundColor: 'rgba(13, 18, 26, 0.94)' }}
            >
              {/* Slim Countdown Progress Bar along the top edge of the dock */}
              {isHeroTurn && (
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-white/[0.08] z-10">
                  <div
                    className={`h-full transition-colors duration-150 ${
                      turnTimeLeft <= 5
                        ? 'bg-[#ef4444]'
                        : turnTimeLeft <= 10
                          ? 'bg-[#f59e0b]'
                          : 'bg-[#d4af37]'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, (turnTimeLeft / TURN_TIMER_SECONDS) * 100))}%`,
                    }}
                  />
                </div>
              )}
              {snapshot.street === 'showdown' && snapshot.freezeoutStatus === 'active' && autoDeal && !studioOpen && (
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-white/[0.08] z-10">
                  <div
                    className="h-full bg-[#d4af37]"
                    style={{
                      width: `${Math.max(0, Math.min(100, (nextHandLeft / AUTO_DEAL_SECONDS) * 100))}%`,
                    }}
                  />
                </div>
              )}

              {/* Professional Viewable-Card Odds Bar */}
              {oddsMode !== 'off' && oddsSnapshot && (
                <div className="px-4 py-2 border-b border-white/10 bg-white/[0.03] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
                  {/* Left: Win / Tie Equity from viewable cards */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    {hero.folded ? (
                      <span className="text-[#8ea0b5]">
                        Folded · {oddsSnapshot.viewableCardCount} cards visible
                      </span>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="text-[#9fb0c4]">Win</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              oddsSnapshot.heroWinPct >= 50
                                ? 'text-[#34d399]'
                                : oddsSnapshot.heroWinPct >= 28
                                  ? 'text-[#f2d06b]'
                                  : 'text-[#e2e8f0]'
                            }`}
                          >
                            {oddsSnapshot.heroWinPct.toFixed(1)}%
                          </span>
                          {oddsSnapshot.heroTiePct >= 0.5 && (
                            <span className="font-mono text-[11px] text-[#9fb0c4] tabular-nums">
                              · Tie {oddsSnapshot.heroTiePct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="hidden sm:block w-20 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0">
                          <div
                            className="h-full bg-[#34d399]"
                            style={{ width: `${Math.min(100, oddsSnapshot.heroWinPct)}%` }}
                          />
                        </div>
                        <span className="hidden lg:inline text-[11px] text-[#8ea0b5] whitespace-nowrap">
                          ({oddsSnapshot.viewableCardCount} viewable · vs {Math.max(1, oddsSnapshot.activeContenders - 1)}){oddsSnapshot.isExact ? ' · Exact' : ''}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Center: Outs & Hit Odds (Pro HUD & Broadcast TV) */}
                  {(oddsMode === 'pro' || oddsMode === 'broadcast') && !hero.folded && (
                    <div className="flex items-center gap-2.5 text-[11px] whitespace-nowrap">
                      {(snapshot.street === 'flop' || snapshot.street === 'turn') && oddsSnapshot.outs > 0 ? (
                        <>
                          <span className="font-mono font-semibold text-[#f2d06b] tabular-nums">
                            {oddsSnapshot.outs} {oddsSnapshot.outs === 1 ? 'Out' : 'Outs'}
                          </span>
                          <span className="text-[#9fb0c4] truncate max-w-[180px]">
                            {oddsSnapshot.drawTags.map((d) => `${d.label} (${d.outs})`).join(' · ')}
                          </span>
                          <span className="font-mono text-[#cbd5e1] tabular-nums">
                            {snapshot.street === 'flop'
                              ? `Turn ${oddsSnapshot.nextCardHitPct.toFixed(0)}% · River ${oddsSnapshot.byRiverHitPct.toFixed(0)}%`
                              : `River ${oddsSnapshot.nextCardHitPct.toFixed(0)}%`}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#9fb0c4] tabular-nums">
                          {oddsSnapshot.spr > 0 ? `SPR ${oddsSnapshot.spr}` : 'No draws pending'}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Right: Pot Odds & Call EV */}
                  <div className="flex items-center gap-2 text-[11px] whitespace-nowrap ml-auto">
                    {toCall > 0 && snapshot.street !== 'showdown' ? (
                      <>
                        <span className="text-[#9fb0c4]">Pot Odds</span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {oddsSnapshot.potOddsRatio} ({oddsSnapshot.potOddsPct.toFixed(0)}%)
                        </span>
                        <span
                          className={`font-semibold ${
                            oddsSnapshot.callVerdict === 'plus_ev'
                              ? 'text-[#34d399]'
                              : oddsSnapshot.callVerdict === 'marginal'
                                ? 'text-[#fbbf24]'
                                : 'text-[#f87171]'
                          }`}
                        >
                          {oddsSnapshot.callVerdict === 'plus_ev'
                            ? '+EV Call'
                            : oddsSnapshot.callVerdict === 'marginal'
                              ? 'Marginal'
                              : '-EV Call'}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#9fb0c4] tabular-nums">
                        {snapshot.street === 'showdown'
                          ? 'Showdown'
                          : oddsSnapshot.spr > 0
                            ? `SPR ${oddsSnapshot.spr} · Free Check`
                            : 'Free Check'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-4">

              {/* Hero Info + Cards */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5">
                  {hero.cards.length === 2 ? (
                    hero.cards.map((c) => <MiniCard key={c.id} card={c} size="md" highlight={isHeroTurn} />)
                  ) : (
                    <div className="h-[52px] flex items-center text-xs text-[#8ea0b5]">Waiting…</div>
                  )}
                </div>
                <div className="min-w-[120px]">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white truncate max-w-[130px]">
                      {hero.name}
                    </span>
                    {snapshot.dealerSeat === 0 && (
                      <span className="text-[10px] font-bold text-[#0e1319] bg-[#f4f0e4] rounded-full w-4 h-4 flex items-center justify-center shrink-0">
                        D
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-mono font-bold text-[#e6c45c] tabular-nums">
                    ${hero.stack.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#9fb0c4] truncate max-w-[155px]">
                    {hero.handEvalLabel || hero.lastActionText || 'Seated'}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              {snapshot.street === 'showdown' || snapshot.street === 'idle' || snapshot.freezeoutStatus !== 'active' ? (
                <div className="flex items-center gap-2.5">
                  {snapshot.street === 'showdown' && snapshot.freezeoutStatus === 'active' && (
                    <button
                      type="button"
                      onClick={handleToggleAutoDeal}
                      className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        autoDeal
                          ? 'border-white/15 bg-white/[0.06] text-[#d7e0ea] hover:bg-white/[0.12]'
                          : 'border-[#d4af37]/50 bg-[#d4af37]/12 text-[#f2d06b] hover:bg-[#d4af37]/20'
                      }`}
                    >
                      {autoDeal ? 'Pause Auto-Deal' : 'Resume Auto-Deal'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNextHand}
                    className="px-6 py-2.5 rounded-lg bg-[#d4af37] hover:bg-[#e1be4d] text-[#0e1319] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    {snapshot.freezeoutStatus !== 'active'
                      ? `New Freezeout ($${DEFAULT_BUYIN.toLocaleString()})`
                      : `Deal Next Hand${snapshot.street === 'showdown' && autoDeal ? ` (${Math.ceil(nextHandLeft)}s)` : ''}`}
                  </button>
                </div>
              ) : isHeroTurn ? (
                <div className="flex-1 flex flex-col gap-2 w-full md:w-auto">
                  {/* Raise Slider & Quick Pot Buttons */}
                  {maxRaiseTotal > snapshot.currentBet && (
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 shrink-0">
                        {[
                          { label: '½ Pot', fn: () => setPotFraction(0.5) },
                          { label: '¾ Pot', fn: () => setPotFraction(0.75) },
                          { label: 'Pot', fn: () => setPotFraction(1) },
                          { label: 'Max', fn: () => setRaiseAmount(maxRaiseTotal) },
                        ].map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={q.fn}
                            className="px-2 py-1 text-[11px] font-medium rounded bg-white/[0.06] hover:bg-white/[0.14] text-[#d7e0ea] cursor-pointer transition-colors whitespace-nowrap"
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                      <input
                        type="range"
                        min={minRaiseTotal}
                        max={maxRaiseTotal}
                        step={25}
                        value={clampedRaise}
                        onChange={(e) => setRaiseAmount(parseInt(e.target.value, 10))}
                        className="poker-slider flex-1 min-w-[90px]"
                      />
                      <span className="text-xs font-mono font-semibold text-white tabular-nums min-w-[60px] text-right">
                        ${clampedRaise.toLocaleString()}
                      </span>
                    </div>
                  )}

                  {/* Primary Action Buttons + Countdown Readout */}
                  <div className="flex items-center gap-2 justify-between md:justify-end">
                    <div className="flex items-center gap-1.5 mr-auto md:mr-2 whitespace-nowrap">
                      <span
                        className={`text-sm font-mono font-bold tabular-nums ${
                          turnTimeLeft <= 5
                            ? 'text-[#f87171]'
                            : turnTimeLeft <= 10
                              ? 'text-[#fbbf24]'
                              : 'text-[#e6c45c]'
                        }`}
                      >
                        {Math.ceil(turnTimeLeft)}s
                      </span>
                      <span className="text-[11px] text-[#8ea0b5] hidden sm:inline">
                        · {toCall === 0 ? 'Auto-Check' : 'Auto-Fold'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHeroAction('fold')}
                      className="px-4 py-2.5 rounded-lg bg-[#2a1d21] hover:bg-[#3d262c] border border-[#b42336]/50 text-[#fecaca] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Fold
                    </button>
                    <button
                      type="button"
                      onClick={() => handleHeroAction(toCall > 0 ? 'call' : 'check')}
                      className="px-5 py-2.5 rounded-lg bg-[#1d2d3f] hover:bg-[#273d55] border border-white/15 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      {toCall > 0 ? `Call $${toCall.toLocaleString()}` : 'Check'}
                    </button>
                    {maxRaiseTotal > snapshot.currentBet && (
                      <button
                        type="button"
                        onClick={() =>
                          handleHeroAction(
                            clampedRaise >= maxRaiseTotal
                              ? 'allin'
                              : snapshot.currentBet === 0
                                ? 'bet'
                                : 'raise',
                            clampedRaise,
                          )
                        }
                        className="px-5 py-2.5 rounded-lg bg-[#d4af37] hover:bg-[#e1be4d] text-[#0e1319] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                      >
                        {clampedRaise >= maxRaiseTotal
                          ? `All-In $${maxRaiseTotal.toLocaleString()}`
                          : snapshot.currentBet === 0
                            ? `Bet $${clampedRaise.toLocaleString()}`
                            : `Raise to $${clampedRaise.toLocaleString()}`}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-sm text-[#9fb0c4] whitespace-nowrap">
                  {snapshot.activeSeat > 0
                    ? `${snapshot.players[snapshot.activeSeat].name} is thinking…`
                    : 'Revealing board…'}
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Avatar Studio Side Drawer */}
      {studioOpen && (
        <AvatarStudio
          avatar={avatar}
          themeId={themeId}
          deckId={deckId}
          lightingId={lightingId}
          oddsMode={oddsMode}
          onChangeAvatar={handleChangeAvatar}
          onChangeTheme={handleChangeTheme}
          onChangeDeck={handleChangeDeck}
          onChangeLighting={handleChangeLighting}
          onChangeOddsMode={handleChangeOddsMode}
          onClose={handleToggleStudio}
        />
      )}

      {/* Session Stats & Action Log Drawer */}
      {statsOpen && !studioOpen && (
        <StatsLogPanel
          stats={stats}
          logs={snapshot.logs}
          onClose={() => setStatsOpen(false)}
        />
      )}
    </div>
  );
}
