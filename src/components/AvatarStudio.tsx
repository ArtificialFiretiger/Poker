import { useState } from 'react';
import { Check, Shuffle, X } from 'lucide-react';
import {
  ACCENT_COLORS,
  AVATAR_TEMPLATES,
  DECK_STYLES,
  EYE_COLORS,
  HAIR_COLORS,
  MOOD_LIGHTING_PRESETS,
  ODDS_MODE_PRESETS,
  OUTFIT_COLORS,
  SKIN_TONES,
  TABLE_THEMES,
} from '../game/presets';
import type {
  AvatarConfig,
  DeckStyleId,
  EyewearStyle,
  FacialHairStyle,
  HairStyle,
  HeadwearStyle,
  MoodLightingId,
  OddsDisplayMode,
  OutfitStyle,
  ProtectorStyle,
  TableThemeId,
} from '../game/types';

interface AvatarStudioProps {
  avatar: AvatarConfig;
  themeId: TableThemeId;
  deckId: DeckStyleId;
  lightingId: MoodLightingId;
  oddsMode: OddsDisplayMode;
  onChangeAvatar: (next: AvatarConfig) => void;
  onChangeTheme: (id: TableThemeId) => void;
  onChangeDeck: (id: DeckStyleId) => void;
  onChangeLighting: (id: MoodLightingId) => void;
  onChangeOddsMode: (mode: OddsDisplayMode) => void;
  onClose: () => void;
}

type StudioTab = 'identity' | 'outfit' | 'gear' | 'table';

const HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'slick', label: 'Slick Back' },
  { id: 'crop', label: 'Short Crop' },
  { id: 'pompadour', label: 'Pompadour' },
  { id: 'curly', label: 'Curly' },
  { id: 'bob', label: 'Classic Bob' },
  { id: 'long', label: 'Long' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'bald', label: 'Bald' },
];

const FACIAL_HAIR: Array<{ id: FacialHairStyle; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'beard', label: 'Full Beard' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'goatee', label: 'Goatee' },
];

const OUTFIT_STYLES: Array<{ id: OutfitStyle; label: string }> = [
  { id: 'tuxedo', label: 'Tuxedo' },
  { id: 'suit', label: 'Tailored Suit' },
  { id: 'waistcoat', label: 'Waistcoat' },
  { id: 'jacket', label: 'Leather Jacket' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'polo', label: 'Polo' },
];

const EYEWEAR_STYLES: Array<{ id: EyewearStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'aviator', label: 'Aviators' },
  { id: 'classic', label: 'Classic' },
  { id: 'round', label: 'Round Gold' },
  { id: 'visor', label: 'Shield' },
];

const HEADWEAR_STYLES: Array<{ id: HeadwearStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fedora', label: 'Fedora' },
  { id: 'cowboy', label: 'Cowboy' },
  { id: 'cap', label: 'Cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'bandana', label: 'Headband' },
];

const PROTECTORS: Array<{ id: ProtectorStyle; label: string }> = [
  { id: 'gold_coin', label: 'Gold Coin' },
  { id: 'trophy', label: 'Mini Trophy' },
  { id: 'emerald_chip', label: 'Emerald Chip' },
  { id: 'lucky_die', label: 'Ruby Die' },
  { id: 'horseshoe', label: 'Horseshoe' },
];

function SwatchRow({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: Array<{ id: string; label: string; hex: string }>;
  value: string;
  onSelect: (hex: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-[#9fb0c4]">{label}</div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value.toLowerCase() === o.hex.toLowerCase();
          return (
            <button
              key={o.id}
              type="button"
              title={o.label}
              onClick={() => onSelect(o.hex)}
              className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                active ? 'border-[#d4af37] scale-110' : 'border-white/20 hover:scale-105'
              }`}
              style={{ backgroundColor: o.hex }}
            >
              {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OptionGrid<T extends string>({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: Array<{ id: T; label: string }>;
  value: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-[#9fb0c4]">{label}</div>
      <div className="grid grid-cols-2 gap-1.5">
        {options.map((o) => {
          const active = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelect(o.id)}
              className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer whitespace-nowrap truncate ${
                active
                  ? 'bg-[#d4af37] text-[#0e1319] border-[#d4af37]'
                  : 'bg-white/[0.04] text-[#e4e9f0] border-white/10 hover:bg-white/[0.09]'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AvatarStudio({
  avatar,
  themeId,
  deckId,
  lightingId,
  oddsMode,
  onChangeAvatar,
  onChangeTheme,
  onChangeDeck,
  onChangeLighting,
  onChangeOddsMode,
  onClose,
}: AvatarStudioProps) {
  const [tab, setTab] = useState<StudioTab>('identity');

  const update = (patch: Partial<AvatarConfig>) => {
    onChangeAvatar({ ...avatar, ...patch });
  };

  const randomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    onChangeAvatar({
      ...avatar,
      skinTone: pick(SKIN_TONES).hex,
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS).hex,
      eyeColor: pick(EYE_COLORS).hex,
      outfitStyle: pick(OUTFIT_STYLES).id,
      outfitColor: pick(OUTFIT_COLORS).hex,
      accentColor: pick(ACCENT_COLORS).hex,
      facialHair: pick(FACIAL_HAIR).id,
      eyewear: pick(EYEWEAR_STYLES).id,
      eyewearColor: pick(ACCENT_COLORS).hex,
      headwear: pick(HEADWEAR_STYLES).id,
      headwearColor: pick(OUTFIT_COLORS).hex,
      protector: pick(PROTECTORS).id,
    });
  };

  return (
    <aside
      className="fixed top-16 right-4 bottom-4 w-[356px] max-w-[calc(100vw-2rem)] z-30 flex flex-col rounded-xl border border-white/12 shadow-2xl overflow-hidden"
      style={{ backgroundColor: 'rgba(13, 18, 26, 0.96)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
        <div>
          <h2 className="text-base font-semibold text-white tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            Avatar Studio
          </h2>
          <p className="text-xs text-[#9fb0c4]">Live preview at your table seat</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={randomize}
            title="Randomize look"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[#d7e0ea] bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Avatar Studio"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[#d7e0ea] bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Player Name & Preset Templates */}
      <div className="px-4 py-3 border-b border-white/10 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="player-name" className="text-xs font-medium text-[#9fb0c4] block">
            Display Name
          </label>
          <input
            id="player-name"
            type="text"
            maxLength={18}
            value={avatar.displayName}
            onChange={(e) => update({ displayName: e.target.value })}
            placeholder="Your name"
            className="w-full px-3 py-2 text-sm rounded-md bg-white/[0.06] border border-white/12 text-white focus:outline-none focus:border-[#d4af37]"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {AVATAR_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => update(tpl.config)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] text-[#d7e0ea] hover:bg-[#d4af37]/20 hover:text-[#f2d06b] border border-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Segmented Category Tabs */}
      <div className="grid grid-cols-4 gap-1 p-2 border-b border-white/10">
        {(
          [
            { id: 'identity', label: 'Look' },
            { id: 'outfit', label: 'Outfit' },
            { id: 'gear', label: 'Gear' },
            { id: 'table', label: 'Table' },
          ] as Array<{ id: StudioTab; label: string }>
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-[#d4af37] text-[#0e1319]' : 'text-[#9fb0c4] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Options */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {tab === 'identity' && (
          <>
            <SwatchRow
              label="Skin Tone"
              options={SKIN_TONES}
              value={avatar.skinTone}
              onSelect={(skinTone) => update({ skinTone })}
            />
            <OptionGrid
              label="Hairstyle"
              options={HAIR_STYLES}
              value={avatar.hairStyle}
              onSelect={(hairStyle) => update({ hairStyle })}
            />
            <SwatchRow
              label="Hair Color"
              options={HAIR_COLORS}
              value={avatar.hairColor}
              onSelect={(hairColor) => update({ hairColor })}
            />
            <OptionGrid
              label="Facial Hair"
              options={FACIAL_HAIR}
              value={avatar.facialHair}
              onSelect={(facialHair) => update({ facialHair })}
            />
            <SwatchRow
              label="Eye Color"
              options={EYE_COLORS}
              value={avatar.eyeColor}
              onSelect={(eyeColor) => update({ eyeColor })}
            />
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#9fb0c4]">
                  <span>Shoulder Build</span>
                  <span className="tabular-nums text-white">{Math.round(avatar.shoulderWidth * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.12}
                  step={0.01}
                  value={avatar.shoulderWidth}
                  onChange={(e) => update({ shoulderWidth: parseFloat(e.target.value) })}
                  className="poker-slider w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#9fb0c4]">
                  <span>Head Proportion</span>
                  <span className="tabular-nums text-white">{Math.round(avatar.headScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.92}
                  max={1.08}
                  step={0.01}
                  value={avatar.headScale}
                  onChange={(e) => update({ headScale: parseFloat(e.target.value) })}
                  className="poker-slider w-full"
                />
              </div>
            </div>
          </>
        )}

        {tab === 'outfit' && (
          <>
            <OptionGrid
              label="Wardrobe Style"
              options={OUTFIT_STYLES}
              value={avatar.outfitStyle}
              onSelect={(outfitStyle) => update({ outfitStyle })}
            />
            <SwatchRow
              label="Primary Fabric"
              options={OUTFIT_COLORS}
              value={avatar.outfitColor}
              onSelect={(outfitColor) => update({ outfitColor })}
            />
            <SwatchRow
              label="Tie & Trim Accent"
              options={ACCENT_COLORS}
              value={avatar.accentColor}
              onSelect={(accentColor) => update({ accentColor })}
            />
          </>
        )}

        {tab === 'gear' && (
          <>
            <OptionGrid
              label="Eyewear"
              options={EYEWEAR_STYLES}
              value={avatar.eyewear}
              onSelect={(eyewear) => update({ eyewear })}
            />
            {avatar.eyewear !== 'none' && (
              <SwatchRow
                label="Frame Finish"
                options={ACCENT_COLORS}
                value={avatar.eyewearColor}
                onSelect={(eyewearColor) => update({ eyewearColor })}
              />
            )}
            <OptionGrid
              label="Headwear"
              options={HEADWEAR_STYLES}
              value={avatar.headwear}
              onSelect={(headwear) => update({ headwear })}
            />
            {avatar.headwear !== 'none' && (
              <SwatchRow
                label="Hat Color"
                options={OUTFIT_COLORS}
                value={avatar.headwearColor}
                onSelect={(headwearColor) => update({ headwearColor })}
              />
            )}
            <OptionGrid
              label="Table Card Protector"
              options={PROTECTORS}
              value={avatar.protector}
              onSelect={(protector) => update({ protector })}
            />
          </>
        )}

        {tab === 'table' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9fb0c4]">Championship Felt Theme</div>
              <div className="space-y-1.5">
                {Object.values(TABLE_THEMES).map((t) => {
                  const active = t.id === themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTheme(t.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d4af37] bg-[#d4af37]/12 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#c7d3e0] hover:bg-white/[0.07]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: t.swatch }}
                      />
                      <span className="text-sm font-medium">{t.name}</span>
                      {active && <Check className="w-4 h-4 text-[#d4af37] ml-auto" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9fb0c4]">Playing Card Back</div>
              <div className="grid grid-cols-2 gap-2">
                {Object.values(DECK_STYLES).map((d) => {
                  const active = d.id === deckId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onChangeDeck(d.id)}
                      className={`flex flex-col gap-2 p-2.5 rounded-md border transition-colors cursor-pointer text-left ${
                        active
                          ? 'border-[#d4af37] bg-[#d4af37]/12 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#c7d3e0] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div
                        className="w-full h-11 rounded border border-white/20 flex items-center justify-center text-sm font-bold"
                        style={{ backgroundColor: d.primary, color: d.accent }}
                      >
                        ♛
                      </div>
                      <span className="text-xs font-medium truncate">{d.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9fb0c4]">Mood Lighting</div>
              <div className="space-y-1.5">
                {Object.values(MOOD_LIGHTING_PRESETS).map((m) => {
                  const active = m.id === lightingId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeLighting(m.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d4af37] bg-[#d4af37]/12 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#c7d3e0] hover:bg-white/[0.07]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: m.swatch }}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium leading-tight truncate">{m.name}</span>
                        <span className="block text-[11px] text-[#8ea0b5] truncate">{m.description}</span>
                      </span>
                      {active && <Check className="w-4 h-4 text-[#d4af37] ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9fb0c4]">Professional Odds HUD</div>
              <div className="space-y-1.5">
                {Object.values(ODDS_MODE_PRESETS).map((o) => {
                  const active = o.id === oddsMode;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onChangeOddsMode(o.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d4af37] bg-[#d4af37]/12 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#c7d3e0] hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium leading-tight truncate">{o.name}</span>
                        <span className="block text-[11px] text-[#8ea0b5] truncate">{o.description}</span>
                      </span>
                      {active && <Check className="w-4 h-4 text-[#d4af37] ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer Save/Return CTA */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 px-4 rounded-md bg-[#d4af37] hover:bg-[#e1be4d] text-[#0e1319] font-semibold text-sm transition-colors cursor-pointer"
        >
          Back to Table
        </button>
      </div>
    </aside>
  );
}
