import type {
  AIPersonality,
  AvatarConfig,
  DeckStyle,
  DeckStyleId,
  MoodLightingId,
  MoodLightingPreset,
  OddsDisplayMode,
  OddsOptionPreset,
  PlayerStats,
  TableTheme,
  TableThemeId,
} from './types';

export const STORAGE_KEYS = {
  avatar: 'crown_felt_avatar_v1',
  theme: 'crown_felt_theme_v1',
  deck: 'crown_felt_deck_v1',
  lighting: 'crown_felt_lighting_v1',
  odds: 'crown_felt_odds_v1',
  stats: 'crown_felt_stats_v1',
  muted: 'crown_felt_muted_v1',
};

export const SKIN_TONES = [
  { id: 'porcelain', label: 'Porcelain', hex: '#f3d4be' },
  { id: 'warm_sand', label: 'Warm Sand', hex: '#e2b591' },
  { id: 'golden', label: 'Golden', hex: '#cc9366' },
  { id: 'bronze', label: 'Bronze', hex: '#a56b43' },
  { id: 'chestnut', label: 'Chestnut', hex: '#7c4c2f' },
  { id: 'espresso', label: 'Espresso', hex: '#523220' },
];

export const HAIR_COLORS = [
  { id: 'jet', label: 'Jet Black', hex: '#1c1917' },
  { id: 'espresso', label: 'Dark Brown', hex: '#3b2619' },
  { id: 'auburn', label: 'Auburn', hex: '#783520' },
  { id: 'chestnut', label: 'Chestnut', hex: '#644128' },
  { id: 'blonde', label: 'Honey Blonde', hex: '#d4ab62' },
  { id: 'platinum', label: 'Platinum', hex: '#e5dfd3' },
  { id: 'silver', label: 'Silver Fox', hex: '#9ca3af' },
  { id: 'burgundy', label: 'Crimson Tint', hex: '#6f1d2f' },
];

export const EYE_COLORS = [
  { id: 'brown', label: 'Amber Brown', hex: '#4a2e1a' },
  { id: 'hazel', label: 'Hazel', hex: '#6b5b34' },
  { id: 'emerald', label: 'Emerald', hex: '#2e6f56' },
  { id: 'sapphire', label: 'Steel Blue', hex: '#325a80' },
  { id: 'slate', label: 'Charcoal', hex: '#2f3540' },
];

export const OUTFIT_COLORS = [
  { id: 'obsidian', label: 'Obsidian', hex: '#1f242d' },
  { id: 'navy', label: 'Midnight Navy', hex: '#1d3252' },
  { id: 'emerald', label: 'Racing Green', hex: '#194335' },
  { id: 'oxblood', label: 'Oxblood', hex: '#5c1d28' },
  { id: 'slate', label: 'Charcoal Slate', hex: '#3d4552' },
  { id: 'ivory', label: 'Ivory Cream', hex: '#ddd6c7' },
  { id: 'camel', label: 'Camel Tan', hex: '#9e7a52' },
  { id: 'plum', label: 'Royal Plum', hex: '#43274a' },
];

export const ACCENT_COLORS = [
  { id: 'gold', label: 'Brushed Gold', hex: '#d4af37' },
  { id: 'crimson', label: 'Crimson Silk', hex: '#b42336' },
  { id: 'ice', label: 'Ice Silver', hex: '#cbd5e1' },
  { id: 'emerald', label: 'Emerald', hex: '#1e825f' },
  { id: 'sapphire', label: 'Cobalt', hex: '#2563eb' },
  { id: 'copper', label: 'Copper', hex: '#b86b3a' },
];

export const TABLE_THEMES: Record<TableThemeId, TableTheme> = {
  emerald: {
    id: 'emerald',
    name: 'Emerald Classic',
    feltPrimary: '#13573c',
    feltEdge: '#0b3826',
    feltAccent: '#d4af37',
    railWood: '#3a2216',
    leatherColor: '#1b1615',
    trimMetal: '#c8a346',
    carpetColor: '#171c22',
    lightTint: '#ffe8c2',
    swatch: '#13573c',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight High-Roller',
    feltPrimary: '#163554',
    feltEdge: '#0c2034',
    feltAccent: '#d9c48c',
    railWood: '#22242a',
    leatherColor: '#14171d',
    trimMetal: '#c2cbd6',
    carpetColor: '#12151b',
    lightTint: '#e8f0ff',
    swatch: '#163554',
  },
  crimson: {
    id: 'crimson',
    name: 'Monte Carlo Velvet',
    feltPrimary: '#5e1a24',
    feltEdge: '#380e15',
    feltAccent: '#dfb958',
    railWood: '#2c1712',
    leatherColor: '#1a1212',
    trimMetal: '#d1a849',
    carpetColor: '#191416',
    lightTint: '#ffdfbe',
    swatch: '#5e1a24',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Tournament',
    feltPrimary: '#222831',
    feltEdge: '#14181e',
    feltAccent: '#d4af37',
    railWood: '#282522',
    leatherColor: '#131417',
    trimMetal: '#d4af37',
    carpetColor: '#111418',
    lightTint: '#fff0d6',
    swatch: '#222831',
  },
};

export const DECK_STYLES: Record<DeckStyleId, DeckStyle> = {
  classic_red: {
    id: 'classic_red',
    name: 'Casino Red',
    primary: '#8f1d27',
    secondary: '#591016',
    accent: '#e7cf91',
  },
  royal_blue: {
    id: 'royal_blue',
    name: 'Royal Navy',
    primary: '#183d6b',
    secondary: '#0d223d',
    accent: '#d9e3f0',
  },
  noir_gold: {
    id: 'noir_gold',
    name: 'Noir Gold',
    primary: '#1a1d24',
    secondary: '#0e1015',
    accent: '#d4af37',
  },
  emerald_crest: {
    id: 'emerald_crest',
    name: 'Emerald Crest',
    primary: '#134e38',
    secondary: '#0a2d20',
    accent: '#dfbf67',
  },
};

export const DEFAULT_HERO_AVATAR: AvatarConfig = {
  displayName: 'You',
  skinTone: '#e2b591',
  hairStyle: 'slick',
  hairColor: '#3b2619',
  eyeColor: '#4a2e1a',
  outfitStyle: 'tuxedo',
  outfitColor: '#1f242d',
  accentColor: '#d4af37',
  facialHair: 'stubble',
  eyewear: 'aviator',
  eyewearColor: '#d4af37',
  headwear: 'none',
  headwearColor: '#1f242d',
  protector: 'gold_coin',
  headScale: 1,
  shoulderWidth: 1.02,
};

export interface AvatarPresetTemplate {
  id: string;
  label: string;
  config: Partial<AvatarConfig>;
}

export const AVATAR_TEMPLATES: AvatarPresetTemplate[] = [
  {
    id: 'high_roller',
    label: 'High Roller',
    config: {
      hairStyle: 'slick',
      hairColor: '#1c1917',
      outfitStyle: 'tuxedo',
      outfitColor: '#1f242d',
      accentColor: '#d4af37',
      facialHair: 'stubble',
      eyewear: 'aviator',
      eyewearColor: '#d4af37',
      headwear: 'none',
      protector: 'trophy',
    },
  },
  {
    id: 'maverick',
    label: 'Maverick',
    config: {
      hairStyle: 'pompadour',
      hairColor: '#783520',
      outfitStyle: 'waistcoat',
      outfitColor: '#5c1d28',
      accentColor: '#d4af37',
      facialHair: 'mustache',
      eyewear: 'none',
      headwear: 'cowboy',
      headwearColor: '#3b2619',
      protector: 'horseshoe',
    },
  },
  {
    id: 'strategist',
    label: 'Strategist',
    config: {
      hairStyle: 'bob',
      hairColor: '#1c1917',
      outfitStyle: 'suit',
      outfitColor: '#1d3252',
      accentColor: '#cbd5e1',
      facialHair: 'none',
      eyewear: 'round',
      eyewearColor: '#d4af37',
      headwear: 'none',
      protector: 'emerald_chip',
    },
  },
  {
    id: 'night_owl',
    label: 'Grinder',
    config: {
      hairStyle: 'crop',
      hairColor: '#644128',
      outfitStyle: 'hoodie',
      outfitColor: '#3d4552',
      accentColor: '#b42336',
      facialHair: 'goatee',
      eyewear: 'visor',
      eyewearColor: '#1f242d',
      headwear: 'cap',
      headwearColor: '#1f242d',
      protector: 'lucky_die',
    },
  },
  {
    id: 'syndicate',
    label: 'Classic Pro',
    config: {
      hairStyle: 'slick',
      hairColor: '#9ca3af',
      outfitStyle: 'suit',
      outfitColor: '#3d4552',
      accentColor: '#b42336',
      facialHair: 'beard',
      eyewear: 'classic',
      eyewearColor: '#1c1917',
      headwear: 'fedora',
      headwearColor: '#1f242d',
      protector: 'gold_coin',
    },
  },
  {
    id: 'ace',
    label: 'Velvet Ace',
    config: {
      hairStyle: 'long',
      hairColor: '#d4ab62',
      outfitStyle: 'jacket',
      outfitColor: '#194335',
      accentColor: '#d4af37',
      facialHair: 'none',
      eyewear: 'aviator',
      eyewearColor: '#cbd5e1',
      headwear: 'none',
      protector: 'emerald_chip',
    },
  },
];

export interface AIRivalSeed {
  id: string;
  name: string;
  seatIndex: number;
  personality: AIPersonality;
  avatar: AvatarConfig;
}

export const AI_RIVALS: AIRivalSeed[] = [
  {
    id: 'ai_elena',
    name: 'Elena Vance',
    seatIndex: 1,
    personality: 'pro',
    avatar: {
      displayName: 'Elena Vance',
      skinTone: '#f3d4be',
      hairStyle: 'bob',
      hairColor: '#1c1917',
      eyeColor: '#2e6f56',
      outfitStyle: 'suit',
      outfitColor: '#5c1d28',
      accentColor: '#d4af37',
      facialHair: 'none',
      eyewear: 'round',
      eyewearColor: '#d4af37',
      headwear: 'none',
      headwearColor: '#1f242d',
      protector: 'emerald_chip',
      headScale: 0.96,
      shoulderWidth: 0.92,
    },
  },
  {
    id: 'ai_marcus',
    name: 'Marcus Cole',
    seatIndex: 2,
    personality: 'lag',
    avatar: {
      displayName: 'Marcus Cole',
      skinTone: '#7c4c2f',
      hairStyle: 'buzz',
      hairColor: '#1c1917',
      eyeColor: '#4a2e1a',
      outfitStyle: 'jacket',
      outfitColor: '#1f242d',
      accentColor: '#d4af37',
      facialHair: 'goatee',
      eyewear: 'aviator',
      eyewearColor: '#d4af37',
      headwear: 'none',
      headwearColor: '#1f242d',
      protector: 'gold_coin',
      headScale: 1.02,
      shoulderWidth: 1.1,
    },
  },
  {
    id: 'ai_haruto',
    name: 'Kenji Sato',
    seatIndex: 3,
    personality: 'tag',
    avatar: {
      displayName: 'Kenji Sato',
      skinTone: '#e2b591',
      hairStyle: 'crop',
      hairColor: '#1c1917',
      eyeColor: '#2f3540',
      outfitStyle: 'hoodie',
      outfitColor: '#1d3252',
      accentColor: '#cbd5e1',
      facialHair: 'none',
      eyewear: 'classic',
      eyewearColor: '#1c1917',
      headwear: 'beanie',
      headwearColor: '#3d4552',
      protector: 'lucky_die',
      headScale: 0.99,
      shoulderWidth: 0.98,
    },
  },
  {
    id: 'ai_victoria',
    name: 'Clara Mercer',
    seatIndex: 4,
    personality: 'calling_station',
    avatar: {
      displayName: 'Clara Mercer',
      skinTone: '#cc9366',
      hairStyle: 'long',
      hairColor: '#3b2619',
      eyeColor: '#6b5b34',
      outfitStyle: 'waistcoat',
      outfitColor: '#194335',
      accentColor: '#d4af37',
      facialHair: 'none',
      eyewear: 'none',
      eyewearColor: '#d4af37',
      headwear: 'fedora',
      headwearColor: '#ddd6c7',
      protector: 'horseshoe',
      headScale: 0.97,
      shoulderWidth: 0.93,
    },
  },
  {
    id: 'ai_victor',
    name: 'Viktor Novak',
    seatIndex: 5,
    personality: 'tricky',
    avatar: {
      displayName: 'Viktor Novak',
      skinTone: '#f3d4be',
      hairStyle: 'slick',
      hairColor: '#9ca3af',
      eyeColor: '#325a80',
      outfitStyle: 'tuxedo',
      outfitColor: '#3d4552',
      accentColor: '#b42336',
      facialHair: 'beard',
      eyewear: 'none',
      eyewearColor: '#1c1917',
      headwear: 'none',
      headwearColor: '#1f242d',
      protector: 'trophy',
      headScale: 1.03,
      shoulderWidth: 1.08,
    },
  },
];

export const DEFAULT_STATS: PlayerStats = {
  handsPlayed: 0,
  handsWon: 0,
  biggestPot: 0,
  netProfit: 0,
  bankroll: 10000,
  showdownsWon: 0,
};

export function loadSavedAvatar(): AvatarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.avatar);
    if (!raw) return { ...DEFAULT_HERO_AVATAR };
    return { ...DEFAULT_HERO_AVATAR, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_HERO_AVATAR };
  }
}

export function saveAvatar(avatar: AvatarConfig): void {
  try {
    localStorage.setItem(STORAGE_KEYS.avatar, JSON.stringify(avatar));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedTheme(): TableThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.theme) as TableThemeId | null;
    if (raw && raw in TABLE_THEMES) return raw;
  } catch {
    // Ignore
  }
  return 'emerald';
}

export function saveTheme(themeId: TableThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, themeId);
  } catch {
    // Ignore
  }
}

export function loadSavedDeck(): DeckStyleId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.deck) as DeckStyleId | null;
    if (raw && raw in DECK_STYLES) return raw;
  } catch {
    // Ignore
  }
  return 'noir_gold';
}

export function saveDeck(deckId: DeckStyleId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.deck, deckId);
  } catch {
    // Ignore
  }
}

export function loadSavedStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stats);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_STATS, ...parsed };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export const MOOD_LIGHTING_PRESETS: Record<MoodLightingId, MoodLightingPreset> = {
  classic_brass: {
    id: 'classic_brass',
    name: 'Classic Brass',
    description: 'Warm lounge chandeliers',
    swatch: '#e8c47a',
    backgroundHex: '#0c1016',
    fogDensity: 0.042,
    hemiSky: '#b9cde8',
    hemiGround: '#2c1e16',
    hemiIntensity: 0.72,
    keyColor: '#ffe8c2',
    keyIntensity: 1.45,
    fillColor: '#9ab8e8',
    fillIntensity: 0.62,
    spotColor: '#fff0d2',
    spotIntensity: 8.2,
    spotAngle: Math.PI * 0.36,
    spotPenumbra: 0.7,
    sconceEmissive: '#ffb95e',
    sconceIntensity: 1.8,
    lampEmissive: '#ffe8c2',
    lampIntensity: 1.8,
    faceLightColor: '#fff6ea',
    faceLightIntensity: 3.4,
    exposure: 1.0,
  },
  candlelight: {
    id: 'candlelight',
    name: 'Candlelight Lounge',
    description: 'Intimate amber glow',
    swatch: '#d97724',
    backgroundHex: '#120b07',
    fogDensity: 0.056,
    hemiSky: '#6e4b30',
    hemiGround: '#1a0e08',
    hemiIntensity: 0.42,
    keyColor: '#ffb566',
    keyIntensity: 1.2,
    fillColor: '#6d3e24',
    fillIntensity: 0.34,
    spotColor: '#ffc880',
    spotIntensity: 10.0,
    spotAngle: Math.PI * 0.32,
    spotPenumbra: 0.82,
    sconceEmissive: '#ff8a2b',
    sconceIntensity: 2.3,
    lampEmissive: '#ffbd6e',
    lampIntensity: 2.0,
    faceLightColor: '#ffd4a1',
    faceLightIntensity: 2.8,
    exposure: 0.98,
  },
  broadcast_arena: {
    id: 'broadcast_arena',
    name: 'Final Table TV',
    description: 'Crisp bright studio rig',
    swatch: '#e8f1ff',
    backgroundHex: '#11161f',
    fogDensity: 0.028,
    hemiSky: '#eef5ff',
    hemiGround: '#323a48',
    hemiIntensity: 0.95,
    keyColor: '#f7fbff',
    keyIntensity: 1.65,
    fillColor: '#bcd6f5',
    fillIntensity: 0.82,
    spotColor: '#ffffff',
    spotIntensity: 9.0,
    spotAngle: Math.PI * 0.44,
    spotPenumbra: 0.58,
    sconceEmissive: '#d8e8ff',
    sconceIntensity: 1.4,
    lampEmissive: '#f5f9ff',
    lampIntensity: 2.1,
    faceLightColor: '#ffffff',
    faceLightIntensity: 3.6,
    exposure: 1.02,
  },
  midnight_noir: {
    id: 'midnight_noir',
    name: 'Midnight Noir',
    description: 'Focused overhead spotlight',
    swatch: '#4a6fa5',
    backgroundHex: '#070a11',
    fogDensity: 0.068,
    hemiSky: '#4d6b99',
    hemiGround: '#101521',
    hemiIntensity: 0.4,
    keyColor: '#cadfff',
    keyIntensity: 1.0,
    fillColor: '#36588f',
    fillIntensity: 0.48,
    spotColor: '#e6f0ff',
    spotIntensity: 12.0,
    spotAngle: Math.PI * 0.27,
    spotPenumbra: 0.74,
    sconceEmissive: '#4d82c7',
    sconceIntensity: 1.4,
    lampEmissive: '#cfe0ff',
    lampIntensity: 1.8,
    faceLightColor: '#dceaff',
    faceLightIntensity: 2.9,
    exposure: 0.96,
  },
  sunset_penthouse: {
    id: 'sunset_penthouse',
    name: 'Sunset Penthouse',
    description: 'Golden-hour warmth & dusk',
    swatch: '#e07a5f',
    backgroundHex: '#170f18',
    fogDensity: 0.045,
    hemiSky: '#c792b5',
    hemiGround: '#3d2219',
    hemiIntensity: 0.62,
    keyColor: '#ffb38a',
    keyIntensity: 1.5,
    fillColor: '#7a75b8',
    fillIntensity: 0.66,
    spotColor: '#ffd4b0',
    spotIntensity: 8.6,
    spotAngle: Math.PI * 0.37,
    spotPenumbra: 0.72,
    sconceEmissive: '#ff966b',
    sconceIntensity: 2.0,
    lampEmissive: '#ffc9a6',
    lampIntensity: 1.9,
    faceLightColor: '#ffe0cc',
    faceLightIntensity: 3.2,
    exposure: 1.0,
  },
};

export function loadSavedLighting(): MoodLightingId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.lighting) as MoodLightingId | null;
    if (raw && raw in MOOD_LIGHTING_PRESETS) return raw;
  } catch {
    // Ignore
  }
  return 'classic_brass';
}

export function saveLighting(id: MoodLightingId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lighting, id);
  } catch {
    // Ignore
  }
}

export const ODDS_MODE_PRESETS: Record<OddsDisplayMode, OddsOptionPreset> = {
  off: {
    id: 'off',
    name: 'Off',
    description: 'Pure table without odds HUD',
  },
  essential: {
    id: 'essential',
    name: 'Essential',
    description: 'Win % & Pot Odds check',
  },
  pro: {
    id: 'pro',
    name: 'Pro HUD',
    description: 'Equity, Outs, Hit % & Call EV',
  },
  broadcast: {
    id: 'broadcast',
    name: 'Broadcast TV',
    description: 'Pro HUD + visible seat equity',
  },
};

export function loadSavedOddsMode(): OddsDisplayMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.odds) as OddsDisplayMode | null;
    if (raw && raw in ODDS_MODE_PRESETS) return raw;
  } catch {
    // Ignore
  }
  return 'pro';
}

export function saveOddsMode(mode: OddsDisplayMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.odds, mode);
  } catch {
    // Ignore
  }
}

export function loadSavedMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.muted) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.muted, muted ? '1' : '0');
  } catch {
    // Ignore
  }
}
