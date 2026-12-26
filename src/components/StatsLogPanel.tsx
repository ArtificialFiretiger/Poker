import { X } from 'lucide-react';
import type { LogEntry, PlayerStats } from '../game/types';

interface StatsLogPanelProps {
  stats: PlayerStats;
  logs: LogEntry[];
  onClose: () => void;
}

export function StatsLogPanel({ stats, logs, onClose }: StatsLogPanelProps) {
  const winRate =
    stats.handsPlayed > 0 ? Math.round((stats.handsWon / stats.handsPlayed) * 100) : 0;

  return (
    <aside
      className="fixed top-16 left-4 bottom-4 w-[320px] max-w-[calc(100vw-2rem)] z-30 flex flex-col rounded-xl border border-white/12 shadow-2xl overflow-hidden"
      style={{ backgroundColor: 'rgba(13, 18, 26, 0.96)' }}
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
        <h2 className="text-base font-semibold text-white tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
          Session & Action Log
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stats"
          className="w-8 h-8 rounded-md flex items-center justify-center text-[#d7e0ea] bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 gap-px bg-white/10 border-b border-white/10">
        <div className="bg-[#0e131b] p-3.5">
          <div className="text-xs text-[#8ea0b5]">Hands Played</div>
          <div className="text-lg font-semibold text-white tabular-nums mt-0.5">{stats.handsPlayed}</div>
        </div>
        <div className="bg-[#0e131b] p-3.5">
          <div className="text-xs text-[#8ea0b5]">Win Rate</div>
          <div className="text-lg font-semibold text-white tabular-nums mt-0.5">{winRate}%</div>
        </div>
        <div className="bg-[#0e131b] p-3.5">
          <div className="text-xs text-[#8ea0b5]">Biggest Pot</div>
          <div className="text-lg font-semibold text-[#e6c45c] tabular-nums mt-0.5">
            ${stats.biggestPot.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#0e131b] p-3.5">
          <div className="text-xs text-[#8ea0b5]">Net Session</div>
          <div
            className={`text-lg font-semibold tabular-nums mt-0.5 ${
              stats.netProfit >= 0 ? 'text-[#4ade80]' : 'text-[#f87171]'
            }`}
          >
            {stats.netProfit >= 0 ? '+' : '-'}${Math.abs(stats.netProfit).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Hand History Log */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        <div className="text-xs font-medium text-[#8ea0b5] pb-1">Recent Actions</div>
        {logs.length === 0 ? (
          <div className="text-xs text-[#6f8299]">No actions recorded yet.</div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className={`text-xs leading-relaxed pb-1.5 border-b border-white/[0.06] ${
                entry.tone === 'win'
                  ? 'text-[#f2d06b] font-medium'
                  : entry.tone === 'fold'
                    ? 'text-[#8ea0b5]'
                    : entry.tone === 'bet'
                      ? 'text-white'
                      : 'text-[#b6c4d4]'
              }`}
            >
              {entry.text}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
