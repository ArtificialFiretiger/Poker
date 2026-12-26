import { RANK_LABEL, SUIT_SYMBOL } from '../game/handEvaluator';
import type { Card } from '../game/types';

interface MiniCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

export function MiniCard({ card, size = 'md', highlight = false }: MiniCardProps) {
  const isRed = card.suit === 'h' || card.suit === 'd';
  const rank = card.rank === 10 ? '10' : RANK_LABEL[card.rank];
  const suit = SUIT_SYMBOL[card.suit];

  const dims =
    size === 'sm'
      ? 'w-7 h-10 text-[11px] rounded'
      : size === 'lg'
        ? 'w-12 h-[68px] text-base rounded-md'
        : 'w-9 h-[52px] text-sm rounded-md';

  return (
    <div
      className={`${dims} relative flex flex-col items-center justify-center bg-[#faf8f2] border font-bold select-none shadow-md shrink-0 ${
        highlight ? 'border-[#d4af37] ring-2 ring-[#d4af37]/60' : 'border-black/20'
      } ${isRed ? 'text-[#b91c2b]' : 'text-[#181c24]'}`}
      style={{ fontFamily: 'var(--font-display)' }}
    >
      <span className="leading-none tracking-tight">{rank}</span>
      <span className="leading-none mt-0.5 text-[1.05em]">{suit}</span>
    </div>
  );
}
