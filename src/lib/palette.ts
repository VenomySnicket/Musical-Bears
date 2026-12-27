import type { BearPalette } from '../types';

const DEFAULT_PALETTE: BearPalette = {
  primary: '#64748b',
  secondary: '#94a3b8',
  accent: '#38bdf8',
  glow: '#a855f7',
};

const cache = new Map<string, BearPalette>();
const contrastCache = new Map<string, ShirleyVisualProfile>();

export type ElementalAffinity = 'fire' | 'water' | 'wind' | 'flora';

export interface ShirleyVisualProfile {
  /** Four loudest maximally-contrasting colors extracted from the Shirley artwork: [fill, border, innerRing, text]. */
  contrastColors: [string, string, string, string];
  element: ElementalAffinity;
  elementColor: string;
}

const DEFAULT_SHIRLEY_PROFILE: ShirleyVisualProfile = {
  contrastColors: ['#1e1b4b', '#f43f5e', '#facc15', '#ffffff'],
  element: 'fire',
  elementColor: '#ef4444',
};

function toHex(r: number, g: number, b: number) {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function saturation(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function rgbToHue(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return (h * 60 + 360) % 360;
}

function colorDist(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

function classifyElementFromHue(r: number, g: number, b: number, levelBias: number): { element: ElementalAffinity; color: string } {
  const sat = saturation(r, g, b);
  const hue = rgbToHue(r, g, b);
  if (sat < 0.18) {
    const cycle: Array<{ element: ElementalAffinity; color: string }> = [
      { element: 'wind', color: '#e2e8f0' },
      { element: 'water', color: '#38bdf8' },
      { element: 'flora', color: '#22c55e' },
      { element: 'fire', color: '#ef4444' },
    ];
    return cycle[Math.abs(levelBias) % cycle.length];
  }
  if (hue < 55 || hue >= 315) return { element: 'fire', color: '#ef4444' };
  if (hue < 165) return { element: 'flora', color: '#22c55e' };
  if (hue < 255) return { element: 'water', color: '#38bdf8' };
  return { element: 'wind', color: '#e2e8f0' };
}

/**
 * Samples the bear portrait image directly so every bear inherits the exact color palette of its artwork.
 */
export function sampleBearPalette(imageUrl: string): Promise<BearPalette> {
  if (!imageUrl) return Promise.resolve(DEFAULT_PALETTE);
  const cached = cache.get(imageUrl);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(DEFAULT_PALETTE);
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const buckets: Array<{ r: number; g: number; b: number; w: number; sat: number }> = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = saturation(r, g, b);
          buckets.push({ r, g, b, w: lum > 240 || lum < 12 ? 0.35 : 1 + sat * 2, sat });
        }

        if (buckets.length === 0) return resolve(DEFAULT_PALETTE);

        let pr = 0, pg = 0, pb = 0, pw = 0;
        for (const px of buckets) {
          pr += px.r * px.w;
          pg += px.g * px.w;
          pb += px.b * px.w;
          pw += px.w;
        }
        const primary = toHex(pr / pw, pg / pw, pb / pw);

        const sortedSat = [...buckets].sort((a, b) => b.sat - a.sat);
        const top = sortedSat.slice(0, Math.max(4, Math.floor(sortedSat.length * 0.15)));
        let ar = 0, ag = 0, ab = 0;
        for (const px of top) {
          ar += px.r;
          ag += px.g;
          ab += px.b;
        }
        const accent = toHex(ar / top.length, ag / top.length, ab / top.length);

        const secondary = toHex(
          (pr / pw) * 0.65 + 255 * 0.35,
          (pg / pw) * 0.65 + 255 * 0.35,
          (pb / pw) * 0.65 + 255 * 0.35
        );

        const glow = toHex(
          Math.min(255, (ar / top.length) * 1.15 + 24),
          Math.min(255, (ag / top.length) * 1.15 + 24),
          Math.min(255, (ab / top.length) * 1.15 + 24)
        );

        const result = { primary, secondary, accent, glow };
        cache.set(imageUrl, result);
        resolve(result);
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = imageUrl;
  });
}

/**
 * Extracts the FOUR loudest high-contrast colors from a Shirley portrait for her
 * almond-shaped nameplate & determines her elemental affinity from her artwork + level.
 */
export function sampleShirleyVisualProfile(imageUrl: string, levelIndex = 1): Promise<ShirleyVisualProfile> {
  const key = `${imageUrl}|${levelIndex}`;
  const cached = contrastCache.get(key);
  if (cached) return Promise.resolve(cached);
  if (!imageUrl) return Promise.resolve(DEFAULT_SHIRLEY_PROFILE);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 28;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(DEFAULT_SHIRLEY_PROFILE);
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const samples: Array<{ r: number; g: number; b: number; sat: number; lum: number }> = [];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          samples.push({
            r,
            g,
            b,
            sat: saturation(r, g, b),
            lum: 0.299 * r + 0.587 * g + 0.114 * b,
          });
        }
        if (samples.length < 4) return resolve(DEFAULT_SHIRLEY_PROFILE);

        // 1. Loudest color = highest saturation with mid-high luminance
        samples.sort((a, b) => b.sat * (0.5 + b.lum / 255) - a.sat * (0.5 + a.lum / 255));
        const picked: Array<{ r: number; g: number; b: number; lum: number }> = [samples[0]];

        // Greedily pick 3 more maximally-contrasting loud colors (farthest perceptual distance from already picked)
        while (picked.length < 4) {
          let best = samples[0];
          let bestScore = -1;
          for (let i = 0; i < samples.length; i += 2) {
            const cand = samples[i];
            let minD = Infinity;
            for (const p of picked) {
              const d = colorDist(cand, p);
              if (d < minD) minD = d;
            }
            const loudness = 0.65 + cand.sat * 0.7;
            const sc = minD * loudness;
            if (sc > bestScore) {
              bestScore = sc;
              best = cand;
            }
          }
          picked.push(best);
        }

        // Order for readability: darkest as almond fill, brightest as text, two loudest midtones as outer border & inner ring
        const byLum = [...picked].sort((a, b) => a.lum - b.lum);
        const fill = toHex(byLum[0].r * 0.72, byLum[0].g * 0.72, byLum[0].b * 0.72);
        const border = toHex(byLum[2].r, byLum[2].g, byLum[2].b);
        const innerRing = toHex(byLum[1].r, byLum[1].g, byLum[1].b);
        const text = byLum[3].lum > 170 ? toHex(byLum[3].r, byLum[3].g, byLum[3].b) : '#ffffff';

        const elem = classifyElementFromHue(picked[0].r, picked[0].g, picked[0].b, levelIndex);
        const profile: ShirleyVisualProfile = {
          contrastColors: [fill, border, innerRing, text],
          element: elem.element,
          elementColor: elem.color,
        };
        contrastCache.set(key, profile);
        resolve(profile);
      } catch {
        resolve(DEFAULT_SHIRLEY_PROFILE);
      }
    };
    img.onerror = () => resolve(DEFAULT_SHIRLEY_PROFILE);
    img.src = imageUrl;
  });
}
