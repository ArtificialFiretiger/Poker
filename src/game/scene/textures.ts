import * as THREE from 'three';
import { RANK_LABEL, SUIT_SYMBOL } from '../handEvaluator';
import type { Card, DeckStyle, TableTheme } from '../types';

function configureColorTex(tex: THREE.CanvasTexture, anisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Generate high-res procedural woven poker table felt with betting line, card boxes & emblem */
export function createTableFeltTexture(theme: TableTheme, anisotropy = 4): THREE.CanvasTexture {
  const w = 1536;
  const h = 896;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Radial baize gradient
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.46, 60, w * 0.5, h * 0.5, w * 0.54);
  grad.addColorStop(0, theme.feltPrimary);
  grad.addColorStop(0.68, theme.feltPrimary);
  grad.addColorStop(1, theme.feltEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven noise micro-grain
  const step = 4;
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let y = 0; y < h; y += step) {
    for (let x = ((y / step) % 2) * 2; x < w; x += step * 2) {
      if ((x * 13 + y * 7) % 11 === 0) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.025)';
  for (let y = 0; y < h; y += step * 2) {
    for (let x = 0; x < w; x += step * 2) {
      if ((x * 17 + y * 3) % 9 === 0) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  const drawOval = (rx: number, ry: number, stroke: string, lineW: number, dash?: number[]) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  };

  // Outer brass pinstripe & betting line
  drawOval(w * 0.415, h * 0.375, theme.feltAccent, 4);
  drawOval(w * 0.402, h * 0.358, 'rgba(255,255,255,0.14)', 1.5);
  drawOval(w * 0.315, h * 0.272, 'rgba(255,255,255,0.22)', 2.5);

  // Subtle center medallion
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = theme.feltAccent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 144, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Four subtle suit marks around the crest
  ctx.fillStyle = theme.feltAccent;
  ctx.font = '600 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', 0, -118);
  ctx.fillText('♥', 118, 0);
  ctx.fillText('♣', 0, 118);
  ctx.fillText('♦', -118, 0);

  // Wordmark in felt
  ctx.font = '700 42px Outfit, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('CROWN FELT', 0, -82);
  ctx.font = '500 18px Plus Jakarta Sans, sans-serif';
  ctx.fillText('TEXAS HOLD’EM  ·  NO LIMIT', 0, 82);
  ctx.restore();

  // 5 Community Card outline boxes in center (matched to 80% 3D card size)
  const cardW = 86;
  const cardH = 136;
  const gap = 18;
  const totalW = cardW * 5 + gap * 4;
  const startX = (w - totalW) / 2;
  const startY = (h - cardH) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const x = startX + i * (cardW + gap);
    ctx.beginPath();
    ctx.roundRect(x, startY, cardW, cardH, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Soft edge vignette so table meets rail naturally
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.55);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  return configureColorTex(tex, anisotropy);
}

/** Generate stitched padded leather bump/color texture for table armrest rail */
export function createLeatherTexture(baseHex: string, anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle leather pebble grain
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % size;
    const y = (i * 197 + Math.floor(i / 40) * 19) % size;
    const bright = (i * 31) % 2 === 0;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle sheen streaks
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, 'rgba(255,255,255,0.04)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return configureColorTex(tex, anisotropy);
}

/** Generate warm walnut wood grain texture for racetrack and room paneling */
export function createWoodTexture(baseHex: string, anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const wave = Math.sin(y * 0.04) * 0.5 + 0.5;
    const dark = wave * 0.16;
    ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(3)})`;
    ctx.fillRect(0, y, w, 2);
    if (y % 8 === 0) {
      ctx.fillStyle = 'rgba(255,215,165,0.035)';
      ctx.fillRect(0, y, w, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return configureColorTex(tex, anisotropy);
}

/** Generate dark casino geometric carpet floor texture */
export function createCarpetTexture(baseHex: string, anisotropy = 4): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);

  // Subtle art-deco diamond lattice
  ctx.strokeStyle = 'rgba(212,175,55,0.09)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s, s / 2);
  ctx.lineTo(s / 2, s);
  ctx.lineTo(0, s / 2);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, s - 32, s - 32);

  // Soft weave noise
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect((i * 47) % s, (i * 89) % s, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return configureColorTex(tex, anisotropy);
}

/** Generate crisp high-contrast jumbo-index playing card face texture (512x720) */
const cardFaceCache = new Map<string, THREE.CanvasTexture>();

export function getCardFaceTexture(card: Card, anisotropy = 4): THREE.CanvasTexture {
  const key = card.id;
  const existing = cardFaceCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm matte off-white card stock (prevents ACESFilmic blowout under spotlights)
  ctx.fillStyle = '#e7e2d5';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 34);
  ctx.fill();

  // Crisp subtle paper shading from edge toward center for definition
  const cardShade = ctx.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w * 0.78);
  cardShade.addColorStop(0, '#eeeae0');
  cardShade.addColorStop(1, '#d8d2c3');
  ctx.fillStyle = cardShade;
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, 28);
  ctx.fill();

  const isRed = card.suit === 'h' || card.suit === 'd';
  const ink = isRed ? '#b30f1e' : '#0b0e14';
  const accentBorder = isRed ? 'rgba(179, 15, 30, 0.34)' : 'rgba(11, 14, 20, 0.28)';
  const rankStr = card.rank === 10 ? '10' : RANK_LABEL[card.rank];
  const suitStr = SUIT_SYMBOL[card.suit];

  // Strong outer dark outline so every card separates cleanly from the felt & neighbors
  ctx.strokeStyle = '#1b1f26';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(7, 7, w - 14, h - 14, 30);
  ctx.stroke();

  // Fine crisp inner pinstripe matching suit tone
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, h - 48, 20);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Jumbo top-left rank & suit index (PokerStars TV-style readability)
  const rankFontSize = card.rank === 10 ? 116 : 128;
  ctx.font = `800 ${rankFontSize}px Outfit, sans-serif`;
  ctx.fillText(rankStr, card.rank === 10 ? 104 : 92, 108);
  ctx.font = '700 92px Georgia, serif';
  ctx.fillText(suitStr, 92, 204);

  // Clean bottom-right inverted index
  ctx.save();
  ctx.translate(w - 92, h - 108);
  ctx.rotate(Math.PI);
  ctx.font = `800 ${card.rank === 10 ? 100 : 112}px Outfit, sans-serif`;
  ctx.fillText(rankStr, card.rank === 10 ? -10 : 0, 0);
  ctx.font = '700 82px Georgia, serif';
  ctx.fillText(suitStr, 0, 88);
  ctx.restore();

  // Center artwork sized for instant recognition with clean breathing room around indices
  if (card.rank >= 11 && card.rank <= 13) {
    // Bold court badge frame
    ctx.strokeStyle = isRed ? 'rgba(179,15,30,0.48)' : 'rgba(11,14,20,0.42)';
    ctx.lineWidth = 6;
    ctx.fillStyle = isRed ? 'rgba(179,15,30,0.10)' : 'rgba(196,158,64,0.16)';
    ctx.beginPath();
    ctx.roundRect(148, 206, w - 296, h - 388, 20);
    ctx.fill();
    ctx.stroke();

    // Crisp crown mark above letter
    ctx.fillStyle = '#b4871e';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 40, 256);
    ctx.lineTo(w / 2 - 28, 224);
    ctx.lineTo(w / 2 - 9, 244);
    ctx.lineTo(w / 2, 216);
    ctx.lineTo(w / 2 + 9, 244);
    ctx.lineTo(w / 2 + 28, 224);
    ctx.lineTo(w / 2 + 40, 256);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = '800 156px Georgia, serif';
    ctx.fillText(rankStr, w / 2, h / 2 - 2);
    ctx.font = '700 98px Georgia, serif';
    ctx.fillText(suitStr, w / 2, h / 2 + 112);
  } else if (card.rank === 14) {
    // Grand high-contrast Ace emblem
    ctx.strokeStyle = isRed ? 'rgba(179,15,30,0.42)' : 'rgba(180,135,30,0.62)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 122, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.font = '700 220px Georgia, serif';
    ctx.fillText(suitStr, w / 2, h / 2 + 6);
  } else {
    // Bold high-contrast suit emblem centered away from corner indices
    ctx.fillStyle = ink;
    ctx.font = '700 198px Georgia, serif';
    ctx.fillText(suitStr, w / 2, h / 2 + 8);
  }

  // Clear secondary suit mark in top-right for easy scanning when fanned
  ctx.fillStyle = ink;
  ctx.font = '700 66px Georgia, serif';
  ctx.fillText(suitStr, w - 74, 86);

  const tex = new THREE.CanvasTexture(canvas);
  configureColorTex(tex, anisotropy);
  cardFaceCache.set(key, tex);
  return tex;
}

/** Generate patterned luxury card back texture */
export function createCardBackTexture(deck: DeckStyle, anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e5dfd2';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 34);
  ctx.fill();

  // Crisp dark outer rim matching card face
  ctx.strokeStyle = '#1b1f26';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 30);
  ctx.stroke();

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, deck.primary);
  grad.addColorStop(1, deck.secondary);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(28, 28, w - 56, h - 56, 20);
  ctx.fill();

  // Diagonal filigree lattice
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(38, 38, w - 76, h - 76, 16);
  ctx.clip();
  ctx.strokeStyle = deck.accent;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 2.5;
  for (let i = -h; i < w + h; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + h, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
  ctx.restore();

  // Inner gold border & medallion
  ctx.strokeStyle = deck.accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(44, 44, w - 88, h - 88, 16);
  ctx.stroke();

  ctx.fillStyle = deck.secondary;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = deck.accent;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = deck.accent;
  ctx.font = '700 80px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♛', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  return configureColorTex(tex, anisotropy);
}

/** Generate casino clay chip top face texture with stripes and denomination */
const chipFaceCache = new Map<string, THREE.CanvasTexture>();

export function getChipFaceTexture(
  colorHex: string,
  stripeHex: string,
  label: string,
  anisotropy = 4,
): THREE.CanvasTexture {
  const key = `${colorHex}_${stripeHex}_${label}`;
  const existing = chipFaceCache.get(key);
  if (existing) return existing;

  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const r = s / 2;

  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  // 8 classic clay edge spots
  ctx.fillStyle = stripeHex;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(a);
    ctx.fillRect(r - 28, -14, 28, 28);
    ctx.restore();
  }

  // Inner inlay ring
  ctx.fillStyle = '#f5f2ea';
  ctx.beginPath();
  ctx.arc(r, r, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  // Value text
  ctx.fillStyle = '#181c24';
  ctx.font = '700 48px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r, r + 2);

  const tex = new THREE.CanvasTexture(canvas);
  configureColorTex(tex, anisotropy);
  chipFaceCache.set(key, tex);
  return tex;
}

/** Dealer button ceramic face */
export function createDealerButtonTexture(anisotropy = 4): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const r = s / 2;

  ctx.fillStyle = '#f4f0e4';
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(r, r, r - 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#181c24';
  ctx.font = '700 44px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DEALER', r, r);

  const tex = new THREE.CanvasTexture(canvas);
  return configureColorTex(tex, anisotropy);
}

/** Radial soft contact shadow plane texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function disposeCachedCardTextures(): void {
  cardFaceCache.forEach((t) => t.dispose());
  cardFaceCache.clear();
  chipFaceCache.forEach((t) => t.dispose());
  chipFaceCache.clear();
}
